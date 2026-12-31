// ============================================================================
// LAB 02: Redis Out-Of-Memory (OOM), Cache Stampede & Circuit Breaker Lab
// Run: node backend-lab/02-redis-oom-sim.mjs
//
// Demonstrates what happens when Redis hits maxmemory in production:
// 1. Naive cache + `noeviction`: writes throw OOM, misses slam DB ("thundering herd")
// 2. Hardened stack: `allkeys-lru` + Singleflight coalescing + L1 local LRU fallback
//    + Circuit Breaker (fail-open to degraded read instead of cascading outage!)
// ============================================================================

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class SimulatedRedis {
  constructor(maxKeys = 5, policy = 'noeviction') {
    this.maxKeys = maxKeys;
    this.policy = policy; // 'noeviction' | 'allkeys-lru'
    this.store = new Map();
    this.oomErrors = 0;
    this.evictions = 0;
    this.hits = 0;
    this.misses = 0;
  }

  async get(key) {
    if (!this.store.has(key)) {
      this.misses++;
      return null;
    }
    this.hits++;
    const value = this.store.get(key);
    if (this.policy === 'allkeys-lru') {
      this.store.delete(key);
      this.store.set(key, value); // refresh recency
    }
    return value;
  }

  async set(key, value) {
    if (this.store.has(key)) {
      this.store.delete(key);
      this.store.set(key, value);
      return 'OK';
    }
    if (this.store.size >= this.maxKeys) {
      if (this.policy === 'noeviction') {
        this.oomErrors++;
        throw new Error("OOM command not allowed when used memory > 'maxmemory'.");
      }
      const oldestKey = this.store.keys().next().value;
      this.store.delete(oldestKey);
      this.evictions++;
    }
    this.store.set(key, value);
    return 'OK';
  }
}

class CircuitBreaker {
  constructor(threshold = 3, resetMs = 60) {
    this.threshold = threshold;
    this.resetMs = resetMs;
    this.failures = 0;
    this.openedAt = 0;
  }
  isOpen() {
    if (this.openedAt === 0) return false;
    if (Date.now() - this.openedAt >= this.resetMs) {
      this.openedAt = 0;
      this.failures = 0;
      return false; // Half-open probe allowed
    }
    return true;
  }
  recordSuccess() { this.failures = 0; this.openedAt = 0; }
  recordFailure() {
    this.failures++;
    if (this.failures >= this.threshold) this.openedAt = Date.now();
  }
}

async function runScenario({ label, policy, useSingleflight, useL1Fallback, useBreaker }) {
  const redis = new SimulatedRedis(4, policy);
  // Pre-fill Redis to 100% capacity with cold keys
  for (let i = 1; i <= 4; i++) await redis.set(`old:${i}`, `payload_${i}`);

  const l1 = new Map([['product:hot', { name: 'Dashboard Config (L1 Stale Backup)' }]]);
  const inFlight = new Map();
  const breaker = new CircuitBreaker(3, 100);
  let dbQueries = 0;
  let api500s = 0;
  let l1Rescues = 0;

  async function queryDatabase(key) {
    dbQueries++;
    await sleep(15); // Slow DB query (under stampede, pool collapses!)
    return { key, price: 999, from: 'DB' };
  }

  async function fetchProduct(key) {
    // 1. Check Redis (unless circuit breaker is OPEN)
    if (!useBreaker || !breaker.isOpen()) {
      try {
        const cached = await redis.get(key);
        if (cached) return cached;
        if (useBreaker) breaker.recordSuccess();
      } catch {
        if (useBreaker) breaker.recordFailure();
      }
    }

    // 2. Fallback to L1 local cache when Redis is failing/evicting
    if (useL1Fallback && breaker.isOpen() && l1.has(key)) {
      l1Rescues++;
      return l1.get(key);
    }

    // 3. Singleflight coalescing (prevents 100 identical cache misses hitting DB!)
    const loadFromDbAndPopulate = async () => {
      const fresh = await queryDatabase(key);
      if (!useBreaker || !breaker.isOpen()) {
        try {
          await redis.set(key, fresh);
          l1.set(key, fresh);
          if (useBreaker) breaker.recordSuccess();
        } catch (err) {
          if (useBreaker) breaker.recordFailure();
          if (!useBreaker) throw err; // Naive crashes the request on OOM write!
        }
      }
      return fresh;
    };

    if (useSingleflight) {
      if (inFlight.has(key)) return inFlight.get(key);
      const promise = loadFromDbAndPopulate().finally(() => inFlight.delete(key));
      inFlight.set(key, promise);
      return promise;
    }

    return loadFromDbAndPopulate();
  }

  // Fire 40 concurrent requests for the SAME hot key that just expired / got evicted!
  const results = await Promise.allSettled(
    Array.from({ length: 40 }, () => fetchProduct('product:hot')),
  );
  api500s = results.filter((r) => r.status === 'rejected').length;

  return {
    scenario: label,
    policy,
    dbQueries,
    oomErrors: redis.oomErrors,
    evictions: redis.evictions,
    l1Rescues,
    api500s,
    verdict: api500s === 0 && dbQueries <= 2 ? 'SURVIVED' : 'OUTAGE / STAMPEDE',
  };
}

async function main() {
  console.log('\n=== LAB 02: Redis OOM & Cache Stampede Simulator (40 Concurrent Hot Requests) ===\n');
  const rows = [
    await runScenario({
      label: '1. Naive + noeviction (Boom!)',
      policy: 'noeviction',
      useSingleflight: false,
      useL1Fallback: false,
      useBreaker: false,
    }),
    await runScenario({
      label: '2. noeviction + Breaker + L1 + Coalesce',
      policy: 'noeviction',
      useSingleflight: true,
      useL1Fallback: true,
      useBreaker: true,
    }),
    await runScenario({
      label: '3. allkeys-lru + Singleflight + Breaker',
      policy: 'allkeys-lru',
      useSingleflight: true,
      useL1Fallback: true,
      useBreaker: true,
    }),
  ];
  console.table(rows);
  console.log('Key takeaway: On cache OOM, NEVER propagate SET errors as 500s! Separate cache');
  console.log('from durable queues, use allkeys-lru/lfu for caches, coalesce misses (singleflight),');
  console.log('and fail open with L1 stale fallback + circuit breaker.\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

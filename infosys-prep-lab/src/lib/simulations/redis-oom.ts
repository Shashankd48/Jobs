export type EvictionPolicy = 'noeviction' | 'allkeys-lru' | 'allkeys-lfu';

export interface RedisOomInput {
  policy: EvictionPolicy;
  memoryFillPercent: number; // e.g., 100 means full
  concurrentRequests: number;
  enableSingleflight: boolean;
  enableL1Fallback: boolean;
  enableCircuitBreaker: boolean;
}

export interface RedisOomResult {
  policy: EvictionPolicy;
  totalRequests: number;
  redisHits: number;
  redisOomErrors: number;
  evictedKeys: number;
  dbQueries: number;
  dbPoolMax: number;
  dbOverloaded: boolean;
  l1StaleRescues: number;
  coalescedRequests: number;
  api500Errors: number;
  breakerState: 'CLOSED' | 'OPEN' | 'DISABLED';
  p99LatencyMs: number;
  verdict: 'SURVIVED' | 'DEGRADED_SAFE' | 'OUTAGE';
  timeline: Array<{ step: string; detail: string; status: 'ok' | 'warn' | 'error' }>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runRedisOomSimulation(input: RedisOomInput): Promise<RedisOomResult> {
  const maxKeys = 6;
  const prefillCount = Math.min(maxKeys, Math.round((input.memoryFillPercent / 100) * maxKeys));
  const concurrent = Math.min(Math.max(input.concurrentRequests, 10), 100);
  const dbPoolMax = 10;

  const store = new Map<string, { value: string; freq: number }>();
  for (let i = 1; i <= prefillCount; i++) {
    store.set(`catalog:cold_${i}`, { value: `payload_${i}`, freq: i === 1 ? 50 : 1 });
  }

  const l1 = new Map<string, string>([['dashboard:hot_config', 'stale_v1']]);
  const inFlight = new Map<string, Promise<string>>();

  let redisHits = 0;
  let redisOomErrors = 0;
  let evictedKeys = 0;
  let dbQueries = 0;
  let l1StaleRescues = 0;
  let coalescedRequests = 0;
  let failures = 0;
  let breakerOpen = false;
  const latencies: number[] = [];
  const timeline: RedisOomResult['timeline'] = [];

  timeline.push({
    step: 'Initial State',
    detail: `Redis RAM at ${input.memoryFillPercent}% (${prefillCount}/${maxKeys} slots) with policy "${input.policy}".`,
    status: input.memoryFillPercent >= 95 ? 'warn' : 'ok',
  });

  async function redisSet(key: string, value: string) {
    if (store.has(key)) {
      const prev = store.get(key)!;
      store.delete(key);
      store.set(key, { value, freq: prev.freq + 1 });
      return;
    }
    if (store.size >= maxKeys) {
      if (input.policy === 'noeviction') {
        redisOomErrors++;
        throw new Error("OOM command not allowed when used memory > 'maxmemory'.");
      }
      if (input.policy === 'allkeys-lru') {
        const oldest = store.keys().next().value;
        if (oldest) {
          store.delete(oldest);
          evictedKeys++;
        }
      } else {
        // allkeys-lfu
        let victim = '';
        let lowest = Infinity;
        for (const [k, v] of store.entries()) {
          if (v.freq < lowest) {
            lowest = v.freq;
            victim = k;
          }
        }
        if (victim) {
          store.delete(victim);
          evictedKeys++;
        }
      }
    }
    store.set(key, { value, freq: 1 });
  }

  async function handleRequest(idx: number) {
    const key = 'dashboard:hot_config';
    const t0 = performance.now();

    // 1. Redis GET (skip if breaker open)
    if (!(input.enableCircuitBreaker && breakerOpen)) {
      const hit = store.get(key);
      if (hit) {
        redisHits++;
        if (input.policy === 'allkeys-lru') {
          store.delete(key);
          store.set(key, { value: hit.value, freq: hit.freq + 1 });
        } else {
          hit.freq += 1;
        }
        latencies.push(performance.now() - t0 + 2);
        return { ok: true };
      }
    }

    // 2. If breaker is OPEN and L1 stale cache exists, serve degraded immediately!
    if (input.enableCircuitBreaker && breakerOpen && input.enableL1Fallback && l1.has(key)) {
      l1StaleRescues++;
      latencies.push(performance.now() - t0 + 1);
      return { ok: true };
    }

    // 3. DB load (with optional singleflight coalescing!)
    const loader = async () => {
      dbQueries++;
      const queuePenalty = dbQueries > dbPoolMax ? (dbQueries - dbPoolMax) * 14 : 0;
      await sleep(Math.min(18 + queuePenalty, 80));

      try {
        await redisSet(key, `fresh_v2_${idx}`);
        l1.set(key, `fresh_v2_${idx}`);
      } catch {
        failures++;
        if (input.enableCircuitBreaker && failures >= 3 && !breakerOpen) {
          breakerOpen = true;
          timeline.push({
            step: 'Circuit Breaker OPEN',
            detail: 'Redis threw 3 consecutive OOM errors — traffic routed away from failing cache!',
            status: 'warn',
          });
        }
        if (!input.enableCircuitBreaker) {
          latencies.push(performance.now() - t0 + 120);
          throw new Error('Unhandled Redis OOM -> HTTP 500');
        }
      }
      return 'fresh';
    };

    if (input.enableSingleflight) {
      if (inFlight.has(key)) {
        coalescedRequests++;
        const val = await inFlight.get(key)!;
        latencies.push(performance.now() - t0 + 12);
        return { ok: true, val };
      }
      const p = loader().finally(() => inFlight.delete(key));
      inFlight.set(key, p);
      await p;
      latencies.push(performance.now() - t0 + 15);
      return { ok: true };
    }

    await loader();
    latencies.push(performance.now() - t0 + 25);
    return { ok: true };
  }

  // Send wave 1 (burst!) + wave 2 (shortly after breaker may trip)
  const wave1 = await Promise.allSettled(
    Array.from({ length: Math.ceil(concurrent * 0.6) }, (_, i) => handleRequest(i)),
  );
  const wave2 = await Promise.allSettled(
    Array.from({ length: Math.floor(concurrent * 0.4) }, (_, i) => handleRequest(i + 100)),
  );
  const all = [...wave1, ...wave2];
  const api500Errors = all.filter((r) => r.status === 'rejected').length;
  const dbOverloaded = dbQueries > dbPoolMax;

  latencies.sort((a, b) => a - b);
  const p99LatencyMs = Math.round(latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.99))] || 0);

  if (redisOomErrors > 0) {
    timeline.push({
      step: 'Redis OOM Writes',
      detail: `${redisOomErrors} SET commands rejected with "OOM command not allowed when used memory > 'maxmemory'".`,
      status: 'error',
    });
  }
  if (evictedKeys > 0) {
    timeline.push({
      step: 'Key Eviction Triggered',
      detail: `Evicted ${evictedKeys} cold key(s) using ${input.policy} to keep cache healthy.`,
      status: 'ok',
    });
  }
  if (dbOverloaded) {
    timeline.push({
      step: 'Cache Stampede Hit DB!',
      detail: `${dbQueries} DB queries slammed a pool sized for ${dbPoolMax} connections (thundering herd)!`,
      status: 'error',
    });
  } else if (coalescedRequests > 0) {
    timeline.push({
      step: 'Singleflight Absorbed Stampede',
      detail: `Coalesced ${coalescedRequests} duplicate cache misses into just ${dbQueries} DB query(ies)!`,
      status: 'ok',
    });
  }
  if (l1StaleRescues > 0) {
    timeline.push({
      step: 'L1 Stale Fallback Saved Users',
      detail: `Served ${l1StaleRescues} requests from in-process L1 cache while Redis stayed bypassed.`,
      status: 'ok',
    });
  }

  let verdict: RedisOomResult['verdict'] = 'SURVIVED';
  if (api500Errors > 0 || dbOverloaded) verdict = 'OUTAGE';
  else if (redisOomErrors > 0) verdict = 'DEGRADED_SAFE';

  return {
    policy: input.policy,
    totalRequests: concurrent,
    redisHits,
    redisOomErrors,
    evictedKeys,
    dbQueries,
    dbPoolMax,
    dbOverloaded,
    l1StaleRescues,
    coalescedRequests,
    api500Errors,
    breakerState: !input.enableCircuitBreaker ? 'DISABLED' : breakerOpen ? 'OPEN' : 'CLOSED',
    p99LatencyMs,
    verdict,
    timeline,
  };
}

// ============================================================================
// EXPRESS 03: Redis OOM-Resilient Multi-Layer Cache Middleware (L1 + L2 + CB)
// Handles: Redis OOM (`noeviction`), timeouts, Cache Stampede (Singleflight),
//          Cache Avalanche (TTL jitter), Cache Penetration (__NULL__), L1 fallback
// ============================================================================

class BoundedLRU {
  constructor(max = 500) {
    this.max = max;
    this.map = new Map();
  }
  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    this.map.delete(key);
    this.map.set(key, entry);
    return { ...entry, isExpired: Date.now() > entry.expiresAt };
  }
  set(key, value, ttlMs) {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.max) {
      this.map.delete(this.map.keys().next().value);
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
  delete(key) {
    this.map.delete(key);
  }
}

class RedisCircuitBreaker {
  constructor({ threshold = 3, cooldownMs = 15_000 } = {}) {
    this.threshold = threshold;
    this.cooldownMs = cooldownMs;
    this.failures = 0;
    this.openUntil = 0;
  }
  isOpen() {
    if (this.openUntil === 0) return false;
    if (Date.now() > this.openUntil) {
      this.openUntil = 0; // Half-open probe
      this.failures = 0;
      return false;
    }
    return true;
  }
  success() { this.failures = 0; this.openUntil = 0; }
  fail() {
    this.failures += 1;
    if (this.failures >= this.threshold) {
      this.openUntil = Date.now() + this.cooldownMs;
    }
  }
}

const withTimeout = (promise, ms) =>
  Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('REDIS_TIMEOUT')), ms).unref()),
  ]);

export function createResilientCache({ redis, subscriber, logger }) {
  const l1 = new BoundedLRU(1000);
  const inFlight = new Map();
  const breaker = new RedisCircuitBreaker();

  // Cross-pod L1 invalidation via Redis Pub/Sub (prevents stale local pod cache!)
  subscriber?.subscribe?.('cache:invalidate');
  subscriber?.on?.('message', (_channel, key) => l1.delete(key));

  async function getOrLoad(key, baseTtlSec, loader) {
    const l1Entry = l1.get(key);
    if (l1Entry && !l1Entry.isExpired) {
      return { data: l1Entry.value, source: 'L1' };
    }

    // Check L2 Redis (fail OPEN on OOM/timeout — never return HTTP 500 for cache!)
    if (!breaker.isOpen()) {
      try {
        const raw = await withTimeout(redis.get(key), 50);
        if (raw !== null) {
          const parsed = raw === '__NULL__' ? null : JSON.parse(raw);
          l1.set(key, parsed, 10_000);
          breaker.success();
          return { data: parsed, source: 'L2_REDIS' };
        }
      } catch (err) {
        breaker.fail();
        logger.warn({ err: err.message, key }, 'Redis GET failed — failing open');
      }
    }

    // If Redis is unhealthy AND we have a slightly stale L1 backup, serve degraded!
    if (breaker.isOpen() && l1Entry) {
      return { data: l1Entry.value, source: 'L1_STALE_FALLBACK' };
    }

    // Singleflight coalescing (prevents Cache Stampede per pod!)
    if (inFlight.has(key)) {
      const value = await inFlight.get(key);
      return { data: value, source: 'SINGLEFLIGHT' };
    }

    const promise = (async () => {
      const value = await loader();
      l1.set(key, value, 10_000);

      if (!breaker.isOpen()) {
        // Negative caching blocks Cache Penetration; +20% jitter blocks Cache Avalanche!
        const ttl = value === null
          ? 60
          : baseTtlSec + Math.floor(Math.random() * baseTtlSec * 0.2);

        redis
          .set(key, value === null ? '__NULL__' : JSON.stringify(value), 'EX', ttl)
          .catch((err) => {
            breaker.fail();
            // Handle Redis OOM gracefully instead of crashing user response!
            logger.warn({ err: err.message, key }, 'Redis SET failed (OOM?) — continuing');
          });
      }
      return value;
    })().finally(() => inFlight.delete(key));

    inFlight.set(key, promise);
    return { data: await promise, source: 'DB_ORIGIN' };
  }

  async function invalidate(key) {
    l1.delete(key);
    await redis.del(key);
    await redis.publish('cache:invalidate', key);
  }

  // Express route middleware factory
  function cacheJsonRoute(keyFn, ttlSec = 120) {
    return async (req, res, next) => {
      const key = keyFn(req);
      const originalJson = res.json.bind(res);
      try {
        const hit = await getOrLoad(key, ttlSec, () => new Promise(() => null));
        if (hit.source === 'L1' || hit.source === 'L2_REDIS' || hit.source === 'L1_STALE_FALLBACK') {
          res.setHeader('x-cache', hit.source);
          return originalJson(hit.data);
        }
      } catch (err) {
        logger.warn({ err }, 'Cache middleware bypassed');
      }
      next();
    };
  }

  return { getOrLoad, invalidate, cacheJsonRoute };
}

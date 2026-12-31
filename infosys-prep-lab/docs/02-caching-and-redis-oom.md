---
title: "Caching Failures & Redis OOM in Production"
category: "Case Study"
priority: "CRITICAL"
readTime: "13 min"
labLink: "/labs/redis-oom"
tags: ["Redis", "OOM", "Eviction", "Cache Stampede", "Singleflight", "Circuit Breaker", "L1/L2 Cache"]
---

# Case Study 02: Redis Out of Memory (OOM) & Caching Failure in Production

> **Real Interview Question:** *"Your caching layer fails because Redis runs out of memory (`OOM command not allowed when used memory > 'maxmemory'`) during peak traffic. What happens step-by-step to your API and database, how do you stop the bleeding right now, and how do you architect it so it never takes down production?"*

## What Actually Happens Step-by-Step (Blast Radius Chain)
```text
Redis hits 100% maxmemory
  ├─ If maxmemory-policy = noeviction (Redis DEFAULT!):
  │    └─ ALL writes (SET, HSET, LPUSH, XADD, INCR, rate-limit, BullMQ enqueue, session save) FAIL immediately with OOM error!
  │    └─ Reads still work, but new keys never get cached → miss rate climbs toward 100%!
  │    └─ If app doesn't catch Redis SET errors → API returns 500s!
  │
  ├─ If maxmemory-policy = allkeys-lru:
  │    └─ Redis stays alive, BUT evicts keys aggressively ("cache thrashing")
  │    └─ If you foolishly mixed Sessions/Locks/BullMQ jobs in the SAME Redis → users get logged out, locks vanish, jobs disappear!
  │
  └─ Cascading Failure → Cache Stampede (Thundering Herd):
       └─ 5,000 req/s miss Redis → all 5,000 hit PostgreSQL simultaneously → DB CPU 100%, connection pool exhausted → 504 Gateway Timeout across the ENTIRE app!
```

## Phase 1: Immediate Mitigation (First 10 Minutes — Stop the Bleeding!)
1. **Check memory breakdown (NEVER run `KEYS *` — it freezes single-threaded Redis!):**
   ```bash
   redis-cli INFO memory              # used_memory_human, maxmemory, mem_fragmentation_ratio
   redis-cli INFO stats               # evicted_keys, keyspace_hits, keyspace_misses
   redis-cli --bigkeys                # safe SCAN-based check (run against replica if possible!)
   redis-cli --memkeys                # finds largest keys by bytes
   redis-cli SLOWLOG GET 20           # spot O(N) blockers
   ```
2. **Safe runtime relief (no restart needed):**
   - Temporarily bump `CONFIG SET maxmemory <higher>` if host/ElastiCache has free RAM headroom.
   - If it's a **pure cache**, switch policy temporarily: `CONFIG SET maxmemory-policy allkeys-lru` (remember to update config file / Terraform too!).
   - Delete bloated/leaked keys using **`UNLINK`** (async background free), **NOT `DEL`** (blocks Redis main thread on big hashes/sets!).
   - Check `mem_fragmentation_ratio`: if `> 1.5`, memory fragmentation or huge spikes → `activedefrag yes` or failover to fresh replica.
3. **Protect PostgreSQL immediately:**
   - Enable **rate shedding** / degrade non-critical endpoints (analytics, recommendations).
   - Verify app **circuit breaker** opened so Node doesn't hang waiting on Redis timeouts.

## Phase 2: Redis Eviction Policies — Know Every Single One!

| Policy | Evicts | Use When |
| :--- | :--- | :--- |
| `noeviction` *(default)* | Nothing — throws `OOM` on writes | **Queues (BullMQ), distributed locks, idempotency keys, streams** (silent deletion = data corruption!) |
| `allkeys-lru` | Least recently used (any key) | **Pure cache** with power-law hot traffic |
| `allkeys-lfu` | Least frequently used (any key) | Pure cache where one-off batch scans shouldn't flush hot keys |
| `volatile-lru` / `volatile-ttl` | Only keys **with a TTL** | Mixed workload (risky! Better to **separate Redis clusters** by criticality!) |

> **Golden Architecture Rule:** NEVER put ephemeral cache, auth sessions, rate-limit counters, distributed locks, and BullMQ queues in the **same Redis instance/cluster**! Split them: Cache (`allkeys-lfu`, no persistence) vs State/Queues (`noeviction`, AOF + Multi-AZ).

## Phase 3: The 4 Classic Cache Failure Patterns & Fixes

### 1. Cache Stampede / Dogpile (Hot Key Expires → 5,000 DB Queries)
- **Fix A — Singleflight / Request Coalescing:** Deduplicate concurrent in-flight DB loads per key inside Node.js (`inFlight.get(key)`). Even across 10 pods, DB sees at most 10 queries instead of 5,000!
- **Fix B — Probabilistic Early Expiration (XFetch) / Stale-While-Revalidate (SWR):** Serve slightly stale value while 1 background worker refreshes before TTL actually hits 0.
- **Fix C — Distributed Mutex Refill:** Winner acquires `SET lock:key token NX PX 2000`, loads DB, populates cache; others wait 50ms & re-read cache.

### 2. Cache Penetration (Queries for Non-Existent IDs Bypass Cache Forever)
- **Attack:** Bot hits `GET /products/random-uuid-99999` 10k times/s → always misses cache → hammers DB.
- **Fixes:** Cache **negative sentinels** (`"__NULL__"` with short 60s TTL), validate ID format at edge, or put a **Bloom Filter** in front of DB lookup.

### 3. Cache Avalanche (100k Keys Expire at the Exact Same Second, e.g. 00:00)
- **Fix:** Always add **random TTL jitter**: `ttl = baseTtl + Math.floor(Math.random() * baseTtl * 0.2)`.

### 4. Hot Key & Big Key Problems
- **Hot Key:** One celebrity profile gets 100k RPS on one Redis shard → replicate to **L1 local in-process LRU cache** (Node `Map` with 5–30s TTL) + shard key (`hotkey:{1..10}` random read).
- **Big Key:** A 20MB JSON blob stored under 1 string key → saturates network bandwidth & stalls single-threaded Redis during serialization/eviction → split into hashes/pages, compress (gzip/lz4), or store large blobs in **S3 + cache the presigned URL/metadata**.

## Production-Safe Multi-Layer Cache Code Pattern
```ts
// L1 (Node.js bounded LRU, tiny TTL) -> L2 (Redis with short timeout + Circuit Breaker) -> Singleflight DB
async function getWithResilience<T>(key: string, ttlSec: number, loader: () => Promise<T>): Promise<T> {
  const l1Hit = l1Cache.get(key);
  if (l1Hit && !l1Hit.isExpired) return l1Hit.value; // Hot-key shield!

  if (!redisBreaker.isOpen()) {
    try {
      const raw = await withTimeout(redis.get(key), 50); // Never wait 10s on Redis!
      if (raw !== null) {
        const parsed = raw === '__NULL__' ? null : JSON.parse(raw);
        l1Cache.set(key, parsed, 10_000);
        redisBreaker.recordSuccess();
        return parsed as T;
      }
    } catch {
      redisBreaker.recordFailure(); // Fail OPEN — never throw 500 on cache read error!
    }
  }

  // Fallback: serve STALE L1 entry if Redis is unhealthy instead of crushing DB!
  if (redisBreaker.isOpen() && l1Hit) return l1Hit.value;

  // Singleflight coalescing (prevents stampede inside pod)
  return singleflight(key, async () => {
    const fresh = await loader();
    l1Cache.set(key, fresh, 10_000);
    if (!redisBreaker.isOpen()) {
      const jitteredTtl = ttlSec + Math.floor(Math.random() * ttlSec * 0.2);
      redis.set(key, fresh === null ? '__NULL__' : JSON.stringify(fresh), 'EX', jitteredTtl)
        .catch((err) => logger.warn({ err, key }, 'Redis SET failed (OOM?) — continuing'));
    }
    return fresh;
  });
}
```

## Hidden Production Redis OOM Causes Seniors Mention
1. **Keys written without TTL** (bug in cache writer or forgotten session keys).
2. **`fork()` copy-on-write during RDB/AOF rewrite** — temporarily needs up to **2× RAM**! That's why AWS ElastiCache reserves `reserved-memory-percent` (~25–30%) and sets `maxmemory` to ~70–75% of RAM.
3. **Slow Pub/Sub consumer or replica output buffer** overflowing `client-output-buffer-limit`.
4. **Redis running on `maxmemory` with no eviction alert** — alert at **75% (Warning)** and **85% (Page)**, plus track `evicted_keys` rate, hit ratio, `mem_fragmentation_ratio`, and command p99 latency.

<details>
<summary>Q: Why did our Redis stay alive at 99% RAM, yet our API suddenly froze for 3 seconds?</summary>

**Answer:** Likely either (a) someone ran an `O(N)` command (`KEYS *`, `SMEMBERS` on a huge set, or synchronous `DEL` on a giant hash instead of `UNLINK`), (b) active eviction sampled heavily with huge values without `lazyfree-lazy-eviction yes`, or (c) RDB `BGSAVE` `fork()` caused memory page stalls / swap thrashing.
</details>

<details>
<summary>Q: How do you keep L1 in-memory caches consistent across 6 NestJS/Node pods when data updates?</summary>

**Answer:** Matchcare pattern! Write to DB → `DEL` key in Redis → `PUBLISH cache:invalidate {key}` on Redis Pub/Sub (or Streams) → every pod subscribes and deletes from its local L1 LRU. Plus keep L1 TTL short (10–30s) as a self-healing safety net if a Pub/Sub message is ever dropped.
</details>

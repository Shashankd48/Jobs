---
title: "Node.js Internals, Memory Leaks & Performance"
category: "Runtime"
priority: "CRITICAL"
readTime: "14 min"
labLink: "/code-vault"
tags: ["Event Loop", "libuv", "Microtasks", "V8 GC", "Memory Leak", "Streams", "Backpressure", "Worker Threads"]
---

# Node.js Internals, Event Loop, Memory & Performance

## Event Loop Architecture (libuv) — Exact Execution Order
```text
   ┌────────────────────────────────────┐
   │  Sync JS Call Stack (runs first!)  │
   └─────────────────┬──────────────────┘
                     ▼
   ┌─────────────────────────────────────────────────────────────────┐
   │  Microtask Queue (DRAINED COMPLETELY between EVERY phase!)      │
   │    1. process.nextTick queue (runs FIRST — can starve loop!)    │
   │    2. Promise.then / queueMicrotask                             │
   └─────────────────┬───────────────────────────────────────────────┘
                     ▼
  [1] Timers (setTimeout, setInterval)
  [2] Pending I/O Callbacks (deferred TCP errors etc.)
  [3] Idle / Prepare (internal)
  [4] Poll (incoming connections, fs/net callbacks — blocks here!)
  [5] Check (setImmediate)
  [6] Close Callbacks (socket.on('close'))
      ──► loop repeats if active refs exist!
```

### Classic Interview Traps
1. **`process.nextTick()` Starvation:** Recursive `process.nextTick()` drains infinitely *before* Timers or Poll ever run → server stops answering HTTP requests completely! Prefer `setImmediate()` when deferring recursive work.
2. **`setTimeout(fn, 0)` vs `setImmediate(fn)`:**
   - At top-level main module: **non-deterministic** (depends on process boot timing vs 1ms timer threshold).
   - Inside an **I/O callback** (Poll phase): **`setImmediate` ALWAYS fires first** (Check phase immediately follows Poll!).
3. **libuv Thread Pool (`UV_THREADPOOL_SIZE`, default = 4):**
   - Network I/O (HTTP, Postgres TCP, Redis TCP) uses **OS kernel async primitives** (`epoll`/`kqueue`/`IOCP`) — does NOT consume libuv threads!
   - **File I/O (`fs.*`), `dns.lookup()`, `crypto.pbkdf2/scrypt`, `zlib`** DO use the 4-thread libuv pool! If 4 slow `fs`/crypto calls saturate it, even `dns.lookup()` stalls → bump `UV_THREADPOOL_SIZE=16` (or use `dns.resolve4()` / async external workers).

## Worker Threads vs Cluster vs Child Process vs SQS Worker

| Mechanism | Memory Model | Best For | Don't Use For |
| :--- | :--- | :--- | :--- |
| **Worker Threads** | Shared process, isolated V8 heap + optional `SharedArrayBuffer` | CPU-bound JS inside API (image/PDF parsing, embeddings math, crypto, giant JSON) | Blocking I/O scaling (event loop already excels at I/O) |
| **Cluster Module / PM2** | Separate OS processes sharing one listening port | Utilizing all vCPUs on one VM (in K8s/ECS prefer **1 process/container** + horizontal pod replicas!) | Cross-host scaling |
| **Child Process (`spawn`)** | Separate OS binary process | Calling CLI tools (`ffmpeg`, `clamscan`, Python) — avoid `exec` with untrusted input (command injection!) | Tight high-freq JS loops |
| **Dedicated Queue Worker (SQS/BullMQ)** | Isolated service/deployment | Heavy retryable jobs (PDF ingestion, RAG chunking, bulk email, reports) | Synchronous <100ms responses |

## Streams & Backpressure (Avoiding OOM on Large Exports)
**Naive (crashes pod with OOM on 2GB CSV/S3 upload!):**
```ts
const rows = await db.query('SELECT * FROM huge_table'); // Loads 2GB into V8 heap!
res.send(toCsv(rows));
```
**Production-safe (constant ~16KB–64KB RAM using `stream.pipeline`!):**
```ts
import { pipeline } from 'node:stream/promises';
// Automatically handles backpressure, error propagation, AND socket cleanup (unlike .pipe()!)
await pipeline(dbCursorStream, csvTransform, gzipStream, res);
```
> **Why `pipeline()` beats `.pipe()`:** `.pipe()` does NOT forward errors or destroy upstream streams when a client closes the browser tab mid-download → **silent memory & DB-cursor leak!**

## Finding & Fixing Memory Leaks in Production
1. **Top 5 Real Node.js Memory Leak Culprits:**
   - Unbounded global `Map` / `Set` / array cache (no LRU / max size / TTL!).
   - Forgotten `EventEmitter` listeners (`MaxListenersExceededWarning`) or `setInterval` capturing closures.
   - Retained closures holding huge request/buffer objects inside long-lived promises/timers.
   - Uncleaned `AsyncLocalStorage` / CLS or per-tenant ORM `DataSource` maps (classic in multi-tenant SaaS like `Matchcare`!).
   - Streaming without `pipeline()` when clients disconnect mid-response.
2. **Diagnosis Workflow:**
   - Monitor `process.memoryUsage()` (`rss` vs `heapUsed` vs `external`/`arrayBuffers`). If `rss` climbs monotonically across GC cycles → leak! If `external` climbs → `Buffer`/native C++ addon leak!
   - Take **2–3 V8 Heap Snapshots** (e.g., `v8.writeHeapSnapshot()` or `--inspect` + Chrome DevTools via SSH tunnel on *canary/staging* pod — careful, snapshots pause event loop!). Compare **Objects allocated between Snapshot 1 and 2** + inspect **Retainers**.
   - **Container Rule:** Set `NODE_OPTIONS="--max-old-space-size=768"` on a **1GiB** container (~70–75% of limit) so V8 runs aggressive GC *before* Linux kernel fires `OOMKilled (Exit 137)`!

## Graceful Shutdown (Zero-Downtime Deploys on ECS/K8s)
```ts
let shuttingDown = false;
app.get('/health/ready', (_req, res) => shuttingDown ? res.status(503).send('draining') : res.send('ok'));

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true; // Readiness flips 503 immediately so LB stops sending NEW traffic
  logger.info({ signal }, 'Graceful shutdown started');
  const forceExit = setTimeout(() => process.exit(1), 25_000).unref();

  await new Promise<void>((resolve) => server.close(() => resolve())); // Drain in-flight HTTP
  await Promise.allSettled([dbPool.end(), redis.quit(), sqsConsumer.stop()]);
  clearTimeout(forceExit);
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
```
> **Trap:** If `CMD ["npm", "start"]` is used in Docker, `npm` eats `SIGTERM` and Node never shuts down cleanly! Always use **`ENTRYPOINT ["/sbin/tini", "--"]` + `CMD ["node", "dist/main.js"]`**.

## Event Loop Health Monitoring
- Track **Event Loop Lag** (`monitorEventLoopDelay()` from `node:perf_hooks` → export p99 to Prometheus/CloudWatch). Alert when p99 > **100ms**.
- Common hidden event-loop blockers: `JSON.parse`/`stringify` on 50MB payloads, catastrophic regex (ReDoS), `bcrypt.hashSync`, `fs.readFileSync`, tight loops.

## Real Express.js Production Code Samples (Open in Code Vault!)
Open `/code-vault` (VS Code Browser Workbench) → `backend-lab/express/` for 6 complete, syntax-checked production Express files:
- `01-server-bootstrap-graceful.mjs` — `trust proxy`, correlation IDs, raw webhook body, `/health/live` vs `/health/ready`, `keepAliveTimeout = 65s` (ALB/Nginx 502 fix!), `SIGTERM` drain, central error handler.
- `02-checkout-race-condition-route.mjs` — `POST /orders` atomic conditional `UPDATE`, idempotency keys, deadlock retry (`40P01`), Outbox insert, and `POST /seats/:seatId/hold`.
- `03-redis-cache-middleware.mjs` — L1 bounded LRU + L2 Redis circuit breaker (fail open on OOM!), Singleflight coalescing, TTL jitter, `__NULL__` caching & Pub/Sub invalidation.
- `04-webhook-auth-ratelimit.mjs` — Timing-safe raw-body HMAC webhook check, RS256 JWT pinning + revocation, and atomic Lua sliding-window rate limiter.
- `05-ai-sse-streaming-route.mjs` — AI SSE stream with PII scrubbing, injection check, tenant token budget, `X-Accel-Buffering: no`, ACL RAG pre-filter & `req.on('close')` abort propagation.
- `06-streaming-export-worker.mjs` — Memory-safe 2GB CSV download via `stream.pipeline()` + gzip backpressure and Worker Threads CPU offload with timeout.

<details>
<summary>Q: `process.on('uncaughtException')` — should you catch it and keep running?</summary>

**Answer:** **No.** After an `uncaughtException`, V8/application state (open transactions, locks, corrupted singletons) is undefined. Log synchronously with context, trigger graceful drain with a short timeout, and **exit non-zero** so Kubernetes/ECS/PM2 restarts a clean process.
</details>

<details>
<summary>Q: Why does a Node.js API sometimes get `OOMKilled` even when `heapUsed` looks low?</summary>

**Answer:** `heapUsed` only tracks V8 JS heap! **`Buffer` allocations (`external` / `arrayBuffers`), native C++ addons (Sharp, Canvas, TLS), and child processes** live outside V8 heap inside **RSS**. Always monitor container RSS against cgroup limit, not just `heapUsed`.
</details>

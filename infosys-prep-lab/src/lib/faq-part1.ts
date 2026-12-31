import { DIAGRAMS, type DiagramMeta } from './diagrams';

export type FaqTopic =
  | 'Node.js'
  | 'Databases'
  | 'Caching & Redis'
  | 'Concurrency'
  | 'Nginx & Networking'
  | 'Distributed Systems'
  | 'Security'
  | 'AWS & DevOps'
  | 'AI-First';

export interface FaqItem {
  num: number;
  id: string;
  topic: FaqTopic;
  question: string;
  shortAnswer: string;
  explanation: string;
  diagram?: DiagramMeta;
  mermaid?: string;
  mermaidCaption?: string;
  code?: { filename: string; lang: string; snippet: string };
  edgeCases: string[];
  guideHref: string;
}

export const FAQ_PART_1: FaqItem[] = [
  {
    num: 1,
    id: 'q01-event-loop',
    topic: 'Node.js',
    question: 'How does the Node.js Event Loop actually work?',
    shortAnswer:
      'Node runs your JavaScript on one fast main thread, hands slow I/O errands (DB, HTTP, disk) to the OS or libuv worker pool, and runs callbacks as soon as each errand finishes.',
    explanation:
      'Think of a single restaurant waiter serving 100 tables. Instead of standing by the oven waiting 10 minutes for one pizza, the waiter drops the ticket with the kitchen, takes 20 more orders, and delivers each pizza when the bell rings. Network calls (Postgres, Redis, HTTP) use the OS async engine (`epoll`/`kqueue`) with zero thread-pool usage; `fs`, `dns.lookup`, `zlib`, and `crypto.pbkdf2` share libuv’s 4-thread pool.',
    diagram: DIAGRAMS.eventloop,
    edgeCases: [
      'A single blocking CPU loop (giant `JSON.parse`, ReDoS regex, `bcrypt.hashSync`) freezes EVERY concurrent user — even `/health` checks!',
      'Four slow `fs` or `crypto.pbkdf2` calls saturate libuv’s default 4-thread pool and can stall `dns.lookup()` too (fix: `UV_THREADPOOL_SIZE=16`).',
      'Monitor Event Loop Lag (`monitorEventLoopDelay()`) and alert when p99 lag exceeds ~100ms.',
    ],
    guideHref: '/notes/02-typescript-and-nodejs',
  },
  {
    num: 2,
    id: 'q02-microtasks-order',
    topic: 'Node.js',
    question: 'What is the difference between `process.nextTick`, `Promise.then`, `setTimeout(0)`, and `setImmediate`?',
    shortAnswer:
      'Synchronous code runs first, then microtasks drain completely (`nextTick` before `Promise.then`), and only then do event loop phases run (`Timers` → `Poll` → `Check/setImmediate`).',
    explanation:
      '`process.nextTick` and `Promise.then` cut right in front of the line between every event loop phase. Think of them as urgent sticky notes the waiter reads before walking back out to the tables. Inside an I/O callback (Poll phase), `setImmediate` always fires before `setTimeout(0)` because Check immediately follows Poll.',
    mermaid: `flowchart LR
    S["1. Sync JS\nCall Stack"] --> N["2. process.nextTick\nQueue"]
    N --> P["3. Promise.then /\nqueueMicrotask"]
    P --> T["4. Timers\nsetTimeout(0)"]
    T --> IO["5. Poll\nI/O Callbacks"]
    IO --> C["6. Check\nsetImmediate"]`,
    mermaidCaption: 'Microtasks (steps 2 and 3) drain completely between EVERY phase of the loop.',
    code: {
      filename: 'event-loop-order.mjs',
      lang: 'javascript',
      snippet: `// Inside a macrotask (e.g. setTimeout or I/O callback):
console.log('1: sync');
setTimeout(() => console.log('5: setTimeout(0)'), 0);
Promise.resolve().then(() => console.log('3: Promise.then'));
process.nextTick(() => console.log('2: process.nextTick'));
console.log('1b: sync end');
// Inside an I/O callback, setImmediate fires BEFORE setTimeout(0)!`,
    },
    edgeCases: [
      'Recursive `process.nextTick()` starves Timers and Poll forever — freezing HTTP traffic! Use `setImmediate()` when deferring recursive work.',
      'At top-level ESM (`.mjs`), the module runs inside V8’s Promise wrapper so `Promise.then` can run before `nextTick` — classic subtle trap!',
      'Top-level `setTimeout(0)` vs `setImmediate()` outside I/O is non-deterministic.',
    ],
    guideHref: '/docs/04-nodejs-internals-and-performance',
  },
  {
    num: 3,
    id: 'q03-race-condition-stock',
    topic: 'Concurrency',
    question: 'Two users try to buy the last item (`stock = 1`) or book the same ticket seat at the exact same millisecond. How do you prevent double-booking?',
    shortAnswer:
      'Never check `if (stock > 0)` in Node.js memory. Push the rule into PostgreSQL using an atomic conditional `UPDATE ... WHERE stock >= 1`, backed by `CHECK (stock >= 0)` and `UNIQUE(idempotency_key)`.',
    explanation:
      'Because `await` pauses your function in Node.js, both User A and User B read `stock = 1` before either writes `0`, selling 2 orders for 1 unit! With an atomic `UPDATE`, Postgres locks that row for microseconds, lets User A succeed (`1 row updated` → `201 Confirmed`), and re-evaluates the condition for User B (`0 rows updated` → `409 Sold Out`). For ticket seats where users take 5 minutes to pay, claim a 10-minute temporary hold first (`status = HELD`, `hold_expires = now() + 10m`).',
    diagram: DIAGRAMS.race,
    code: {
      filename: 'buy-atomic.sql',
      lang: 'sql',
      snippet: `BEGIN;
  UPDATE products
  SET stock = stock - 1, version = version + 1
  WHERE id = $1 AND stock >= 1
  RETURNING id, stock; -- 0 rows -> ROLLBACK & return 409 Sold Out!

  INSERT INTO orders (user_id, product_id, status, idempotency_key)
  VALUES ($user, $1, 'CONFIRMED', $idem_key)
  ON CONFLICT (idempotency_key) DO NOTHING;
COMMIT;`,
    },
    edgeCases: [
      'Never call Stripe/Razorpay HTTP APIs inside a DB transaction — it holds locks open and exhausts the connection pool!',
      'Late payment webhook after a 10-min seat hold expires → emit an automatic refund via Outbox instead of leaving the user charged with no seat.',
      'In-memory JS mutexes fail completely once you run 2+ Node processes or Kubernetes pods.',
    ],
    guideHref: '/docs/01-concurrency-and-race-conditions',
  },
  {
    num: 4,
    id: 'q04-optimistic-vs-pessimistic',
    topic: 'Concurrency',
    question: 'Optimistic Locking vs Pessimistic Locking — how do they differ and when does each fail?',
    shortAnswer:
      'Pessimistic locking (`FOR UPDATE`) locks the row upfront so others wait; Optimistic locking (`version` column CAS) reads freely and checks the version only at update time.',
    explanation:
      'Imagine editing a shared Google Doc vs booking a single concert seat. If two editors rarely touch the same paragraph (low contention), optimistic locking avoids locking overhead — whoever saves second simply retries. If 5,000 fans smash the exact same `stock = 1` row (high contention), optimistic locking wastes huge CPU on failed retries, so atomic conditional `UPDATE` or pessimistic `FOR UPDATE NOWAIT` wins.',
    mermaid: `flowchart TD
    Q{"How high is write\ncontention on 1 row?"} -->|Low contention| OPT["Optimistic Lock (CAS)\nWHERE version = expected\nNo lock held during reads"]
    Q -->|Single-row counter| ATOM["Atomic Conditional UPDATE\nWHERE stock >= 1\nFastest — microsecond lock"]
    Q -->|Multi-table complex rules| PESS["Pessimistic Lock\nSELECT ... FOR UPDATE\nSort IDs ASC (no deadlocks!)"]`,
    mermaidCaption: 'Pick the locking strategy by contention level and transaction complexity.',
    edgeCases: [
      'Deadlock (`40P01`) on multi-item carts: Tx A locks SKU 1→2, Tx B locks SKU 2→1. Always lock rows in sorted `ORDER BY id ASC` order!',
      'Plain `FOR UPDATE` blocks connections in a queue under spikes — use `NOWAIT` to fail fast with `409 Conflict`.',
      'Always add exponential backoff + random jitter and a retry cap on optimistic retries.',
    ],
    guideHref: '/docs/01-concurrency-and-race-conditions',
  },
  {
    num: 5,
    id: 'q05-redis-oom',
    topic: 'Caching & Redis',
    question: 'What happens when Redis runs out of memory (OOM) in production, and how do you stop the bleeding and prevent recurrence?',
    shortAnswer:
      'Under Redis’s default `noeviction`, all writes (`SET`, sessions, BullMQ jobs) immediately throw OOM errors; uncaught errors return `500`s and cache misses stampede PostgreSQL. Mitigate safely, isolate workloads, and fail open with L1 + Singleflight + Circuit Breaker.',
    explanation:
      'First check `INFO memory`, `--bigkeys` (never `KEYS *`!), and `SLOWLOG`. Free safe bloated keys using async `UNLINK` (not blocking `DEL`), bump `maxmemory` if host RAM allows, or switch a pure cache to `allkeys-lru` / `allkeys-lfu`. Long term, separate pure caches (`allkeys-lfu`) from durable state like locks/queues/sessions (`noeviction` + AOF), and keep `maxmemory` at ~70–75% of RAM for `fork()` copy-on-write headroom.',
    diagram: DIAGRAMS.redis,
    edgeCases: [
      'Restarting Redis wipes the cache cold — triggering a 100% miss stampede that instantly overloads PostgreSQL!',
      'RDB/AOF background saves call `fork()`, which can briefly double memory usage via copy-on-write.',
      'Slow Pub/Sub consumers can overflow `client-output-buffer-limit` and trigger OOM.',
    ],
    guideHref: '/docs/02-caching-and-redis-oom',
  },
  {
    num: 6,
    id: 'q06-stampede-penetration-avalanche',
    topic: 'Caching & Redis',
    question: 'What is the difference between Cache Stampede, Cache Penetration, and Cache Avalanche?',
    shortAnswer:
      'Stampede = 1 hot key expires and slams DB. Penetration = queries for non-existent IDs bypass cache forever. Avalanche = thousands of keys expire at the exact same second.',
    explanation:
      'All three end the same way: your database suddenly takes traffic it was never sized for. Fix **Stampede** with Singleflight request coalescing (1 DB load per pod) or Stale-While-Revalidate. Fix **Penetration** by caching negative sentinels (`"__NULL__"` for 60s), validating IDs, or using a Bloom Filter. Fix **Avalanche** by adding random ±20% jitter to every TTL.',
    mermaid: `flowchart LR
    S["Stampede\n(1 hot key expires)"] --> SF["Fix: Singleflight /\nStale-While-Revalidate"]
    P["Penetration\n(fake missing IDs)"] --> NF["Fix: Cache __NULL__ (60s)\n+ Bloom Filter"]
    A["Avalanche\n(100k expire together)"] --> JT["Fix: Random TTL Jitter\nttl + random(20%)"]`,
    mermaidCaption: 'Three distinct caching failure modes — each needs its own targeted fix.',
    edgeCases: [
      'When caching `"__NULL__"` for a missing ID, remember to delete that sentinel immediately if that ID is later created!',
      'Cross-pod Stampede with 20 replicas: add a short Redis refill mutex (`SET NX PX 2000`) while other pods read slightly stale data.',
    ],
    guideHref: '/docs/02-caching-and-redis-oom',
  },
  {
    num: 7,
    id: 'q07-l1-l2-invalidation',
    topic: 'Caching & Redis',
    question: 'You use both L1 (in-memory Node LRU) and L2 (Redis) across 6 API pods. When data updates, how do you stop pods from serving stale L1 data?',
    shortAnswer:
      'Commit to the DB, delete the Redis key, and `PUBLISH cache:invalidate {key}` over Redis Pub/Sub so every pod immediately evicts its local L1 entry — plus keep L1 TTL short (10–30s) as a safety net.',
    explanation:
      'Updating Redis alone leaves the other 5 Node.js pods happily serving old values out of their local RAM! Broadcasting invalidation events over Pub/Sub keeps all 6 pods consistent within milliseconds while preserving blazing-fast L1 RAM reads for hot keys.',
    mermaid: `sequenceDiagram
    participant A as Pod A (Writer)
    participant DB as PostgreSQL
    participant R as Redis (L2 + Pub/Sub)
    participant B as Pod B..F (Local L1)
    A->>DB: 1. UPDATE row & COMMIT
    A->>R: 2. DEL key
    A->>R: 3. PUBLISH cache:invalidate key
    R-->>B: 4. Broadcast key
    B->>B: 5. l1Cache.delete(key)`,
    mermaidCaption: 'Redis Pub/Sub clears local L1 caches across all pods in milliseconds.',
    edgeCases: [
      'Pub/Sub is fire-and-forget — if Pod B briefly disconnects during a deploy, a short 10–30s L1 TTL heals it automatically.',
      'Always bound L1 cache size (LRU max entries) so local caching never becomes a memory leak!',
    ],
    guideHref: '/docs/02-caching-and-redis-oom',
  },
  {
    num: 8,
    id: 'q08-indexes-explain',
    topic: 'Databases',
    question: 'How do database indexes work, and why might PostgreSQL ignore an index you created?',
    shortAnswer:
      'An index (usually B-Tree) works like a sorted book index so Postgres jumps straight to matching rows instead of scanning the whole table. Postgres ignores it when queries transform the column, violate column order, use leading wildcards, or match most of the table.',
    explanation:
      'For composite indexes, follow the **ESR rule** (Equality → Sort → Range): if your query filters `WHERE tenant_id = ? AND status = ? AND created_at > ? ORDER BY created_at DESC`, index `(tenant_id, status, created_at DESC)`. Always verify using `EXPLAIN (ANALYZE, BUFFERS)` — not guesswork!',
    code: {
      filename: 'indexes.sql',
      lang: 'sql',
      snippet: `-- Composite ESR + Partial index (ALWAYS use CONCURRENTLY in prod!)
CREATE INDEX CONCURRENTLY idx_orders_esr
  ON orders (tenant_id, status, created_at DESC);

-- ❌ Ignored: LOWER(email) wraps column, LIKE '%abc' has leading wildcard
-- ✅ Fix: functional index ON users (LOWER(email)) or pg_trgm GIN index`,
    },
    mermaid: `flowchart TD
    Q["Query slow even\nwith an index?"] --> E["Run EXPLAIN\n(ANALYZE, BUFFERS)"]
    E --> C1["Function on column?\nLOWER(email) -> functional idx"]
    E --> C2["Leading wildcard?\nLIKE '%x' -> GIN pg_trgm"]
    E --> C3["Wrong composite order?\nReorder using ESR rule"]
    E --> C4["Stale table stats?\nRun ANALYZE orders"]`,
    mermaidCaption: 'Always diagnose with EXPLAIN (ANALYZE, BUFFERS) before adding more indexes.',
    edgeCases: [
      'Creating an index WITHOUT `CONCURRENTLY` in Postgres locks all writes on the table!',
      'Every extra index slows down `INSERT`/`UPDATE`/`DELETE` — drop unused indexes regularly (`pg_stat_user_indexes`).',
      'Postgres does NOT automatically index child foreign-key columns — unindexed FKs cause full-table locks on parent deletes.',
    ],
    guideHref: '/docs/05-databases-transactions-and-scaling',
  },
  {
    num: 9,
    id: 'q09-acid-mvcc-isolation',
    topic: 'Databases',
    question: 'Explain ACID, PostgreSQL MVCC, and Isolation Levels (including Write Skew).',
    shortAnswer:
      'MVCC stores row versions so readers never block writers and writers never block readers. Stronger isolation prevents more race anomalies (Dirty Read → Non-Repeatable Read → Phantom → Write Skew) at the cost of extra conflict retries.',
    explanation:
      'Instead of overwriting a row on disk, PostgreSQL writes a new version stamped with transaction IDs (`xmin`/`xmax`). Concurrent readers keep seeing the old committed snapshot cleanly. Later, `VACUUM` reclaims old dead versions. PostgreSQL defaults to `READ COMMITTED`; use `SERIALIZABLE` (with retry on error `40001`) or explicit locking to stop **Write Skew** (e.g., two on-call doctors both removing themselves simultaneously so 0 remain).',
    mermaid: `flowchart LR
    U["UPDATE row"] --> NEW["Writes NEW tuple\n(xmin = tx2)"]
    U --> OLD["Marks OLD tuple dead\n(xmax = tx2)"]
    OLD --> V["VACUUM later reclaims\nspace (when no tx needs it)"]
    R["Active Reader (tx1)"] --> OLD`,
    mermaidCaption: 'MVCC lets concurrent readers see consistent old versions without blocking writers.',
    edgeCases: [
      'A single forgotten `idle in transaction` session prevents `VACUUM` from cleaning dead rows across the ENTIRE database (bloat + XID wraparound risk!).',
      'Always set `idle_in_transaction_session_timeout = \'10s\'` on production API roles.',
    ],
    guideHref: '/docs/05-databases-transactions-and-scaling',
  },
  {
    num: 10,
    id: 'q10-n-plus-1',
    topic: 'Databases',
    question: 'What is the N+1 query problem and how do you fix it?',
    shortAnswer:
      'Fetching a list of `N` parent records (1 query) and then looping to fetch each child record separately (`N` more queries) = `N + 1` round trips. Fix by batching with `JOIN`, `WHERE id = ANY(...)`, or `DataLoader`.',
    explanation:
      'Even if each query takes only 2ms, running 101 round trips adds 200ms+ of network latency and floods your connection pool under load. ORMs (TypeORM, Prisma, Mongoose) make it super easy to accidentally trigger N+1 inside loops or GraphQL resolvers.',
    mermaid: `flowchart LR
    subgraph BAD["❌ N+1 (101 Round Trips)"]
      B1["1. SELECT 100 orders"] --> B2["2. SELECT user #1"] --> B3["... SELECT user #100"]
    end
    subgraph GOOD["✅ Batched (2 Round Trips)"]
      G1["1. SELECT 100 orders"] --> G2["2. SELECT users\nWHERE id = ANY($ids)"]
    end`,
    mermaidCaption: 'Batching collapses 101 network round trips into 1–2 fast indexed queries.',
    edgeCases: [
      'Be careful with huge `JOIN`s across two 1-to-many relations — they create Cartesian product row explosions!',
      'Assert max SQL query counts in integration tests so future PRs can’t silently reintroduce N+1.',
    ],
    guideHref: '/docs/05-databases-transactions-and-scaling',
  },
  {
    num: 11,
    id: 'q11-idempotency',
    topic: 'Concurrency',
    question: 'How do you prevent duplicate payments or duplicate orders when clients retry on a flaky network?',
    shortAnswer:
      'Require a client-generated UUID `Idempotency-Key` header per user action, enforce `UNIQUE(idempotency_key)` in Postgres (and forward it to Stripe/Razorpay), and return the exact saved response on duplicate calls.',
    explanation:
      'When a mobile user taps "Pay" inside an elevator, the server might finish charging the card right before the TCP response drops. The client naturally retries. Without an idempotency key, the user gets charged twice. With it, the server recognizes the key and replays the original `200/201` result safely.',
    mermaid: `sequenceDiagram
    participant C as Mobile Client
    participant API as Express API
    participant DB as PostgreSQL (UNIQUE key)
    C->>API: POST /pay (Idempotency-Key: abc-123)
    API->>DB: Charge & save order (abc-123)
    Note over C,API: Network drops response!
    C->>API: Retry POST /pay (Idempotency-Key: abc-123)
    API->>DB: SELECT by abc-123 -> FOUND!
    API-->>C: Return saved 201 result (NO double charge)`,
    mermaidCaption: 'Idempotency makes retries completely safe even across dropped responses.',
    edgeCases: [
      'Verify request payload hash matches the original key — reject mismatched reuse with `422 Unprocessable Entity`!',
      'Handle two simultaneous retries racing past `SELECT` by catching Postgres unique violation `23505`.',
    ],
    guideHref: '/docs/01-concurrency-and-race-conditions',
  },
  {
    num: 12,
    id: 'q12-cursor-pagination',
    topic: 'Databases',
    question: 'Why does `OFFSET` pagination fail at scale, and how does Cursor (Keyset) pagination fix it?',
    shortAnswer:
      '`OFFSET 500000 LIMIT 20` scans and discards 500,000 rows AND causes duplicate/missing items when new rows insert mid-scroll. Cursor pagination uses `(created_at, id) < ($ts, $id)` for O(log N) speed and stable scrolling.',
    explanation:
      'Imagine reading page 1 of a live Twitter/Instagram feed. While you read, 3 new posts get inserted at the top. When you ask for `OFFSET 20`, everything shifted down by 3 — so you see 3 posts you already read! Keyset pagination bookmarks the exact last row you saw instead of counting row numbers.',
    code: {
      filename: 'cursor-pagination.sql',
      lang: 'sql',
      snippet: `-- Composite index: (created_at DESC, id DESC)
SELECT id, title, created_at
FROM orders
WHERE (created_at, id) < ($last_created_at, $last_id)
ORDER BY created_at DESC, id DESC
LIMIT 20;`,
    },
    mermaid: `flowchart LR
    OFF["OFFSET 500000\nScans 500,020 rows\nDuplicates on inserts"] -.replace with.-> CUR["Keyset Cursor\nWHERE (ts, id) < cursor\nJumps via B-Tree O(log N)"]`,
    mermaidCaption: 'Keyset pagination stays equally fast on page 1 and page 50,000.',
    edgeCases: [
      'Always include a UNIQUE tie-breaker (`id`) alongside `created_at` — otherwise rows sharing the same millisecond get skipped!',
      'Don’t combine `OFFSET` with deep pages on admin tables; if jump-to-page is required, cap max pages or use estimated counts.',
    ],
    guideHref: '/docs/12-production-edge-cases-compendium',
  },
  {
    num: 13,
    id: 'q13-memory-leak-oomkilled',
    topic: 'Node.js',
    question: 'Your Node.js container gets `OOMKilled (Exit Code 137)` every 24 hours. How do you find and fix the leak?',
    shortAnswer:
      'Compare `heapUsed` vs container `RSS`/`external`, capture 2–3 V8 heap snapshots hours apart on an isolated canary pod, inspect retaining objects (Maps, listeners, closures, unclosed pools), and cap V8 old-space to ~75% of container RAM.',
    explanation:
      'Exit Code `137` means Linux killed the process because total container memory (RSS — NOT just V8 JS heap!) crossed the cgroup limit. Top real-world culprits: unbounded in-memory `Map` caches without TTL/max size, forgotten `EventEmitter` listeners, per-tenant ORM `DataSource` pools never evicted, or streams not using `pipeline()`.',
    mermaid: `flowchart LR
    A["Monitor RSS vs\nheapUsed"] --> B{"heapUsed\nclimbing?"}
    B -->|Yes| C["2 Heap Snapshots\nhours apart -> diff\nRetainers tree"]
    B -->|No: external/RSS high| D["Check Buffers, Sharp,\nnative addons & child procs"]
    C --> E["Fix leak + set\n--max-old-space-size=75%"]
    D --> E`,
    mermaidCaption: 'Always check RSS vs heapUsed first — Buffer leaks never show up in heapUsed!',
    edgeCases: [
      'NEVER take a heap snapshot on your main high-traffic pod — it pauses the event loop for seconds and triggers probe failures!',
      'Set `NODE_OPTIONS="--max-old-space-size=768"` on a `1Gi` container so V8 GCs aggressively before Linux kills it.',
    ],
    guideHref: '/docs/04-nodejs-internals-and-performance',
  },
  {
    num: 14,
    id: 'q14-streams-backpressure',
    topic: 'Node.js',
    question: 'What are Streams and Backpressure in Node.js — how do you export a 2GB CSV safely?',
    shortAnswer:
      'Never load 2GB into RAM with `res.send()`. Stream chunks end-to-end with `stream.pipeline(dbCursor, toCsv, gzip, res)` so Node pauses reading automatically whenever the slow client falls behind.',
    explanation:
      'Backpressure is like pouring water through a funnel: if the DB produces rows faster than the user’s mobile connection can download them, naive `.write()` buffers gigabytes in RAM until the pod crashes. `pipeline()` pauses the producer when the internal buffer (`highWaterMark`) fills up and resumes once drained — keeping RAM flat at ~16–64KB!',
    mermaid: `flowchart LR
    DB["DB Cursor Stream\n(fast producer)"] -->|"highWaterMark\npause/resume"| TR["CSV Transform\n+ Gzip"]
    TR -->|"backpressure"| RES["HTTP Client\n(slow Wi-Fi)"]`,
    mermaidCaption: 'Backpressure keeps memory flat (~64KB) whether exporting 5MB or 50GB.',
    code: {
      filename: 'csv-export.mjs',
      lang: 'javascript',
      snippet: `import { pipeline } from 'node:stream/promises';
// Automatically handles backpressure, errors & closes DB cursor on tab close!
await pipeline(dbCursorStream, csvTransform, createGzip(), res);`,
    },
    edgeCases: [
      'Avoid legacy `.pipe()` — it does NOT propagate errors or destroy the DB cursor if a client closes their browser mid-download!',
      'For multi-minute reports, generate asynchronously in a worker, stream to S3 multipart upload, and share a short-lived presigned URL.',
    ],
    guideHref: '/docs/04-nodejs-internals-and-performance',
  },
  {
    num: 15,
    id: 'q15-workers-vs-cluster',
    topic: 'Node.js',
    question: 'Worker Threads vs Cluster vs Child Process vs SQS Queue Worker — when do you pick each?',
    shortAnswer:
      'Worker Threads = CPU work inside 1 service. Cluster = use all vCPUs on 1 VM (in K8s/ECS just scale replicas!). Child Process = external CLI binaries (`ffmpeg`, `clamscan`). SQS Worker = heavy, retryable background jobs.',
    explanation:
      'Because JS executes on one thread, CPU-heavy tasks (PDF generation, image resizing, embedding math) block other requests. Worker Threads run JS on parallel CPU cores within the same container. For anything that takes seconds, might fail, or needs retries/DLQ, offload it completely to a separate SQS/BullMQ worker deployment so API pods stay snappy.',
    mermaid: `flowchart TD
    T{"What kind of work?"} -->|Fast CPU in request| W["Worker Threads\n(isolated V8 heap, timeout)"]
    T -->|Run CLI tool| CP["Child Process (spawn)\nNever exec() untrusted input"]
    T -->|Multi-core single VM| CL["Cluster / PM2\n(In K8s/ECS use pod replicas!)"]
    T -->|Slow / retryable job| Q["Dedicated Queue Worker\n(SQS / BullMQ + DLQ)"]`,
    mermaidCaption: 'Match the isolation mechanism to CPU profile, retry needs, and deployment platform.',
    edgeCases: [
      'Never pass user input into `child_process.exec()` — command injection vulnerability! Use `spawn()` / `execFile()` with an arg array.',
      'Always wrap Worker Threads with a hard timeout and `worker.terminate()` so runaway tasks can’t leak cores.',
    ],
    guideHref: '/docs/04-nodejs-internals-and-performance',
  },
];

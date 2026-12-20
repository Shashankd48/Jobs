[← 01 Frontend Basics](01-frontend-basics.md) | [🏠 Master README](../README.md) | [Next: 03 NestJS & Backend APIs →](03-nestjs-and-backend-apis.md)

# 02 — TypeScript Mastery & Node.js Internals

> **Day 1 (Afternoon) • ~3 hrs • Priority: CRITICAL (Guaranteed in EVERY Senior Backend round!)**  
> **CV Tie-In:** `TypeScript`, `JavaScript (ES6+)`, `Node.js`, `Non-Blocking I/O`, `Worker Processes`, `Event-Driven Programming`, `Linux cron`

---

## 1. TypeScript Mastery (Senior-Level Concepts)

### Types vs Interfaces, Structural Typing & Safety
- **Structural Typing (Duck Typing):** If type `B` has all properties of type `A` with compatible types, `B` is assignable to `A`.
- **`interface` vs `type`:**
  - `interface`: Declaration merging (useful for global augmentations like Express `Request`), object contracts, `extends`.
  - `type`: Unions (`A | B`), intersections (`A & B`), tuples, mapped/conditional types, primitives.
- **`unknown` vs `any` vs `never`:**
  - `any`: Turns off type-checking (avoid in production!).
  - `unknown`: Safe top type—must **narrow** (`typeof`, `instanceof`, Zod, type guard) before use.
  - `never`: Unreachable/impossible type—powers **exhaustive switch checking**!

```ts
// Discriminated Union + Exhaustive `never` Check (Result / Either Pattern!)
export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

type Status = 'PENDING' | 'FILLED' | 'CANCELLED';

function handleStatus(status: Status): string {
  switch (status) {
    case 'PENDING': return 'Waiting in order book';
    case 'FILLED': return 'Trade executed';
    case 'CANCELLED': return 'Order cancelled';
    default: {
      const _exhaustive: never = status; // Compile-time error if a new status is added!
      return _exhaustive;
    }
  }
}

// TypeScript Generics + Utility Types You Must Know
type UserDTO = { id: string; email: string; passwordHash: string; role: 'admin' | 'user' };
type PublicUser = Omit<UserDTO, 'passwordHash'>;
type PatchUser = Partial<Pick<UserDTO, 'email' | 'role'>>;
type RoleMap = Record<UserDTO['role'], string[]>;
type AsyncReturn<T extends (...args: any[]) => Promise<any>> = Awaited<ReturnType<T>>;
```

> [!IMPORTANT]
> **Runtime vs Compile-Time Trap:** TypeScript types **disappear at runtime** after compilation! Never trust `body as CreateOrderDto` to validate incoming HTTP JSON. Always validate at system boundaries using **Zod** or **class-validator** (`ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`).

---

## 2. Node.js Architecture: V8, libuv & The Event Loop

```mermaid
flowchart TB
    JS["Your JS/TS Code\n(Single Main Thread)"] --> V8["V8 Engine\n(Call Stack + Heap Memory)"]
    JS --> Bindings["Node.js C++ Bindings"]
    Bindings --> Libuv["libuv"]
    Libuv --> OS["OS Async I/O\n(epoll / IOCP / kqueue)\nTCP, HTTP, Sockets"]
    Libuv --> Pool["libuv Thread Pool\n(Default: 4 threads)\nfs, dns.lookup, crypto, zlib"]
```

### Crucial Distinction: What Uses OS Kernel Async vs libuv Thread Pool?
- **OS Kernel (Non-Blocking, Zero Thread Pool Cost):** Network I/O (`http`, `https`, TCP, WebSockets, PostgreSQL/Redis sockets).
- **libuv Thread Pool (`UV_THREADPOOL_SIZE`, default = 4, max = 1024):**
  - File system ops (`fs.readFile`, etc.)
  - `dns.lookup()` *(Note: `dns.resolve4()` uses network c-ares, NOT thread pool!)*
  - Heavy `crypto` (`pbkdf2`, `scrypt`, `bcrypt` async)
  - `zlib` compression/decompression

> [!WARNING]
> **Production Trap:** Running 50 concurrent `bcrypt.hash()` calls saturates the default 4-thread libuv pool, starving `fs` and `dns.lookup()` across the entire Node process! Fix: increase `UV_THREADPOOL_SIZE` cautiously (matching CPU cores), offload heavy CPU/hash work to a **Worker Thread** / queue, or tune cost factor appropriately.

### The 6 Event Loop Phases (Exact Execution Order!)

```mermaid
flowchart LR
    T["1. Timers\n(setTimeout, setInterval)"] --> P["2. Pending Callbacks\n(I/O errors)"]
    P --> Idle["3. Idle / Prepare\n(internal)"]
    Idle --> Poll["4. Poll\n(I/O callbacks, waits)"]
    Poll --> Check["5. Check\n(setImmediate)"]
    Check --> Close["6. Close Callbacks\n(socket.on close)"]
    Close --> T
```

**Microtask Priority (Drains BETWEEN EVERY phase & after every callback!):**
1. **`process.nextTick()` queue** (highest priority — can starve the event loop if called recursively!)
2. **Promise Microtask queue** (`.then`, `await`, `queueMicrotask`)
3. Next Event Loop macrotask phase (`setTimeout`, `Poll`, `setImmediate`, `Close`)

```ts
// Trace this output cold — classic senior interview question!
console.log('1: sync');

setTimeout(() => console.log('2: timeout'), 0);
setImmediate(() => console.log('3: immediate'));

Promise.resolve().then(() => {
  console.log('4: promise');
  process.nextTick(() => console.log('5: nextTick inside promise'));
});

process.nextTick(() => console.log('6: nextTick'));
console.log('7: sync end');

// Guaranteed: 1 → 7 → 6 → 4 → 5 → (2 and 3: order nondeterministic from top-level;
// INSIDE an I/O callback, setImmediate ALWAYS runs BEFORE setTimeout(0)!)
```

---

## 3. Asynchronous Patterns & Error Handling

- **Promise Combinators:**
  - `Promise.all([...])`: Fail-fast — rejects on *first* rejection. Use when all results are mandatory.
  - `Promise.allSettled([...])`: Waits for **all** to finish, returning `{ status: 'fulfilled' | 'rejected', value | reason }`. **Best for multi-tenant fan-out or batch notifications.**
  - `Promise.race([...])`: Settles with the **first** settled (resolved *or* rejected) promise — great for **request timeouts**.
  - `Promise.any([...])`: Resolves with first *fulfilled*; rejects with `AggregateError` only if all fail.
- **Unbounded Concurrency Danger:** Never do `await Promise.all(users.map(u => callExternalApi(u)))` on 10,000 items! It causes OOM, socket exhaustion, and 429 rate limits. Always batch or use a **concurrency pool (`limit = 5–20`)**.
- **Async Error Safety:**
  - Never forget `unhandledRejection` & `uncaughtException` handlers (log cleanly → **graceful shutdown** + orchestrator restart; never blindly keep running in corrupted state!).
  - Inside `try { return doAsync(); }` without `await`, errors **bypass** `catch`! Always `return await doAsync();` inside `try/catch`.

---

## 4. Streams, Buffers & Backpressure (Handling Large Files Without OOM)

- **`Buffer`:** Raw binary memory allocated *outside* V8 heap (still counts toward OS RSS!). Never read a 1 GB CSV/PDF into memory with `fs.readFileSync()`.
- **4 Stream Types:** `Readable`, `Writable`, `Duplex` (TCP socket), `Transform` (gzip, CSV parser).
- **Backpressure:** When the readable stream produces data faster than the writable stream consumes it, buffers bloat until OOM.
- **Always use `stream/promises` `pipeline()`** (automatically propagates errors, closes descriptors, and respects backpressure — unlike `.pipe()`, which leaks streams on error!).

```ts
import { createReadStream, createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';

export async function compressLargeExport(src: string, dest: string) {
  // Constant memory footprint regardless of file size + automatic cleanup
  await pipeline(
    createReadStream(src),
    createGzip(),
    createWriteStream(dest),
  );
}
```

---

## 5. V8 Memory Management, Garbage Collection & Leak Hunting

- **V8 Heap Zones:**
  - **New Space (Young Generation):** Small, short-lived objects collected quickly via **Scavenge (Cheney's semi-space copying)**.
  - **Old Space (Old Generation):** Objects surviving multiple scavenges, collected via **Mark-Sweep-Compact** (incremental/concurrent to minimize Stop-The-World pauses).
- **Top 5 Real Node.js Memory Leaks:**
  1. Unbounded in-memory caches (`new Map()` with no max-size/TTL eviction — *why Matchcare uses bounded LRU!*).
  2. Unremoved `EventEmitter` listeners (`MaxListenersExceededWarning`).
  3. Closures retaining huge buffers/request objects.
  4. Uncleared `setInterval` / dangling timers holding references.
  5. Global arrays accumulating logs/metrics.
- **How to Diagnose in Production:**
  - Monitor `process.memoryUsage()` (`rss`, `heapUsed`, `external`, `arrayBuffers`).
  - Take **2 heap snapshots** 10 minutes apart (`--inspect` + Chrome DevTools or `v8.writeHeapSnapshot()`), compare **Retained Size** & object delta.
  - Measure event loop lag via `perf_hooks.monitorEventLoopDelay()`.

---

## 6. Scaling CPU-Bound Work: `cluster` vs `worker_threads` vs `child_process` vs Separate Worker Service

| Mechanism | Memory Model | Best Use Case | Trade-Off |
| :--- | :--- | :--- | :--- |
| **`cluster` / PM2 cluster mode** | Separate OS processes (IPC) | Scaling HTTP across all CPU cores on 1 VM | Multiplies memory/DB pool count per worker! |
| **`worker_threads`** | Same process, isolated V8 heaps + `SharedArrayBuffer` | CPU-heavy JS tasks (PDF/Excel parsing, crypto, image/report gen) | Avoid blocking event loop without spawning full OS process |
| **`child_process` (`spawn`/`execFile`)** | Separate OS process | Running external binaries (ClamAV, ffmpeg, python scripts) | Always prefer `execFile`/`spawn` with arg arrays over `exec()` (prevents command injection!) |
| **Dedicated Worker Service (`start:worker`)** | Separate container/pod reading SQS/Redis queue | Long-running async jobs (Edviro imports, emails, AI pipelines) | Best horizontal scalability & fault isolation! |

---

## 7. Graceful Shutdown (Mandatory for Zero-Downtime Docker/K8s Deploys)

```ts
function registerGracefulShutdown(closeApp: () => Promise<void>) {
  let shuttingDown = false;
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.on(signal, async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      // 1. Stop accepting new HTTP connections & flip readiness probe to 503
      // 2. Drain in-flight requests, close DB pools & Redis cleanly
      const forceTimer = setTimeout(() => process.exit(1), 15_000).unref();
      try {
        await closeApp();
        clearTimeout(forceTimer);
        process.exit(0);
      } catch (err) {
        console.error('Shutdown error', err);
        process.exit(1);
      }
    });
  }
}
```

---

## 8. CV Project Defense Box
> **Tie Node.js internals directly to your CV:**  
> - **Edviro (`start:worker`):** *"We isolated heavy document parsing (`pdf-parse`, `mammoth`, `ExcelJS`) and bulk seeding into a separate worker runtime so CPU/memory spikes never impacted API event-loop latency."*  
> - **Matchcare:** *"We used `nestjs-cls` (built on Node.js **`AsyncLocalStorage`**) to maintain ambient tenant context (`companyId`) across async call chains without threading request objects through every service method."*

---

## 9. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: How does `AsyncLocalStorage` (used by `nestjs-cls`) work under the hood in Node.js?</summary>

**Answer:** Built on Node's `async_hooks`, `AsyncLocalStorage` creates an execution-context store bound to each async resource tree (Promises, timers, I/O callbacks). Calling `als.run(store, fn)` ensures any async function spawned inside `fn` reads the exact isolated `store` (e.g., `companyId`, `requestId`, trace ID) with zero cross-request bleed—unlike a module-level global variable.
</details>

<details>
<summary>❓ Q2: Is Node.js truly single-threaded?</summary>

**Answer:** Your **JavaScript execution** runs on a single main thread (one V8 event loop). However, Node.js as a platform is **multi-threaded underneath**: libuv maintains an async worker thread pool (default 4 threads for `fs`, `dns.lookup`, `crypto`, `zlib`), V8 uses background threads for GC/JIT compilation, and developers can explicitly spawn `worker_threads` or `child_process`.
</details>

<details>
<summary>❓ Q3: Why can calling `process.nextTick()` recursively freeze an HTTP server?</summary>

**Answer:** Because the `nextTick` microtask queue drains **completely** before Node ever advances to the `Timers`, `Poll` (I/O), or `Check` phases. Recursive `nextTick` starves the event loop so incoming HTTP requests and timers never execute. Use `setImmediate()` when deferring recursive work across event-loop ticks.
</details>

<details>
<summary>❓ Q4: What happens if you run `PM2 -i max` on an 8-core server with a TypeORM pool size of 20 per app?</summary>

**Answer:** You spawn 8 independent Node processes → `8 × 20 = 160` DB connections **per database**! On a multi-tenant DB-per-tenant app like Matchcare, multiplying pools across PM2 instances quickly exhausts MySQL/MSSQL/PostgreSQL `max_connections`. Fix: lower per-worker pool size, cap workers, or put a connection pooler like **PgBouncer** / **ProxySQL** in front.
</details>

<details>
<summary>❓ Q5: Compare `Promise.all` vs `Promise.allSettled` when sending alerts to 500 Telegram users in Cordly.io.</summary>

**Answer:** `Promise.all` aborts on the first failed user (e.g., a user who blocked the bot), losing visibility into the other 499 sends. `Promise.allSettled` (combined with chunked concurrency limits, e.g. 20 at a time) lets all messages attempt delivery and returns exact per-user successes/failures so you only retry transient 429/5xx errors or disable blocked chats.
</details>

<details>
<summary>❓ Q6: Why does `return asyncFn()` inside `try/catch` NOT catch rejections?</summary>

**Answer:** Because `return` passes the unresolved Promise directly out of the `try` block to the caller before it rejects. You must write **`return await asyncFn()`** so the rejection settles inside the `try` block and enters `catch`.
</details>

---

## ✅ Day 1 PM Checklist
- [ ] Can write generics, `Omit`/`Pick`/`Partial`/`Record`, discriminated unions with `never`
- [ ] Can draw V8 + libuv + OS Kernel + Thread Pool diagram from memory
- [ ] Can trace `nextTick` vs `Promise` vs `setTimeout(0)` vs `setImmediate`
- [ ] Know how to stream large files with `pipeline()` + backpressure
- [ ] Can list 5 memory leak causes & how to diagnose with heap snapshots
- [ ] Can explain `SIGTERM` graceful shutdown & `AsyncLocalStorage`

[← 01 Frontend Basics](01-frontend-basics.md) | [Next: 03 NestJS & Backend APIs →](03-nestjs-and-backend-apis.md)

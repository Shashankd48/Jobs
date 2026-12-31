[← 01 Frontend Basics](01-frontend-basics.md) | [🏠 Master README](../README.md) | [Next: 03 NestJS & Backend APIs →](03-nestjs-and-backend-apis.md)

# 02 — TypeScript Mastery & Node.js Internals (Easy → Hard)

> **Day 1 (Afternoon) • ~3.5 hrs • Progressive Ladder:** `🟢 Easy` → `🟡 Medium` → `🔴 Hard`  
> **Priority:** **CRITICAL** — Asked in nearly 100% of Senior Backend & Node.js rounds.  
> **CV Tie-In:** `TypeScript`, `JavaScript (ES6+)`, `Node.js (v20/v22+)`, `Non-Blocking I/O`, `Worker Processes`, `AsyncLocalStorage` (`nestjs-cls`), `Linux cron` — *Matchcare, Cordly.io, MockHero, Edviro*

---

## Table of Contents
1. [TypeScript (Basics → Generics & Narrowing → Type-Level Mastery)](#1-typescript-basics--generics--narrowing--type-level-mastery)
2. [Node.js Foundations (Runtime, Modules, Env & Core APIs)](#2-nodejs-foundations-runtime-modules-env--core-apis)
3. [Event Loop, libuv Thread Pool & Non-Blocking I/O](#3-event-loop-libuv-thread-pool--non-blocking-io)
4. [Async Control Flow, Concurrency & Edge Cases](#4-async-control-flow-concurrency--edge-cases)
5. [Buffers, Streams & Backpressure](#5-buffers-streams--backpressure)
6. [Memory Management, GC & Production Leak Hunting](#6-memory-management-gc--production-leak-hunting)
7. [Scaling CPU Work, Graceful Shutdown & `AsyncLocalStorage`](#7-scaling-cpu-work-graceful-shutdown--asynclocalstorage)
8. [Recommended Docs & Real-World Case Studies](#8-recommended-docs--real-world-case-studies)
9. [Top Frequently Asked Interview Questions & Puzzles (Easy → Hard)](#9-top-frequently-asked-interview-questions--puzzles-easy--hard)

---

## 1. TypeScript (Basics → Generics & Narrowing → Type-Level Mastery)

### 🟢 Easy — Why TypeScript & Everyday Types
- **What is TypeScript?** A statically typed superset of JavaScript that compiles (transpiles) down to plain JS (`tsc`, `esbuild`, `swc`). **All types are erased at runtime!**
- **Core Primitives & Annotations:** `string`, `number`, `boolean`, `bigint`, `symbol`, `null`, `undefined`, arrays (`string[]` or `Array<string>`), tuples (`[number, string]`), literal types (`'GET' | 'POST'`).
- **Union vs Intersection:**
  - `A | B` (**Union**): value can be `A` *or* `B` (e.g., `string | null`).
  - `A & B` (**Intersection**): value must have **all properties of both** `A` and `B`.
- **`interface` vs `type`:**
  - `interface`: object shapes, OOP `implements`, `extends`, **declaration merging** (used to augment Express `Request` with `req.user`!).
  - `type`: unions, intersections, tuples, mapped/conditional types, primitives.
- **`enum` vs String Literal Union (`'PENDING' | 'PAID'`):** Prefer **`as const` objects or string literal unions** — zero extra JS runtime code, better tree-shaking, cleaner JSON serialization!

### 🟡 Medium — Narrowing, Generics, Utility Types & `strict` Mode
- **`unknown` vs `any` vs `never`:**
  - `any`: disables type checking completely (**avoid!**).
  - `unknown`: safe top type — forces you to **narrow** before accessing properties (`typeof`, `instanceof`, `'key' in obj`, Zod `safeParse()`).
  - `never`: impossible/bottom type — powers exhaustive switch checking!
- **Essential Utility Types:**
  ```ts
  interface User {
    id: string;
    email: string;
    passwordHash: string;
    role: 'ADMIN' | 'USER';
  }
  type PublicUser = Omit<User, 'passwordHash'>;
  type UpdateUserDto = Partial<Pick<User, 'email' | 'role'>>;
  type FrozenUser = Readonly<User>;
  type RolePermissions = Record<User['role'], string[]>;
  type UnwrappedPromise = Awaited<Promise<{ ok: boolean }>>; // { ok: boolean }
  ```
- **Generics with Constraints:**
  ```ts
  function getProp<T, K extends keyof T>(obj: T, key: K): T[K] {
    return obj[key];
  }
  ```
- **Critical `tsconfig.json` Flags:** Always enable `"strict": true` (`strictNullChecks`, `noImplicitAny`), plus `"noUncheckedIndexedAccess": true` (makes `arr[0]` typed as `T | undefined`, preventing classic runtime `Cannot read properties of undefined` crashes!).

### 🔴 Hard — Discriminated Unions, Type Guards, Conditional Types & Runtime Edge Cases
```ts
// 1. Discriminated Union + Exhaustive Check (Result / Either Pattern used in Matchcare!)
export type Result<T, E> =
  | { ok: true; value: T }
  | { ok: false; error: E };

type OrderState = 'NEW' | 'PARTIAL' | 'FILLED' | 'CANCELLED';

export function labelOrder(state: OrderState): string {
  switch (state) {
    case 'NEW': return 'Open';
    case 'PARTIAL': return 'Partially filled';
    case 'FILLED': return 'Completed';
    case 'CANCELLED': return 'Cancelled';
    default: {
      const _exhaustive: never = state; // Compile error if a new union value is added!
      return _exhaustive;
    }
  }
}

// 2. Custom Type Predicate (User-Defined Type Guard)
interface ApiError { code: string; message: string }
export function isApiError(err: unknown): err is ApiError {
  return typeof err === 'object' && err !== null && 'code' in err && 'message' in err;
}

// 3. Mapped Type + Template Literal Type
type Getter<T> = {
  [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K];
};
```
- **Structural Typing Trap (Excess Property Check):** `const f = (u: { name: string }) => {};` rejects `{ name: 'A', role: 'ADMIN' }` inline, **but accepts** `const x = { name: 'A', role: 'ADMIN' }; f(x);`! **Edge case:** Never spread untrusted DTO objects directly into ORM `.create()` — strip fields explicitly or validate with Zod/`whitelist: true`.
- **Runtime Erasure Trap:** `const dto = req.body as CreateOrderDto;` provides **ZERO runtime safety!** Malicious `{ amount: -999999 }` or `{ amount: "abc" }` passes silently at runtime.

---

## 2. Node.js Foundations (Runtime, Modules, Env & Core APIs)

### 🟢 Easy — What Node.js Is & Why It Excels at Backend APIs
- **Node.js** = **V8 JavaScript Engine** (compiles JS → machine code) + **libuv** (C library providing async I/O & event loop) + C++ bindings (`fs`, `http`, `crypto`, `net`).
- **Best for:** I/O-bound workloads (REST APIs, microservices, chat/WebSockets, API gateways, streaming proxies).
- **Weak for:** Heavy synchronous CPU-bound workloads on the main thread (video encoding, ML training, massive image transforms) unless offloaded!
- **Built-in Globals:** `process` (`env`, `pid`, `cwd()`, `memoryUsage()`, `exit()`), `Buffer`, `URL`, `fetch` (native in Node 18+/22+), `AbortController`, `structuredClone`.

### 🟡 Medium — CommonJS (`require`) vs ES Modules (`import`)
| Feature | CommonJS (CJS) | ES Modules (ESM) |
| :--- | :--- | :--- |
| Syntax | `const x = require('./x')` / `module.exports` | `import x from './x.js'` / `export` |
| Loading | **Synchronous**, dynamic (can call inside `if`) | **Asynchronous**, static (tree-shakeable!) |
| Top-level `await` | No | **Yes** |
| `__dirname` / `__filename` | Built-in | Use `import.meta.dirname` (Node 20.11+) or `fileURLToPath(import.meta.url)` |
| NestJS Default | Historically CJS (NestJS 12 supports ESM cleanly, like `Edviro`!) | `"type": "module"` |

> [!WARNING]
> **Real Edge Case:** In Node.js ESM (`"type": "module"`), importing a local file **requires the `.js` extension** (`import { foo } from './foo.js'`) even when source is `.ts`, depending on `moduleResolution`. Also importing CJS default exports into ESM can wrap them inside `{ default: fn }`.

---

## 3. Event Loop, libuv Thread Pool & Non-Blocking I/O

### 🟢 Easy — Sync vs Async & Why Blocking Kills Throughput
Suppose 100 users hit your Node server at once:
- If Handler A calls **`fs.readFileSync('50MB.pdf')`** or a **`for (let i = 0; i < 1e10; i++)` loop** (takes 2 seconds), **all 99 other users freeze completely** for 2 seconds because JS runs on **one single main thread**!
- With async non-blocking I/O, Node initiates the disk/DB/HTTP operation, immediately serves users 2–100, and invokes User 1's callback once the OS signals completion.

### 🟡 Medium — Architecture Diagram & OS Kernel vs libuv Thread Pool

```mermaid
flowchart TB
    JS["Your JS/TS Code\n(Single Main Thread)"] --> V8["V8 Engine\n(Call Stack + Heap)"]
    JS --> Bind["Node C++ Bindings"]
    Bind --> Libuv["libuv"]
    Libuv --> OS["OS Async Kernel I/O\n(epoll / kqueue / IOCP)\nHTTP, TCP, Sockets, DB, Redis"]
    Libuv --> Pool["libuv Thread Pool\n(Default: 4 threads)\nfs, dns.lookup, crypto, zlib"]
```

**Know Exactly What Uses the 4-Thread libuv Pool:**
- **Does NOT use thread pool (OS Kernel async!):** Network sockets (`http`, `https`, TCP, WebSocket, Postgres/Mongo/Redis TCP connections), `dns.resolve4()` (c-ares).
- **USES thread pool (`UV_THREADPOOL_SIZE`, default = 4, max = 1024):**
  - File system calls (`fs.readFile`, `fs.writeFile`, `fs.stat`)
  - **`dns.lookup()`** *(called implicitly by `http.get` / `fetch` on hostnames!)*
  - Heavy `crypto` (`pbkdf2`, `scrypt`, `randomBytes`, `bcrypt` async)
  - `zlib` compression (`gzip`, `brotli`)

> [!WARNING]
> **Production Edge Case (Thread-Pool Starvation!):** 20 simultaneous `bcrypt.hash()` logins saturate all 4 libuv threads — suddenly *unrelated* `fs.readFile` and `dns.lookup()` calls stall across the entire server! Fix: bump `UV_THREADPOOL_SIZE` (cautiously to CPU cores), offload heavy crypto/PDF work to `worker_threads` or a separate worker service (`Edviro`'s `start:worker`), or tune cost factor carefully.

### 🔴 Hard — The 6 Event Loop Phases & Microtask Starvation

```mermaid
flowchart LR
    T["1. Timers\n(setTimeout, setInterval)"] --> P["2. Pending Callbacks\n(deferred TCP/I/O errors)"]
    P --> Idle["3. Idle / Prepare\n(internal)"]
    Idle --> Poll["4. Poll\n(I/O callbacks; blocks/waits)"]
    Poll --> Check["5. Check\n(setImmediate)"]
    Check --> Close["6. Close Callbacks\n(socket.on 'close')"]
    Close --> T
```

**Exact Priority Between Every Phase / Callback:**
1. **`process.nextTick()` queue** *(highest priority! — drains **completely** before Promises!)*
2. **Promise Microtask queue** (`Promise.then`, `await`, `queueMicrotask`)
3. Next Event Loop macrotask phase!

**Classic Edge Cases:**
- **Top-level `setTimeout(fn, 0)` vs `setImmediate(fn)`:** Order is **nondeterministic**! (Because `setTimeout(0)` is clamped to `1ms` internally; if event loop starts in <1ms it enters `Poll` → `Check` first; if ≥1ms it runs `Timers` first!)
- **Inside an I/O callback (`fs.readFile`):** **`setImmediate()` ALWAYS runs BEFORE `setTimeout(0)`** because execution is already in the `Poll` phase, whose very next phase is `Check`!
- **ReDoS (Regular Expression DoS):** Catastrophic backtracking regex like `^(a+)+$` on `"aaaaaaaaaaaaaaaaaaaaaaaa!"` blocks the **entire V8 main thread** for seconds/minutes! Always keep regexes linear-time or validate with safe libraries.

---

## 4. Async Control Flow, Concurrency & Edge Cases

### 🟢 Easy — Callbacks → Promises → `async/await`
- Error-first callbacks (`(err, data) => {}`) caused "callback hell" and swallowed errors.
- `async` functions **always** return a `Promise`. `await` pauses *only* that async function (releasing the event loop to handle other requests!).
- **Sequential vs Parallel Trap:**
  ```ts
  // ❌ Sequential: takes 300ms + 300ms = 600ms
  const user = await getUser(id);
  const prefs = await getPrefs(id);

  // ✅ Parallel: takes ~300ms total!
  const [user, prefs] = await Promise.all([getUser(id), getPrefs(id)]);
  ```

### 🟡 Medium — Error Handling Pitfalls & Combinators
- **`forEach` Async Trap:** `items.forEach(async (item) => await save(item))` does **NOT** wait! Fires all promises unawaited and returns `undefined`. Use `for (const item of items) await save(item);` (sequential) or chunked `Promise.allSettled` (bounded parallel).
- **`return` vs `return await` in `try/catch`:**
  ```ts
  // ❌ BROKEN: Rejection escapes try/catch!
  async function bad() {
    try { return failingAsync(); }
    catch { return 'fallback'; } // NEVER runs!
  }
  // ✅ FIXED:
  async function good() {
    try { return await failingAsync(); }
    catch { return 'fallback'; }
  }
  ```
- **Missing Timeouts:** Outbound `fetch()` without `signal: AbortSignal.timeout(5000)` can hang sockets indefinitely during upstream brownouts (`Cordly.io` exchange calls!).

### 🔴 Hard — Bounded Concurrency Pool (Never `Promise.all` 10,000 Items!)
Running `Promise.all(users.map(sendTelegramAlert))` on 10,000 users triggers **429 bans, socket exhaustion, and OOM**. Use a worker pool limiting in-flight tasks (`limit = 10–20`):

```ts
export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  limit: number,
): Promise<PromiseSettledResult<T>[]> {
  const results = new Array<PromiseSettledResult<T>>(tasks.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < tasks.length) {
      const idx = nextIdx++;
      try {
        results[idx] = { status: 'fulfilled', value: await tasks[idx]() };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  return results;
}
```
- **Uncaught Exceptions & Unhandled Rejections:** Always register `process.on('unhandledRejection')` and `process.on('uncaughtException')` — log structured fatal error, trigger **graceful drain** with timeout, and exit non-zero (`process.exit(1)`) so Docker/K8s/PM2 restarts a clean process!

---

## 5. Buffers, Streams & Backpressure

### 🟢 Easy — What Are Buffers & Streams?
- **`Buffer`:** Fixed-length chunk of raw binary bytes allocated **outside V8's JS heap** (still counted in OS `rss` memory!).
- **Why Streams?** Reading a 2 GB file with `fs.readFileSync()` crashes Node with `ERR_FS_FILE_TOO_LARGE` / OOM. A Stream reads chunk-by-chunk (default `64 KB` for `fs`), keeping RAM flat (~10 MB) even for 100 GB files!
- **4 Stream Types:** `Readable` (`fs.createReadStream`, HTTP `req`), `Writable` (`fs.createWriteStream`, HTTP `res`), `Duplex` (TCP socket), `Transform` (`zlib.createGzip`, CSV parser).

### 🟡 Medium — Always Use `pipeline()` Instead of `.pipe()`!
- **`.pipe()` Bug:** If a middle stream (`gzip`) or source emits `'error'`, `.pipe()` does **NOT** automatically destroy/close the other streams → **leaked file descriptors & silent memory leaks!**
- **`stream/promises` `pipeline()`:** Propagates errors cleanly, destroys all streams, and handles backpressure automatically!

```ts
import { createReadStream, createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';

export async function gzipFile(src: string, dst: string) {
  await pipeline(createReadStream(src), createGzip(), createWriteStream(dst));
}
```

### 🔴 Hard — How Backpressure Works Internally (`highWaterMark` + `'drain'`)
1. Consumer is slower than Producer (e.g., fast SSD reading → slow 3G client HTTP socket).
2. Internal writable buffer fills past `highWaterMark` (default **16 KB** object-agnostic / **16 objects** in objectMode).
3. `writable.write(chunk)` returns **`false`**! (Signal: *"STOP sending more right now!"*)
4. Producer **pauses** reading until writable finishes flushing and emits **`'drain'`**.
5. Ignoring `false` buffers unbounded chunks in RAM until **OOM Killer (`exit code 137`)** kills the container!

---

## 6. Memory Management, GC & Production Leak Hunting

### 🟢 Easy — `rss` vs `heapTotal` vs `heapUsed` vs `external`
Call `process.memoryUsage()`:
- **`rss` (Resident Set Size):** Total RAM allocated to the OS process (heap + stack + native Buffers + code).
- **`heapTotal` / `heapUsed`:** V8 JS object memory (allocated vs currently in use).
- **`external` / `arrayBuffers`:** C++ memory bound to JS objects (`Buffer`s!).

### 🟡 Medium — V8 Generational Garbage Collection
- **New Space (Young Gen, small):** Short-lived request objects collected fast in milliseconds via **Scavenge** (copying live objects between two semi-spaces).
- **Old Space (Old Gen, large):** Objects surviving multiple scavenges promoted here; collected via **Mark-Sweep-Compact** (longer CPU cycles — why excessive allocations cause latency spikes!).
- **Default V8 Heap Cap:** Historically ~2–4 GB on 64-bit containers — tune with `--max-old-space-size=<MB>` to **~75–80% of container RAM limit** (leave headroom for OS/Buffers/libuv!).

### 🔴 Hard — Top 6 Node.js Memory Leaks & Exact Diagnosis Steps
1. Unbounded `Map` / object caches without max size + TTL eviction (*why `Matchcare` uses bounded LRU!*).
2. Unremoved `EventEmitter` listeners (`MaxListenersExceededWarning` — common with Socket.IO!).
3. Closures retaining large request bodies / Buffers.
4. Forgotten `setInterval` timers referencing big state.
5. Global arrays collecting logs/metrics/audit entries.
6. Unclosed HTTP/DB streams (`.pipe()` instead of `pipeline()`).

**How to Hunt a Leak in Production:**
1. Chart `rss` & `heapUsed` in Prometheus/Grafana — steady sawtooth returning to baseline = **healthy**; climbing staircase floor = **leak**!
2. Capture **2 heap snapshots** 10 mins apart (`node --inspect` + Chrome DevTools OR `v8.writeHeapSnapshot()`).
3. Use **Comparison View** → sort by **`Size Delta` / `Retained Size`** → inspect **Retainers tree** to find the exact closure/Map holding objects alive!
4. Monitor event-loop blocking with `perf_hooks.monitorEventLoopDelay({ resolution: 20 })`.

---

## 7. Scaling CPU Work, Graceful Shutdown & `AsyncLocalStorage`

### 🟢 Easy — Running on All CPU Cores
One Node.js process uses **1 CPU core**. On an 8-core VM, run **multiple instances** via PM2 (`cluster` mode) or **multiple Docker containers** behind NGINX / ALB.

### 🟡 Medium — `cluster` vs `worker_threads` vs `child_process` vs Separate Worker Service

| Option | Memory Model | Best For | Key Edge Case |
| :--- | :--- | :--- | :--- |
| **`cluster` / PM2** | Separate OS processes (IPC) | HTTP scaling on 1 VM | Multiplies **DB pool connections** × worker count! |
| **`worker_threads`** | Isolated V8 heaps in 1 process + `SharedArrayBuffer` | CPU-bound JS (`crypto`, PDF/Excel parsing, compression) | Spawn a **pool** (reusing threads), never create 1 thread per request! |
| **`child_process` (`spawn`/`execFile`)** | Separate OS process | External binaries (`clamscan`, `ffmpeg`) | **Never use `exec()`** with user input (Command Injection!) |
| **Dedicated Worker Container (`Edviro start:worker`)** | Separate container pulling SQS/Redis | Long async jobs (imports, emails, AI pipelines) | Best isolation, retries & independent autoscaling! |

### 🔴 Hard — Graceful Shutdown & `AsyncLocalStorage` (`nestjs-cls`)
- **Why `AsyncLocalStorage` (`Matchcare`):** Built on Node's `async_hooks`, it propagates request-scoped context (`companyId`, `requestId`, `traceId`) across every Promise, timer, and DB callback automatically — **zero cross-request bleed** and **zero passing `req` through 10 method signatures**!
- **Graceful Shutdown (`SIGTERM` / `SIGINT`):**
  ```ts
  let closing = false;
  for (const sig of ['SIGTERM', 'SIGINT'] as const) {
    process.on(sig, async () => {
      if (closing) return;
      closing = true;
      const force = setTimeout(() => process.exit(1), 15_000).unref();
      try {
        await app.close(); // 1. Stop new conns + /ready=503  2. Drain active reqs  3. Close DB/Redis
        clearTimeout(force);
        process.exit(0);
      } catch (err) {
        console.error('Graceful shutdown failed', err);
        process.exit(1);
      }
    });
  }
  ```

---

## 8. Recommended Docs & Real-World Case Studies
- **Official Node.js Guide — Event Loop, Timers & `process.nextTick()`:** https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick — *Definitive reference on the 6 phases & why `setImmediate` beats `setTimeout(0)` inside I/O callbacks.*
- **Official Node.js Guide — Don't Block the Event Loop (or the Worker Pool):** https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop — *Must-read covering ReDoS, heavy `JSON.parse`, and libuv thread-pool starvation.*
- **Official Node.js Guide — Backpressuring in Streams:** https://nodejs.org/en/learn/modules/backpressuring-in-streams — *Explains `highWaterMark`, `.write() === false`, `'drain'`, and memory stability.*

---

## 9. Top Frequently Asked Interview Questions & Puzzles (Easy → Hard)

### 🟢 Easy — Warm-Up Q&A

<details>
<summary>🟢 Q1: What is the difference between `interface` and `type` in TypeScript? When do you use each?</summary>

**Answer:** Both describe object shapes, but **`interface`** supports declaration merging (great for augmenting `Express.Request`) and `extends` inheritance cleanly. **`type`** handles unions (`'A' | 'B'`), intersections (`A & B`), tuples, mapped types, and conditional types. Team rule: `interface` for public object contracts/classes, `type` for unions/utility compositions.
</details>

<details>
<summary>🟢 Q2: What is the difference between `any`, `unknown`, and `never`?</summary>

**Answer:** `any` disables type safety entirely (avoid). `unknown` is the **safe top type**—you must narrow (`typeof`, `instanceof`, Zod) before calling methods on it. `never` represents an **impossible value** (functions that always throw / infinite loops / exhaustive `switch` checks).
</details>

<details>
<summary>🟢 Q3: Does TypeScript prevent bad API payloads in production?</summary>

**Answer:** **No!** TypeScript types are erased at compile time. Always validate untrusted runtime input (HTTP bodies, query params, env vars, webhook payloads, LLM JSON) with **Zod** or **class-validator**.
</details>

<details>
<summary>🟢 Q4: Is Node.js single-threaded or multi-threaded?</summary>

**Answer:** **Your JS/TS code executes on one single main thread** (the V8 event loop). Underneath, Node.js is **multi-threaded**: libuv uses a 4-thread async pool (`fs`, `dns.lookup`, `crypto`, `zlib`), V8 uses background GC/JIT threads, and you can explicitly spawn `worker_threads` or `child_process`.
</details>

<details>
<summary>🟢 Q5: CommonJS (`require`) vs ES Modules (`import`) — give 3 differences.</summary>

**Answer:** (1) CJS loads synchronously and dynamically (`if (...) require()`); ESM loads asynchronously and statically (tree-shakeable). (2) Top-level `await` works only in ESM. (3) `__dirname` is native in CJS; ESM uses `import.meta.dirname` (or `fileURLToPath`).
</details>

---

### 🟡 Medium — Core Engineering Q&A

<details>
<summary>🟡 Q6: What is the difference between `Promise.all`, `Promise.allSettled`, `Promise.race`, and `Promise.any`?</summary>

**Answer:** `all` rejects immediately on the first error (use when all are required). `allSettled` waits for **all** and reports per-item `fulfilled`/`rejected` (best for batch notifications in `Cordly.io`!). `race` settles with the very first fulfilled *or* rejected promise (great for timeouts). `any` resolves with the first *fulfilled* promise (rejects only if ALL reject).
</details>

<details>
<summary>🟡 Q7: Why does `return doAsync()` inside `try/catch` silently miss errors?</summary>

**Answer:** Because without `await`, the `try` block simply returns the pending Promise object before it rejects, so control exits `try/catch` immediately. Use **`return await doAsync()`** inside `try/catch`.
</details>

<details>
<summary>🟡 Q8: Why should you prefer `stream/promises` `pipeline()` over `.pipe()`?</summary>

**Answer:** `.pipe()` does **not** forward errors or destroy attached streams when one stage fails — leaking file descriptors and memory. `pipeline()` automatically propagates errors, tears down all streams, supports `async/await`, and enforces backpressure cleanly.
</details>

<details>
<summary>🟡 Q9: What causes `ERR_STREAM_WRITE_AFTER_END` or `forEach(async ...)` bugs in Node.js?</summary>

**Answer:** `Array.prototype.forEach` ignores returned Promises and fires every callback concurrently without awaiting — returning early before DB writes finish (and risking unhandled rejections). Use `for...of` for sequential work or bounded `runWithConcurrency` for parallel work.
</details>

<details>
<summary>🟡 Q10: Why is `PM2 -i max` dangerous on a multi-tenant DB-per-tenant app?</summary>

**Answer:** Each cluster worker creates its **own independent DB connection pools**! On an 8-core server with pool size `10` across 50 tenants, `8 × 10 × 50 = 4,000` connections — instantly hitting `max_connections`! Cap worker count, shrink per-tenant pool size, or deploy a pooler (**PgBouncer / ProxySQL**).
</details>

<details>
<summary>🟡 Q11: Explain `worker_threads` vs `child_process` (`spawn`/`execFile` vs `exec`).</summary>

**Answer:** `worker_threads` share the same OS process with isolated V8 heaps (fast for CPU-bound JS like image/PDF/crypto). `child_process` runs separate OS binaries (`clamscan`, `ffmpeg`). Always prefer `execFile`/`spawn` with argument arrays over `exec()` (which invokes a shell → **Command Injection risk**!).
</details>

---

### 🔴 Hard — Output Puzzles & Senior Internals

<details>
<summary>🔴 Puzzle 1: Trace Exact Node.js Event Loop Output</summary>

```ts
console.log('1');
setTimeout(() => console.log('2'), 0);
setImmediate(() => console.log('3'));
Promise.resolve().then(() => {
  console.log('4');
  process.nextTick(() => console.log('5'));
});
process.nextTick(() => console.log('6'));
console.log('7');
```
**Answer:** **`1 → 7 → 6 → 4 → 5`** always first! Why? Sync (`1, 7`) → drain `nextTick` (`6`) → drain Promise microtasks (`4`, which queues `5` on `nextTick`) → `nextTick` drains (`5`) before moving to Timers/Check! Then `2` and `3` (nondeterministic at top-level — **inside `fs.readFile` callback, `3` (`setImmediate`) ALWAYS beats `2` (`setTimeout(0)`)!**).
</details>

<details>
<summary>🔴 Puzzle 2: `dns.lookup` vs `bcrypt` Starvation Edge Case</summary>

**Scenario:** Your API starts returning slow `fetch('https://api.binance.com')` calls *only* during login bursts using `bcrypt.hash()`. Why?  
**Answer:** Both `bcrypt` async hashing and `dns.lookup()` (used internally by Node HTTP stack) share the **default 4-thread libuv pool**! Login bursts monopolize all 4 threads, starving unrelated DNS lookups and `fs` reads. Fix: offload heavy hashing to `worker_threads` / queue, increase `UV_THREADPOOL_SIZE` cautiously (matching cores), cache DNS (`lookup` cache / HTTP keepalive agents), or use `dns.resolve4()` (uses c-ares network async, bypassing the pool!).
</details>

<details>
<summary>🔴 Q12: How does `process.nextTick()` recursion starve an entire server, and how do you fix it?</summary>

**Answer:** `nextTick` drains completely **before the event loop can advance** to `Timers` or `Poll` (I/O). A function recursively scheduling `process.nextTick()` traps Node forever — zero incoming HTTP requests ever get serviced! Replace with `setImmediate()` so pending I/O gets serviced between iterations.
</details>

<details>
<summary>🔴 Q13: Walk through how you diagnose a slow memory leak (climbing `rss`) in production Node.js.</summary>

**Answer:** (1) Confirm via Prometheus/Grafana (`rss` and `heapUsed` floor steadily rising, not normal GC sawtooth). (2) Check `external` vs `heapUsed` (if `external` climbs → leaked `Buffer`s/native addons; if `heapUsed` climbs → JS objects/closures/Maps). (3) Capture 2 heap snapshots 10 minutes apart (`--inspect` or `v8.writeHeapSnapshot()`). (4) Open Chrome DevTools **Comparison View**, sort by `Size Delta` / `Retained Size`, trace **Retainers** to the exact cache/listener/closure!
</details>

<details>
<summary>🔴 Q14: What is Backpressure in Node.js streams, and what happens if you ignore `writable.write() === false`?</summary>

**Answer:** Backpressure signals a fast producer to slow down when a slower consumer's internal buffer exceeds `highWaterMark`. `writable.write(chunk)` returns `false` when full — the producer must pause until `'drain'` fires. Ignoring `false` queues unbounded chunks in RAM until Node hits heap/container limits and gets killed by Linux OOM Killer (`SIGKILL`, exit `137`).
</details>

<details>
<summary>🔴 Q15: How does `AsyncLocalStorage` (`nestjs-cls`) keep `companyId` isolated across 1,000 concurrent async requests?</summary>

**Answer:** Built on Node's `async_hooks`, `AsyncLocalStorage` tracks async execution resources (Promises, timers, I/O handles) created inside `als.run(store, fn)` as a parent-child tree. Whenever a callback resumes, Node restores the exact `store` bound to that request's async lineage — preventing any cross-tenant pollution unlike global variables!
</details>

<details>
<summary>🔴 Q16: What is ReDoS and how can one regex take down a Node.js API?</summary>

**Answer:** Regular Expression Denial of Service occurs when catastrophic backtracking regexes (e.g., `^(a+)+$`) run on crafted inputs (`"a".repeat(30) + "!"`), executing exponential steps synchronously on the single V8 main thread — freezing the entire API! Mitigate with linear-time regexes, strict input length limits, or `re2` (Google's linear-time regex engine).
</details>

<details>
<summary>🔴 Q17: Explain Graceful Shutdown on `SIGTERM` in Docker/Kubernetes — why do requests still fail with `502` if you skip draining?</summary>

**Answer:** When a container stops, K8s/Docker sends `SIGTERM` and simultaneously removes the pod from Service/ALB endpoints (async propagation takes 1–3s). If Node exits immediately (or never handles `SIGTERM`), in-flight requests AND requests arriving during the 1–3s window get dropped (`502`). Proper sequence: flip `/health/ready` → `503`, wait briefly / stop accepting new connections (`server.close()`), finish in-flight requests, close DB/Redis pools cleanly, then `process.exit(0)` (with a hard fallback timeout before `SIGKILL` arrives at 30s).
</details>

---

## ✅ Day 1 PM Mastery Checklist (Easy → Hard)
- [ ] `🟢 Easy:` `interface` vs `type`, `any`/`unknown`/`never`, runtime type erasure, CJS vs ESM, sync vs async
- [ ] `🟡 Medium:` Utility types, `strict` + `noUncheckedIndexedAccess`, Promise combinators, `return await` trap, `forEach` async trap, `pipeline()` vs `.pipe()`, `worker_threads` vs `execFile`
- [ ] `🔴 Hard:` Discriminated unions + `never`, Event Loop 6 phases + `nextTick` starvation, libuv thread-pool starvation (`bcrypt` + `dns.lookup`), backpressure (`highWaterMark` + `'drain'`), `runWithConcurrency` pool, heap-snapshot leak hunting, `AsyncLocalStorage`, ReDoS, graceful `SIGTERM` shutdown

[← 01 Frontend Basics](01-frontend-basics.md) | [Next: 03 NestJS & Backend APIs →](03-nestjs-and-backend-apis.md)

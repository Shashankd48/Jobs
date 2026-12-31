export interface SimpleLesson {
  title: string;
  question: string;
  explain: string;
  exampleLabel: string;
  example: string;
  code?: { lang: string; snippet: string };
  remember: string;
}

export const LESSONS_PART_1: Record<string, SimpleLesson[]> = {
  '01-frontend-basics': [
    {
      title: 'How a Web Page Loads',
      question: 'What actually happens between typing a URL and seeing buttons?',
      explain:
        'The browser reads HTML to build the structure (like walls of a house), reads CSS to know colors and positions, combines them into a render tree, and finally paints pixels onto your screen. JavaScript runs after (or with `defer`) to make buttons react.',
      exampleLabel: 'Simple Tip',
      example:
        'Always load scripts with `defer` so HTML paints immediately instead of staring at a blank white screen while JS downloads.',
      remember: 'Avoid changing width/height inside loops — it forces expensive layout recalculations ("reflow").',
    },
    {
      title: 'JavaScript Variables & Equality',
      question: 'What trips people up with `let`, `const`, `===`, and `??`?',
      explain:
        '`const` only locks the *variable arrow* — you can still update properties inside a `const` object! Always use `===` so JS doesn’t silently convert `"5"` into `5`. And use `??` (nullish coalescing) instead of `||` whenever `0` or `""` are valid values.',
      exampleLabel: 'See the difference',
      example: 'If `price = 0`, `price || 100` wrongly becomes `100`! `price ?? 100` keeps `0`.',
      code: {
        lang: 'javascript',
        snippet: `const count = 0;\ncount || 10; // 10  (bug!)\ncount ?? 10; // 0   (safe!)`,
      },
      remember: '`||` checks falsy (`0`, `""`, `false`); `??` checks only `null` or `undefined`.',
    },
    {
      title: 'How React Updates the Screen',
      question: 'Why does React care about state updates and keys?',
      explain:
        'Props are read-only inputs handed down from a parent. State is a component’s own memory — changing it tells React to re-run that component and update only what changed in the real DOM. Stable `key` IDs let React track which list item moved instead of rebuilding everything.',
      exampleLabel: 'Real Rule',
      example:
        'Never mutate arrays (`items.push(x)`). React compares object references — make a fresh copy (`[...items, x]`) so React notices the change!',
      remember: 'Never use array index as `key` on lists that can be sorted, filtered, or deleted.',
    },
    {
      title: 'Next.js Rendering Made Easy',
      question: 'SSR, SSG, CSR, and Server Components — which one do I pick?',
      explain:
        'Use **SSG** when the page is the same for everyone (blogs, marketing). Use **SSR** when data changes per request or per user (dashboards, search). Use **CSR** for highly interactive widgets behind login. Use **Server Components (RSC)** so DB queries and secrets stay on the server and browser JS stays tiny.',
      exampleLabel: 'Easy Mental Model',
      example:
        'Server Components = chef cooks in the kitchen. `"use client"` = salt & pepper shaker on the table for clicks and hooks.',
      remember: 'Keep `"use client"` on small leaf buttons/forms, not at the very top of your layout!',
    },
    {
      title: 'Speed & Browser Security Basics',
      question: 'Which 3 Core Web Vitals and security rules matter most?',
      explain:
        'Users judge speed by **LCP** (main content shows fast), **INP** (clicks react fast), and **CLS** (layout doesn’t jump around). For auth, store sensitive tokens in `HttpOnly; Secure; SameSite` cookies — not `localStorage` where any XSS script can steal them.',
      exampleLabel: 'Quick Win',
      example: 'Reserve explicit width/height on images so text never jumps down when photos load (fixes CLS!).',
      remember: 'CORS only protects browsers — your backend must ALWAYS verify auth tokens itself.',
    },
  ],

  '02-typescript-and-nodejs': [
    {
      title: 'TypeScript in 30 Seconds',
      question: 'Does TypeScript exist while Node.js runs in production?',
      explain:
        'No! TypeScript is a safety net *before* runtime. The compiler checks shapes, generics, and null safety, then strips all types away into plain JavaScript. That’s why external JSON (API requests, DB rows, LLM outputs) still needs runtime checks like Zod!',
      exampleLabel: 'Why bugs still slip in',
      example: 'Typing `const body = req.body as User` does NOT validate anything at runtime — it just silences the compiler.',
      remember: 'Use `unknown` (not `any`) for untrusted input, then narrow with Zod or type guards.',
    },
    {
      title: 'The Event Loop (Waiter Analogy)',
      question: 'How does single-threaded Node.js serve thousands of users at once?',
      explain:
        'Node has one fast JS thread (the waiter). Slow tasks like DB queries or HTTP calls get handed off to the OS kernel (`epoll`/`kqueue`), and Node immediately handles the next user. When the DB replies, the callback runs. Only *heavy CPU math* freezes everyone!',
      exampleLabel: 'Priority Order to Know',
      example: '1. Sync code → 2. `process.nextTick` → 3. `Promise.then` → 4. `setTimeout(0)` → 5. `setImmediate` (inside I/O, `setImmediate` beats `setTimeout(0)`).',
      remember: 'A single `while` loop or giant `JSON.parse()` blocks ALL users on that Node process — even `/health`!',
    },
    {
      title: 'libuv Thread Pool Hidden Trap',
      question: 'Wait — does Node use background threads for anything?',
      explain:
        'Yes! While network TCP calls stay purely async in the OS, 4 specific APIs share a tiny **4-thread `libuv` pool**: `fs.*`, `dns.lookup()`, `zlib`, and `crypto.pbkdf2/scrypt`. If 4 slow disk/crypto calls hog all 4 threads, even DNS lookups suddenly stall!',
      exampleLabel: 'Easy Fix',
      example: 'Bump `UV_THREADPOOL_SIZE=16` before startup, or offload heavy CPU/PDF work to Worker Threads / SQS.',
      remember: 'Use Worker Threads for CPU work inside one service; use SQS workers for big retryable jobs.',
    },
    {
      title: 'Streams & Backpressure',
      question: 'Why does exporting a 2GB CSV crash a Node.js container?',
      explain:
        'If you load all 2GB into an array with `await db.query(...)` and call `res.send()`, Node runs out of RAM and dies (`OOMKilled`). Streams send one small chunk at a time. `stream.pipeline()` automatically slows the DB cursor down if the user’s Wi-Fi is slow — that’s **backpressure**!',
      exampleLabel: 'Clean Pattern',
      example: 'Always use `await pipeline(source, transform, res)` — never `.pipe()`, which leaks DB cursors when users close their tab!',
      code: {
        lang: 'javascript',
        snippet: `import { pipeline } from 'node:stream/promises';\nawait pipeline(dbCursor, toCsv, gzip, res);`,
      },
      remember: 'Streams keep RAM flat (~16–64KB) whether the file is 5MB or 50GB.',
    },
    {
      title: 'Memory Leaks & Graceful Shutdown',
      question: 'Why does a pod slowly die every 2 days with Exit Code 137?',
      explain:
        'Exit 137 = `OOMKilled`. Usually an unbounded `Map` cache, leaked `EventEmitter` listeners, or forgotten per-tenant DB pools keep growing. Cap V8 heap (`--max-old-space-size=768` on a 1GB container) so GC cleans aggressively *before* Linux kills the process.',
      exampleLabel: 'Zero-Downtime Deploys',
      example: 'On `SIGTERM`, flip `/health/ready` to `503`, wait for in-flight requests (`server.close()`), close DB/Redis, then exit `0`.',
      remember: 'Check `RSS` (not just `heapUsed`) — Buffers and native addons live outside V8 heap!',
    },
  ],

  '03-nestjs-and-backend-apis': [
    {
      title: 'Express vs NestJS — Simple Difference',
      question: 'When do teams pick Express vs NestJS?',
      explain:
        'Express is lightweight and flexible — great for small services, gateways, and custom middleware. NestJS wraps Express/Fastify with clean structure (Modules, Controllers, Services, Dependency Injection) so a team of 5–20 devs writes code the exact same way.',
      exampleLabel: 'Think of It Like',
      example: 'Express = empty workbench with your own tools. NestJS = organized workshop with labeled drawers.',
      remember: 'Under the hood, NestJS runs Express (or Fastify), so every Node/HTTP rule still applies!',
    },
    {
      title: 'The Request Lifecycle (Airport Flow)',
      question: 'In what exact order does a NestJS request pass through guards and pipes?',
      explain:
        'Picture walking through an airport: **Middleware** (front door) → **Guards** (passport/auth check) → **Interceptors** (before timer/log) → **Pipes** (bag X-ray / validate DTO) → **Controller & Service** (your gate) → **Interceptors** (after) → **Exception Filter** (help desk on errors).',
      exampleLabel: 'Common Mistake',
      example: 'Checking user roles inside an Interceptor instead of a Guard — Guards are built specifically for allow/deny and run first!',
      remember: 'Validation errors belong in Pipes; formatting responses & timing belong in Interceptors.',
    },
    {
      title: 'The `Scope.REQUEST` Speed Trap',
      question: 'Why did one `@Injectable({ scope: Scope.REQUEST })` slow down the whole API?',
      explain:
        'Request scope spreads upward like paint! If a tiny `TenantService` is request-scoped, every service and controller injecting it ALSO gets recreated on every single HTTP call — causing tons of garbage collection.',
      exampleLabel: 'Clean Fix',
      example: 'Keep all services singleton (`Scope.DEFAULT`) and store per-request `tenantId`/`traceId` inside `AsyncLocalStorage` (`nestjs-cls`).',
      remember: '`AsyncLocalStorage` gives you safe per-request memory without sacrificing singleton speed!',
    },
    {
      title: 'Validation & Clean Error Handling',
      question: 'What belongs at the edge of every backend API?',
      explain:
        'Never trust `req.body` or `req.query`. Validate types, ranges, and strip unknown fields with **Zod** or `class-validator` (`whitelist: true`). Return consistent error JSON with a `requestId` — never leak raw stack traces or SQL errors to clients!',
      exampleLabel: 'Express 4 Trap',
      example: 'In Express 4, throwing inside an `async` route hangs the request! Wrap with a `catch(next)` helper or use Express 5.',
      remember: 'Return `400/422` for bad user input, `401` for not logged in, `403` for not allowed, `409` for conflicts.',
    },
    {
      title: 'Clean Architecture / DDD in Plain Words',
      question: 'Why separate Domain code from Mongoose/TypeORM schemas?',
      explain:
        'If your business rule (“cannot cancel a shipped order”) sits tangled inside a Mongo/SQL query controller, testing it requires booting a whole database! Keep business rules in pure TypeScript domain classes/services and pass DB work through small interfaces/repositories.',
      exampleLabel: 'Real Payoff',
      example: 'You can unit-test core rules in 2 milliseconds and swap/upgrade databases without rewriting business logic.',
      remember: 'Don’t over-engineer tiny CRUD apps — use DDD layers where business rules actually get complex!',
    },
  ],

  '04-databases-and-caching': [
    {
      title: 'SQL vs NoSQL — Easy Rule',
      question: 'How do you pick PostgreSQL vs MongoDB in 10 seconds?',
      explain:
        'Pick **PostgreSQL** by default — whenever data relates cleanly (users, orders, payments, ledgers) or needs strict transactions. Add **MongoDB** when documents change shape often (third-party exchange payloads, dynamic configs). They aren’t rivals — real systems often use both!',
      exampleLabel: 'Bonus Superpower',
      example: 'Postgres also has `JSONB` (flexible docs) AND `pgvector` (AI embeddings), covering ~85% of modern apps!',
      remember: 'Pick based on your **read/write query patterns**, not hype.',
    },
    {
      title: 'Indexes Explained Simply (Book Index)',
      question: 'Why does a query jump from 8 seconds down to 2 milliseconds with one index?',
      explain:
        'Without an index, Postgres reads every single page from row 1 to row 10,000,000 (`Seq Scan`). An index is the sorted table-of-contents at the back of a book. For multi-column indexes, order columns by **ESR**: **E**quality (`tenant_id = ?`), **S**ort (`ORDER BY created_at`), **R**ange (`created_at > ?`).',
      exampleLabel: 'Silent Index Killers',
      example: 'Wrapping a column in `LOWER(email)` or searching `LIKE "%abc"` makes Postgres skip the normal index!',
      remember: 'Always build prod indexes with `CREATE INDEX CONCURRENTLY` so you don’t freeze writes.',
    },
    {
      title: 'Transactions, MVCC & Locking',
      question: 'Why don’t readers block writers in PostgreSQL?',
      explain:
        'Postgres uses **MVCC** — updating a row writes a brand-new version instead of erasing the old one, so readers keep reading safely while writers update! Later, `VACUUM` cleans up old dead versions. For stock=1 races, lock inside SQL with `UPDATE ... WHERE stock >= 1`.',
      exampleLabel: 'Hidden MVCC Bug',
      example: 'Leaving one transaction `idle in transaction` stops `VACUUM` from cleaning dead rows across the whole database!',
      remember: 'Set `lock_timeout = 2s`, `statement_timeout = 5s`, and `idle_in_transaction_session_timeout = 10s`.',
    },
    {
      title: 'ORM N+1 Problem',
      question: 'Why did one simple page suddenly run 101 database queries?',
      explain:
        'You loaded 100 orders (1 query), then looped over them fetching each order’s user one by one (100 more queries)! That’s N+1. Fix it by loading everything together with `JOIN`, `IN (...)`, Mongoose populate, or `DataLoader`.',
      exampleLabel: 'Quick Habit',
      example: 'Log SQL query counts in local/staging tests — any endpoint firing 20+ queries for 1 list is a red flag!',
      remember: 'Also replace `OFFSET 50000` pagination with cursor pagination `(created_at, id) < (...)`.',
    },
    {
      title: 'L1 + L2 Caching & Redis Safety',
      question: 'How do you keep caching fast AND survive when Redis dies?',
      explain:
        'Use two layers: **L1** (tiny in-memory LRU inside Node, 10s TTL) catches ultra-hot reads; **L2** (Redis) shares cache across all pods. Always keep pure caches on `allkeys-lru`/`lfu` **separate** from queues/locks (`noeviction`). When Redis fills up, fail open to DB safely with Singleflight!',
      exampleLabel: 'Keeping Pods in Sync',
      example: 'When data updates: commit DB → delete Redis key → publish `cache:invalidate` over Redis Pub/Sub so every pod clears its L1 copy.',
      remember: 'Add random **±20% TTL jitter** so 100,000 keys don’t all expire at the exact same second!',
    },
  ],

  '05-realtime-async-and-integrations': [
    {
      title: 'Pick the Right Real-Time Tool',
      question: 'Polling vs SSE vs WebSockets — how do you choose fast?',
      explain:
        '**SSE** is a one-way live pipe from server to browser (great for AI streaming and live prices — auto-reconnects over normal HTTP!). **WebSockets (Socket.IO)** let both sides chat anytime (chat apps, live trading, collaborative docs). Only use polling for tiny occasional status checks.',
      exampleLabel: 'Rule of Thumb',
      example: 'If the browser only *listens* (notifications, LLM tokens), pick **SSE** — it’s far simpler to scale than WebSockets!',
      remember: 'For SSE behind Nginx, ALWAYS set `proxy_buffering off` / `X-Accel-Buffering: no`.',
    },
    {
      title: 'Scaling Socket.IO to Multiple Servers',
      question: 'Why do Socket.IO messages vanish once you deploy 2+ pods?',
      explain:
        'Two things break: (1) Handshake requests hit Pod A then Pod B (`400 Session ID unknown`) → fix with **ALB Sticky Sessions**. (2) User 1 is on Pod A, User 2 is on Pod B, so `emit()` stays trapped inside Pod A → fix with **`@socket.io/redis-adapter`** so Redis broadcasts across every pod!',
      exampleLabel: 'Simple Analogy',
      example: 'Two reception desks (Pod A & B) need a shared intercom radio (Redis Pub/Sub) so announcements reach both floors.',
      remember: 'Socket.IO Redis Adapter uses Pub/Sub — keep it lightweight and monitor slow consumers.',
    },
    {
      title: 'Queues: SQS vs SNS vs Kafka',
      question: 'What’s the simplest way to remember these 3?',
      explain:
        '**SQS** = a work queue (1 event → 1 worker finishes the job). **SNS** = a megaphone (1 event → fans out to many SQS queues/emails/webhooks). **Kafka** = a permanent recorder tape (events stay saved so many teams can replay history independently!).',
      exampleLabel: 'Common Combo',
      example: '`SNS → SQS` fan-out: one `OrderPlaced` announcement drops jobs into Email SQS, PDF SQS, and Analytics SQS separately.',
      remember: 'Always set SQS `VisibilityTimeout >= 6× p99 job time` + attach a **Dead Letter Queue (DLQ)**!',
    },
    {
      title: 'Safe External APIs & Webhooks',
      question: 'What happens when Stripe, Razorpay, or Binance times out?',
      explain:
        'A timeout means *“I didn’t hear back”* — NOT *“it failed!”* The other server might already have charged the card or placed the trade! Always send a unique **`Idempotency-Key` / `clientOrderId`**, check status via `GET` before retrying, and verify incoming webhooks over the **raw body Buffer** using `timingSafeEqual`.',
      exampleLabel: 'Webhook Fast ACK',
      example: 'Verify signature → save event/push to queue → reply **`200 OK` immediately** → do slow email/PDF work in a worker!',
      remember: 'Never call slow 3rd-party APIs inside an open DB transaction!',
    },
  ],

  '06-system-design-and-architecture': [
    {
      title: '5-Step System Design Blueprint',
      question: 'How do you stop freezing when someone says “Design X”?',
      explain:
        'Walk calmly through 5 boxes in order: **1. Clarify** (users, read/write ratio, strict consistency?) → **2. Core API & DB tables** → **3. Draw simple working diagram** → **4. Find the 2 biggest bottlenecks** (hot row, slow reads, spikes) → **5. Failure modes & monitoring**.',
      exampleLabel: 'Golden Trick',
      example: 'State trade-offs out loud: *“I’d start with Postgres + Redis here instead of Kafka to keep ops simple until traffic passes X.”*',
      remember: 'Simple, reliable, clearly reasoned designs ALWAYS beat 20-box hype diagrams!',
    },
    {
      title: 'Multi-Tenancy in Plain Words',
      question: 'How do SaaS apps keep Company A from ever seeing Company B’s data?',
      explain:
        '3 tiers from cheapest to strongest: **Shared DB (`tenant_id` column)** = apartments in one building (fast/cheap, be super careful with every `WHERE`!). **Schema-per-tenant** = separate floors. **DB-per-tenant** = separate houses (strongest GDPR isolation and easy per-customer backup, just manage connection pools carefully!).',
      exampleLabel: 'Classic Mistake',
      example: 'Forgetting `tenant_id` on one `GET /invoices/:id` route — instant data leak (IDOR/BOLA)!',
      remember: 'Automate tenant scoping via `AsyncLocalStorage` / RLS so devs can’t accidentally forget it.',
    },
    {
      title: 'Transactional Outbox (Zero Lost Events)',
      question: 'How do you save to Postgres AND notify Kafka/SQS without losing events?',
      explain:
        'Writing to Postgres and then SQS in two separate steps has a gap: crash in between = order saved, email/inventory event LOST forever! Instead, save the order AND an `outbox_events` row **inside the exact same DB transaction**. A background worker picks up pending rows safely with `SKIP LOCKED` and delivers them.',
      exampleLabel: 'Simple Analogy',
      example: 'Put the order copy and the shipping slip into the same sealed envelope — either both exist, or neither does.',
      remember: 'Outbox guarantees *at-least-once* delivery, so every consumer must ignore duplicate `event_id`s!',
    },
    {
      title: 'Modular Monolith vs Microservices',
      question: 'Should you split a backend into microservices?',
      explain:
        'Microservices solve **team-size & independent-deploy problems**, not messy code! Start with a **Modular Monolith** (strict domain folders + clean interfaces + separate async workers for heavy jobs). Extract a standalone service only when one piece genuinely needs its own scaling, GPU, compliance, or deploy team.',
      exampleLabel: 'Real Cost of Splitting',
      example: 'Every new microservice adds network failures, retries, Sagas, distributed tracing, and extra on-call pain.',
      remember: 'Extract the worker/CPU/AI pipeline first — keep core transactional domains together until forced.',
    },
    {
      title: 'CAP Theorem in 15 Seconds',
      question: 'What does CAP actually mean in normal English?',
      explain:
        'When the network breaks between two servers (**P**artition), you have to pick one: **C**onsistency (refuse requests rather than risk wrong/double data — e.g., ticket booking, payments) or **A**vailability (keep responding even if data might be slightly stale — e.g., likes, views).',
      exampleLabel: 'Add PACELC for 7-YoE Polish',
      example: 'Even when there’s NO outage, async read replicas trade slight staleness for faster **L**atency!',
      remember: 'Pick strict **C** for money & seats; pick **A/L** for feeds, catalogs & analytics.',
    },
  ],
};

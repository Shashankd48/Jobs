---
title: "Popular Backend Design Patterns (Node.js & Express)"
category: "Design Patterns"
priority: "CRITICAL"
readTime: "16 min"
labLink: "/code-vault"
tags: ["Design Patterns", "Factory", "Strategy", "Adapter", "Decorator", "Repository", "CQRS", "Outbox", "Strangler Fig", "Singleton"]
---

# Popular Design Patterns for Backend Engineers (7 YoE)

> **Golden Rule:** Design patterns are **vocabulary and battle-tested shapes**, NOT trophies. Start with the simplest code that works, and pull in a pattern only when real change, duplication, or failure pressure justifies it!

## 1. Creational Patterns (How Objects Are Created)

### Factory Method — Pick an Implementation Cleanly
Instead of scattering `if (provider === 's3') ... else if (provider === 'gcs') ...` across 14 files, centralize creation in one factory.
```ts
interface StoragePort {
  getUploadUrl(key: string): Promise<string>;
}

export function createStorage(provider: 's3' | 'gcs' | 'local'): StoragePort {
  switch (provider) {
    case 's3': return new S3StorageAdapter();
    case 'gcs': return new GcsStorageAdapter();
    case 'local': return new LocalDiskAdapter();
  }
}
```
- **When NOT to use:** Only 1 implementation exists and isn't changing anytime soon.

### Singleton — One Shared Resource Per Process (With Traps!)
Use for expensive shared clients: `pg.Pool`, Redis client, structured `pino` logger, AWS SDK clients (warm Lambda reuse!).
- **Hidden Trap:** Storing mutable **request/user state** (`let currentUser`) on a Singleton causes **cross-user data leaks** under concurrent `async/await`! Keep Singletons stateless or use `AsyncLocalStorage`.
- **In Tests:** Singletons make tests leak state across cases unless injected via **Dependency Injection (DI)**!

### Builder — Readable Complex Construction
Great for SQL query builders, multi-part notification emails, HTTP request configs, and PDF report definitions — avoids unreadable `new Report(true, false, null, 'USD', 30, null)`.

### Dependency Injection (DI) — Testability Without Magic
Pass dependencies (`{ pool, redis, paymentPort }`) into constructors or Express router factories (`createCheckoutRouter(pool)`). You can test business logic in 2ms using fakes — no monkey-patching imports!

---

## 2. Structural Patterns (How Components Wire Together)

### Adapter / Anti-Corruption Layer (ACL)
Wraps messy or fast-changing third-party APIs (Razorpay, Stripe, Binance, KuCoin, SendGrid) behind your **own clean internal interface** (`PaymentPort`), so vendor quirks never pollute your core domain!
```mermaid
flowchart LR
    CORE["Checkout Domain\n(uses PaymentPort)"] --> ACL["StripeAdapter\n(translates errors,\nwebhooks, decimals)"]
    ACL --> SDK["Stripe SDK\n(external quirks)"]
```
- **Real payoff:** Swapping payment or LLM providers (OpenAI → AWS Bedrock Claude) touches **1 adapter file**, not 30 services!

### Decorator — Wrap Behavior Cleanly
Attach cross-cutting behavior (logging, timing, caching, retries, auth) *around* an operation without copy-pasting boilerplate everywhere.
```ts
// Functional Decorator in Node.js / TypeScript!
export function withRetry<T>(fn: () => Promise<T>, retries = 3) {
  return async (): Promise<T> => {
    for (let i = 0; i < retries; i++) {
      try { return await fn(); }
      catch (err) {
        if (i === retries - 1) throw err;
        await new Promise((r) => setTimeout(r, Math.random() * 100 * 2 ** i));
      }
    }
    throw new Error('unreachable');
  };
}
```

### Facade — Simple Entry Over Complex Orchestration
A single `checkoutService.placeOrder(cmd)` hides inventory reservation, discount calculation, order creation, outbox event writing, and error mapping behind one clear method.

### Proxy — Control Access or Pool Connections
Same interface, extra control: **Nginx** (reverse proxy), **RDS Proxy / PgBouncer** (DB connection multiplexing), **Redis read-through cache proxy**, or JS `Proxy` for lazy loading.

### Repository + Unit of Work
- **Repository:** Abstracts SQL/Mongoose queries behind domain methods (`orderRepo.findByIdempotencyKey(key)`) so domain code stays decoupled from ORM quirks.
- **Unit of Work:** Shares **one single DB transaction (`client`)** across multiple repositories (`ordersRepo`, `inventoryRepo`, `outboxRepo`) so everything commits or rolls back atomically!

---

## 3. Behavioral Patterns (How Objects Communicate & Decide)

### Strategy — Swap Algorithms at Runtime
Replace giant `if/else` pricing, tax, rate-limiting, or LLM-model-routing blocks with interchangeable strategies:
```ts
const STRATEGIES = {
  fixed: (req) => fixedWindowCheck(req),
  sliding: (req) => slidingLogCheck(req),
  tokenBucket: (req) => tokenBucketCheck(req),
} as const;
```

### Chain of Responsibility — Express Middleware!
```mermaid
flowchart LR
    REQ["HTTP Request"] --> M1["1. Request ID\n& Logger"]
    M1 --> M2["2. Rate Limiter"]
    M2 --> M3["3. Auth (JWT)"]
    M3 --> M4["4. Zod Validate"]
    M4 --> M5["5. Route Handler"]
    M5 --> ERR["Error Handler\n(4 args — last!)"]
```
Each handler either finishes the response (e.g., `401 Unauthorized`, `429 Too Many Requests`) or calls `next()` to pass control down the chain.

### Observer / Pub-Sub
Producers emit events (`OrderConfirmed`, `CacheInvalidated`) without knowing who listens. Used in `EventEmitter`, Redis Pub/Sub (L1 cache invalidation across pods!), and **AWS SNS → SQS fan-out**!
- **Trap:** In-process `EventEmitter` loses events on crash — use **Outbox + SQS/Kafka** for critical durable events!

### State Machine (Explicit Legal Transitions)
Never scatter loose `status = 'REFUNDED'` updates! Define allowed transitions explicitly:
```ts
const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['SHIPPED', 'REFUNDED'],
  SHIPPED: ['DELIVERED', 'REFUNDED'],
  DELIVERED: ['REFUNDED'],
};
```
Prevents impossible bugs like jumping from `CANCELLED → SHIPPED` or refunding a `PENDING` order!

### Command — Encapsulate Actions as Jobs
Turn requests into serializable command objects (`SendInvoiceEmailCommand`, `IngestPdfCommand`) pushed onto SQS/BullMQ for retries, audit logs, scheduling, and DLQ replay!

---

## 4. Enterprise & Cloud Architecture Patterns

| Pattern | Problem It Solves | When NOT to Use |
| :--- | :--- | :--- |
| **Transactional Outbox** | Dual-write bug (DB commit succeeds, Kafka/SQS publish fails) | Non-critical fire-and-forget metrics |
| **Saga (Orchestration)** | Distributed multi-service transactions without 2PC | Single-database transactions (just use SQL `BEGIN/COMMIT`!) |
| **CQRS** | Complex read dashboards/search hurting normalized write DB | Simple CRUD apps (unnecessary sync complexity!) |
| **Event Sourcing** | Full tamper-evident history/time-travel (ledgers, trading, audit) | Regular apps where current row state + audit table is plenty |
| **BFF (Backend for Frontend)** | Mobile needs tiny payload, Web Admin needs rich joins | Single frontend consuming straightforward REST |
| **Strangler Fig** | Safely replacing a brittle legacy monolith piece-by-piece | Small greenfield service |
| **Bulkhead** | One slow feature/tenant exhausting shared DB/worker pool | Tiny early-stage low-traffic apps |
| **Sidecar / Ambassador** | Add mTLS, tracing (OTel collector), logging without app edits | Simple single-container deploys |

## 5. Quick Interview Check: Pattern Smells (Over-Engineering Traps)
- Wrapping every 1-line `findById` in 5 layers (`Controller → Facade → UseCase → Strategy → AbstractRepositoryFactory`).
- Using **Event Sourcing** for a simple todo app (schema versioning & projections are hard!).
- Using **Microservices + Saga** when a single PostgreSQL transaction inside a **Modular Monolith** works cleanly!

<details>
<summary>Q: Give a real example of Chain of Responsibility, Adapter, and Strategy inside an Express backend.</summary>

**Answer:** **Chain of Responsibility** = Express middleware pipeline (`reqId → rateLimit → auth → validate → handler → errorHandler`). **Adapter** = wrapping Stripe/Razorpay or Bedrock/OpenAI behind a `PaymentPort` / `LlmPort` interface so business logic never depends on vendor SDK shapes. **Strategy** = pluggable pricing/discount calculators or model-routing tiers (`fast` vs `reasoning` model) selected at runtime via config!
</details>

<details>
<summary>Q: When is CQRS genuinely worth the complexity?</summary>

**Answer:** When write consistency rules and read query shapes diverge sharply — for example, normalized transactional orders written to **PostgreSQL**, asynchronously projected via Outbox/CDC into **OpenSearch** (full-text faceted search) or **ClickHouse** (analytics dashboards), accepting slight eventual consistency on reads. Don't adopt CQRS for simple CRUD!
</details>

[← 10 Testing, AI & Leadership](10-testing-ai-and-leadership.md) | [🏠 Master README](../README.md) | [📚 Notes Index](README.md)

# 11 — CV Project Defense Scripts, Live Coding & Final Cheat Sheet

> **Day 7 (Afternoon / Pre-Interview Warm-Up) • ~2 hrs • Priority: CRITICAL (Read this 30 minutes before EVERY interview!)**  
> **CV Tie-In:** Full Defense of `Matchcare`, `Cordly.io`, `MockHero`, and `Edviro` + High-ROI TypeScript Machine Coding Drills

---

## 1. Your 60-Second "Tell Me About Yourself" Pitch

> *"I'm Shashank Dubey, a Senior Backend Engineer and Team Lead with 6 years of experience at Bytescrum Technologies, specializing in **Node.js, NestJS, TypeScript, distributed SaaS systems, and AWS/Azure cloud infrastructure**.*  
> *For the past ~3.5 years I've led a team of **4–6 engineers**, owning architecture reviews, task allocation, PR standards, client communication, and end-to-end delivery.*  
> *Some highlights I've architected include **Matchcare**—a 3-tier database-per-tenant SaaS platform in NestJS supporting both Azure MySQL and on-prem MSSQL with Transactional Outbox, L1/L2 Redis caching, CASL, and OpenTelemetry; **Cordly.io**—a real-time crypto trading backend integrating Binance, KuCoin, and Telegram APIs with Socket.IO and Redis; plus **MockHero** and **Edviro** in EdTech using DDD, S3 presigned workflows, Razorpay, and worker isolation.*  
> *I'm currently serving my notice period with my last working day on December 31 and I'm available from **January 1, 2027**, looking for a remote-first Senior Backend or Tech Lead role."*

---

## 2. Deep Defense Cards for All 4 CV Projects (Expect Follow-Up Grilling!)

### Project 1: **Matchcare (Spreekkamer)** — Multi-Tenant SaaS Reintegration Platform
- **Stack:** NestJS 11, TypeScript, TypeORM, MySQL & MSSQL, Redis (L1/L2), CASL, `nestjs-cls`, 2FA (`otplib`), ClamAV, OpenTelemetry, Azure Pipelines, Docker.
- **Likely Interviewer Questions & Crisp Answers:**
  1. *"Why database-per-tenant instead of a single DB with `tenant_id`?"* → Strict GDPR & Dutch healthcare/municipality isolation (zero cross-tenant leakage blast radius, per-tenant backup/restore & portability).
  2. *"How does a request know which DB to hit?"* → Middleware verifies JWT → extracts `currentCompany` → stores in `nestjs-cls` (`AsyncLocalStorage`) → `TenantDataSourceManager` returns cached TypeORM `DataSource` pool for that tenant's DB.
  3. *"What was the hardest challenge?"* → (a) Preventing connection pool exhaustion across tenants, (b) running batched CLI migrations safely across MySQL (Azure) and MSSQL (on-prem) dialects, (c) keeping L1 in-memory caches consistent across multiple pods via Redis Pub/Sub invalidation.

### Project 2: **Cordly.io** — FinTech & Automated Crypto Trading Platform
- **Stack:** Node.js, NestJS, TypeScript, PostgreSQL, MongoDB, Redis, Socket.IO, Telegram API, Binance API, KuCoin API, AWS, Docker.
- **Likely Interviewer Questions & Crisp Answers:**
  1. *"Why both PostgreSQL and MongoDB?"* → PostgreSQL for relational transactional integrity (users, accounts, orders, execution ledger), MongoDB for flexible exchange payloads/event logs/configs, Redis for hot state/caching/rate limits.
  2. *"How did you prevent duplicate trades on network timeout?"* → Deterministic `clientOrderId` (`newClientOrderId` on Binance, `clientOid` on KuCoin) + reconcile order status via `GET` before retrying any timed-out `POST`.
  3. *"How did you handle Binance/KuCoin rate limits & key security?"* → Redis Token Bucket honoring exchange weight headers, exponential backoff + jitter, fixed-precision decimal math (`LOT_SIZE`/`TICK_SIZE`), and encrypting exchange API keys at rest with no withdrawal permissions.

### Project 3: **MockHero** — Online Exam & Test-Prep Platform Backend
- **Stack:** NestJS, TypeScript, DDD, MongoDB, Mongoose, CASL, Zod, JWT/2FA, AWS S3, Swagger *(+ AI SDKs: Claude, Gemini, MCP)*.
- **Likely Interviewer Questions & Crisp Answers:**
  1. *"Show me how DDD helped here."* → Pure domain entities/interfaces separated from Mongoose schemas & NestJS controllers via mappers—letting business rules stay testable without coupling to MongoDB.
  2. *"How did you handle media/PDFs & auth?"* → S3 presigned URLs (direct client upload/download offloading Node RAM), CASL fine-grained policies, JWT + TOTP 2FA, Zod validation at boundaries.

### Project 4: **Edviro** — EdTech Learning & Assessment Platform
- **Stack:** NestJS 11/12, TypeScript, MongoDB, AWS S3, Razorpay, Google OAuth 2.0, `@nestjs/schedule`, Jest, Vitest.
- **Likely Interviewer Questions & Crisp Answers:**
  1. *"How did you migrate from legacy code safely?"* → Incremental domain-by-domain migration (strangler approach) with parity checks, separate `start:worker` runtime for heavy PDF/Excel parsing, and Kubernetes-ready `/health/live` & `/health/ready` probes.
  2. *"How did you secure Razorpay payments?"* → Raw-body HMAC-SHA256 verification using `crypto.timingSafeEqual`, idempotent webhook event tracking, fast `200 OK`, async unlock via worker.

---

## 3. Must-Code-From-Scratch Patterns (Top 4 TypeScript Machine-Coding Drills!)

Type these out **without looking** on Day 7:

### Drill 1: Async Concurrency Pool (`runWithConcurrency`)
```ts
export async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  limit: number,
): Promise<PromiseSettledResult<T>[]> {
  const results = new Array<PromiseSettledResult<T>>(tasks.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < tasks.length) {
      const idx = nextIndex++;
      try {
        const value = await tasks[idx]();
        results[idx] = { status: 'fulfilled', value };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, tasks.length) }, () => worker()),
  );
  return results;
}
```

### Drill 2: O(1) LRU Cache with Optional TTL (Matches `Matchcare` L1 Cache!)
```ts
export class LRUCache<K, V> {
  private readonly map = new Map<K, { value: V; expiresAt: number }>();

  constructor(private readonly capacity: number, private readonly ttlMs = 60_000) {}

  get(key: K): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh recency by moving key to the end of Map insertion order
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.capacity) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}
```

### Drill 3: Retry with Exponential Backoff + Full Jitter (Matches `Cordly.io`!)
```ts
export async function withRetry<T>(
  fn: () => Promise<T>,
  retries = 3,
  baseDelayMs = 200,
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      const retryable = !err?.status || err.status === 429 || err.status >= 500;
      if (!retryable || attempt >= retries) throw err;
      const maxDelay = Math.min(5000, baseDelayMs * 2 ** attempt);
      const jitterDelay = Math.random() * maxDelay;
      attempt++;
      await new Promise((r) => setTimeout(r, jitterDelay));
    }
  }
}
```

### Drill 4: In-Memory Token Bucket Rate Limiter
```ts
export class TokenBucket {
  private tokens: number;
  private lastRefill = Date.now();

  constructor(private readonly capacity: number, private readonly refillPerSec: number) {
    this.tokens = capacity;
  }

  allow(cost = 1): boolean {
    const now = Date.now();
    const elapsedSec = (now - this.lastRefill) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsedSec * this.refillPerSec);
    this.lastRefill = now;
    if (this.tokens < cost) return false;
    this.tokens -= cost;
    return true;
  }
}
```

---

## 4. Ultra-Fast Pre-Interview Cheat Sheet (Scan in 5 Minutes!)

| Topic | One-Line Killer Answer |
| :--- | :--- |
| **Event Loop Order** | Sync → `nextTick` → `Promise` → Timers → Pending → Poll (I/O) → Check (`setImmediate`) → Close |
| **NestJS Lifecycle** | Middleware → Guards → Interceptors (pre) → Pipes → Handler → Interceptors (post) → Filters |
| **DI Scope Trap** | `Scope.REQUEST` bubbles up to callers; prefer `DEFAULT` + `AsyncLocalStorage` (`nestjs-cls`) |
| **Postgres vs Mongo Index** | PG: Leftmost prefix + `INCLUDE` covering index; Mongo: **ESR** (Equality → Sort → Range) + `.lean()` |
| **Cache Write Pattern** | **Update DB → DELETE cache** (+ TTL jitter + singleflight lock + Pub/Sub L1 eviction) |
| **Socket.IO Scale** | ALB Sticky Sessions + `@socket.io/redis-adapter` + JWT handshake auth |
| **Dual-Write Fix** | **Transactional Outbox** (`FOR UPDATE SKIP LOCKED`) + Idempotent Consumer |
| **Webhook Security** | Raw body HMAC-SHA256 + `crypto.timingSafeEqual` + unique event dedupe + fast `200 OK` |
| **JWT Revocation** | Short TTL (5–15m) + HttpOnly rotated refresh cookie + reuse detection + Redis `jti`/`tokenVersion` |
| **IDOR / BOLA** | Scope *every* query by JWT `tenantId` + object-level `CASL` check |
| **502 vs 504** | `502`: upstream crashed/unreachable. `504`: upstream accepted but timed out (`proxy_read_timeout`). |
| **Docker Code `137`** | OOM Killer (`128 + SIGKILL`) — check RAM limits, leaks, unbounded buffers |
| **Zero-Downtime DB** | **Expand → Backfill → Contract** across separate releases |
| **Prometheus Labels** | NEVER use high-cardinality IDs (`userId`, `orderId`); track `p95`/`p99` not average |
| **AI Tool Security** | Typed Zod/MCP tools + CASL scoping — NEVER raw LLM-generated SQL! |

---

## ✅ Final Pre-Interview Checklist
- [ ] Read **60-second intro** out loud twice until effortless
- [ ] Reviewed all **4 project defense cards** (`Matchcare`, `Cordly.io`, `MockHero`, `Edviro`)
- [ ] Typed all **4 machine-coding drills** from memory
- [ ] Tested mic, camera, quiet space, water, and open architecture scratchpad (Excalidraw / paper)
- [ ] Have **3 smart questions** ready for the interviewer
- [ ] Confirmed availability pitch: **"Serving Notice | Available from 1 January 2027"**

[← 10 Testing, AI & Leadership](10-testing-ai-and-leadership.md) | [🏠 Master README](../README.md)

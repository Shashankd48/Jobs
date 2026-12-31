[← 02 TypeScript & Node.js](02-typescript-and-nodejs.md) | [🏠 Master README](../README.md) | [Next: 04 Databases & Caching →](04-databases-and-caching.md)

# 03 — NestJS, Express & Backend API Engineering (Easy → Hard)

> **Day 2 • ~4 hrs • Progressive Ladder:** `🟢 Easy` → `🟡 Medium` → `🔴 Hard`  
> **Priority:** **CRITICAL** — Your #1 Specialist Edge (`93%+` fit on NestJS roles!).  
> **CV Tie-In:** `NestJS (v11/v12)`, `Express.js`, `RESTful APIs`, `Microservices`, `DDD`, `nestjs-cls`, `TypeORM`, `Mongoose`, `Zod`, `class-validator`, `Swagger/OpenAPI`, `CASL`, `Health Probes` — *Matchcare, MockHero, Edviro, Cordly.io*

---

## Table of Contents
1. [Backend & Express.js Foundations (Easy → Hard)](#1-backend--expressjs-foundations-easy--hard)
2. [NestJS Core Building Blocks (Modules, Controllers, Providers, DI)](#2-nestjs-core-building-blocks-modules-controllers-providers-di)
3. [Exact NestJS Request Lifecycle & `ExecutionContext`](#3-exact-nestjs-request-lifecycle--executioncontext)
4. [Injection Scopes, Circular Dependencies & `nestjs-cls`](#4-injection-scopes-circular-dependencies--nestjs-cls)
5. [Validation (`Zod` vs `class-validator`), DTOs & Error Handling](#5-validation-zod-vs-class-validator-dtos--error-handling)
6. [Clean Architecture & DDD (`MockHero` & `Matchcare`)](#6-clean-architecture--ddd-mockhero--matchcare)
7. [REST API Design, Idempotency, Pagination & Health Probes](#7-rest-api-design-idempotency-pagination--health-probes)
8. [Recommended Docs & Real-World Case Studies](#8-recommended-docs--real-world-case-studies)
9. [Top Frequently Asked Interview Questions & Scenarios (Easy → Hard)](#9-top-frequently-asked-interview-questions--scenarios-easy--hard)

---

## 1. Backend & Express.js Foundations (Easy → Hard)

### 🟢 Easy — What Is Express & How Middleware Works
- **Express.js:** Minimalist HTTP framework over Node's `http` module built around a sequential **middleware pipeline**: `(req, res, next) => void`.
- Calling `next()` passes control forward; calling `next(err)` jumps straight to the **4-argument error-handling middleware** `(err, req, res, next)`.
- **Basic Hardening:** Disable `x-powered-by`, add `helmet()`, set `express.json({ limit: '1mb' })` (prevents giant payload DoS!), parse cookies before CSRF/auth.

### 🟡 Medium — Express vs Fastify (NestJS Adapters!)
| Feature | `@nestjs/platform-express` (Default) | `@nestjs/platform-fastify` |
| :--- | :--- | :--- |
| Ecosystem | Massive (almost every npm middleware works) | Growing (some Express libs need shims) |
| Throughput | Solid (~15–25k simple req/s) | **~2× faster** (schema-compiled JSON serialization!) |
| Body Validation | External (`class-validator` / `Zod`) | Built-in `ajv` JSON Schema compilation |

### 🔴 Hard — Edge Cases in Express Underneath NestJS
- **Raw Body Trap (Webhooks!):** `express.json()` consumes and parses the HTTP stream into `req.body`. Later, `JSON.stringify(req.body)` changes whitespace/key ordering and **breaks Razorpay/Stripe HMAC verification!** Fix: pass `{ rawBody: true }` to `NestFactory.create(AppModule, { rawBody: true })` so `req.rawBody` preserves exact bytes!
- **Express 5 Async Error Handling:** In Express 4, thrown errors inside `async` route handlers hung/crashed unless wrapped in `try/catch` or `express-async-errors`. Express 5 (used in `Matchcare`!) automatically forwards rejected Promises to error middleware.
- **`app.set('trust proxy', 1)` Trap:** Behind 1 NGINX/ALB hop, omitting this makes `req.ip` return the proxy's IP (blocking *all* users under rate limit!); setting `trust proxy: true` blindly lets attackers spoof `X-Forwarded-For`!

---

## 2. NestJS Core Building Blocks (Modules, Controllers, Providers, DI)

### 🟢 Easy — The 3 Core Primitives & Why NestJS Exists
Express gives *zero* architecture rules — every team invents random folder layouts. **NestJS** brings opinionated, TypeScript-first structure inspired by Angular:
- **`@Module()`:** Groups cohesive code (`imports`, `controllers`, `providers`, `exports`). Every app has a root `AppModule`.
- **`@Controller('users')`:** Handles HTTP routing, parses DTOs, calls services — **keep controllers thin** (NO business logic or direct SQL inside controllers!).
- **`@Injectable()` (Provider/Service):** Holds business logic, repository access, helpers — managed by Nest's **IoC (Inversion of Control) container**.

### 🟡 Medium — Dependency Injection (DI) & Custom Providers
Why DI? Instead of `const repo = new UserRepo()` (tightly coupled, impossible to mock cleanly!), the constructor declares its need:
```ts
@Injectable()
export class OrdersService {
  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orderRepo: OrderRepository,
  ) {}
}
```
**4 Custom Provider Patterns:**
- `useClass`: swap class implementation (`MockMailService` in test vs `ZeptoMailService` in prod).
- `useValue`: inject constant config or mock stub in Jest/Vitest.
- `useFactory`: async dynamic initialization (e.g., building Redis client or DB connection with `ConfigService`!).
- `useExisting`: alias one injection token to an existing provider instance.

### 🔴 Hard — Module Encapsulation, Dynamic Modules & Lifecycle Hooks
- **Module Encapsulation:** Providers are **private to their module by default**! Another module can inject `UsersService` *only* if `UsersModule` adds it to `exports: [UsersService]` and the consumer imports `UsersModule`. Avoid `@Global()` everywhere (creates hidden coupling!).
- **Dynamic Modules (`forRoot()` / `forRootAsync()`):** Returns `{ module, providers, exports }` dynamically at boot — used by `ConfigModule`, `TypeOrmModule`, `MongooseModule`, `CacheModule`, and custom tenant modules!
- **Lifecycle Hooks Order:**
  `onModuleInit()` → `onApplicationBootstrap()` → *(serve traffic)* → `onModuleDestroy()` → `beforeApplicationShutdown(signal)` → `onApplicationShutdown(signal)` *(requires `app.enableShutdownHooks()` for graceful Docker `SIGTERM`!)*.

---

## 3. Exact NestJS Request Lifecycle & `ExecutionContext`

### 🟢 Easy — What Each Layer Does (In 1 Line Each!)
1. **Middleware:** Pre-processes raw `req/res` (CORS, Helmet, logging, ambient context).
2. **Guard:** Decides **yes/no** access (Authentication + Authorization).
3. **Interceptor:** Wraps handler execution before & after (logging, timing, caching, response format).
4. **Pipe:** Validates & transforms incoming inputs (string `'42'` → number `42`, DTO validation).
5. **Exception Filter:** Catches errors & formats clean JSON HTTP error responses.

### 🟡 Medium — Exact Execution Sequence Diagram

```mermaid
flowchart LR
    Req["HTTP Request"] --> MW["1. Middleware\n(Global → Module)"]
    MW --> G["2. Guards\n(Global → Ctrl → Route)"]
    G --> IB["3. Interceptors PRE\n(Global → Ctrl → Route)"]
    IB --> P["4. Pipes\n(Global → Ctrl → Route → Param)"]
    P --> H["5. Controller\nHandler"]
    H --> IA["6. Interceptors POST\n(Route → Ctrl → Global\nRxJS Observable!)"]
    IA --> Res["Response"]
    H -. "throws" .-> EF["7. Exception Filters\n(Route → Ctrl → Global)"]
```

| Layer | Has `ExecutionContext`? | Can Read `@SetMetadata` via `Reflector`? | Real CV Example |
| :--- | :---: | :---: | :--- |
| **Middleware** | No | No | `ClsMiddleware`, `MultiTenancyRequestModifierMiddleware` (`Matchcare`) |
| **Guard** | **Yes** | **Yes** | `JwtAuthGuard`, `CaslPoliciesGuard` (`Matchcare`, `MockHero`) |
| **Interceptor** | **Yes** (+ RxJS) | **Yes** | `ResultInterceptor`, timing/logging, cache interceptor |
| **Pipe** | No | No | `ValidationPipe`, `ZodValidationPipe`, `ParseUUIDPipe` |
| **Exception Filter** | Yes (`ArgumentsHost`) | No | Global exception filter stripping stack traces + attaching `requestId` |

### 🔴 Hard — Subtle Lifecycle Edge Cases & `ExecutionContext`
- **Trap 1 — Guards run BEFORE Pipes!** Never read transformed DTO class instances inside a Guard — `req.body` is still raw unvalidated JSON inside `canActivate()`.
- **Trap 2 — Interceptors use RxJS `Observable`:** Post-handler logic runs inside `next.handle().pipe(map(...), catchError(...), timeout(5000))`. Calling `return` without returning the observable breaks the pipeline!
- **Trap 3 — Errors thrown in Raw Middleware:** Exceptions thrown directly in Express middleware before Nest routing do **not** always hit route-level Exception Filters (only global ones or Express error handlers!).
- **Protocol-Agnostic `ExecutionContext`:** Lets the same Guard/Filter work across **HTTP**, **WebSockets (`Socket.IO`)**, and **Microservices (RPC)** via `context.getType()` (`'http' | 'ws' | 'rpc'`)!

---

## 4. Injection Scopes, Circular Dependencies & `nestjs-cls`

### 🟢 Easy — Default Singleton Scope
By default, Nest creates **one instance** of every service at startup and shares it across all requests (`Scope.DEFAULT`). **Rule:** Never store user-specific mutable state like `this.currentUser = req.user;` on a singleton service — **User B will overwrite User A's data mid-await!**

### 🟡 Medium — The 3 Injection Scopes
- **`Scope.DEFAULT` (Singleton — Best):** Created once; zero per-request allocation cost.
- **`Scope.REQUEST`:** Created fresh on **every incoming HTTP request**, GC'd afterward.
- **`Scope.TRANSIENT`:** Brand-new instance for **each consumer** that injects it.

### 🔴 Hard — `REQUEST` Scope Bubbling Trap, `nestjs-cls` & Circular Dependencies
- **Why `Scope.REQUEST` Hurts High-Traffic APIs:** Request scope is **contagious upward**! If `TenantRepo` is `REQUEST`-scoped → `DossierService` injects it → `DossierController` injects `DossierService` → **ALL 3 become `REQUEST`-scoped**, re-instantiating the entire subgraph on every request (2–3× GC overhead & broken `@nestjs/schedule` cron access!).
- **Matchcare's Real Production Pattern:** Keep `TenantDataSourceManager` **`Scope.DEFAULT`**, cache tenant TypeORM `DataSource` pools by `companyId`, and read the active `companyId` ambiently via **`nestjs-cls` (`AsyncLocalStorage`)**!
- **Fixing Circular Dependencies (`A ↔ B`):**
  1. **Best Fix:** Extract shared logic into a 3rd service `C`, or emit a domain event (`@nestjs/event-emitter` / Outbox).
  2. **Avoid Barrel Files (`index.ts`):** Re-exporting modules/providers from `index.ts` causes phantom circular imports in TypeScript/Node!
  3. **Last Resort:** `forwardRef(() => B)` *(must be applied on **BOTH** sides!)* or lazy lookup via `ModuleRef.get(ServiceB, { strict: false })`.

---

## 5. Validation (`Zod` vs `class-validator`), DTOs & Error Handling

### 🟢 Easy — Why DTOs & Input Validation Are Mandatory
Never pass raw `req.body` into your database (`await userModel.create(req.body)` → **Mass Assignment vulnerability!** An attacker sends `{ "role": "SUPER_ADMIN", "balance": 999999 }`). Always define explicit **Data Transfer Objects (DTOs)**.

### 🟡 Medium — `ValidationPipe` Configuration & `Zod` Comparison
```ts
// Global main.ts setup for class-validator (Easework / Matchcare)
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true,            // Strips ANY property not decorated on the DTO!
    forbidNonWhitelisted: true, // Returns 400 if extra unknown fields are sent
    transform: true,            // Converts query '20' → number 20, plain JSON → DTO class
  }),
);
```

| Aspect | `class-validator` + `class-transformer` | `Zod` (`MockHero`, `Edviro`) |
| :--- | :--- | :--- |
| Style | Decorators on ES classes (`@IsUUID()`) | Functional composable schemas (`z.object({...})`) |
| TypeScript Sync | Need separate DTO class | **Single source of truth** (`z.infer<typeof Schema>`) |
| LLM / External JSON | Awkward for dynamic shapes | **Industry standard** (`safeParse` with exact error paths) |
| NestJS Swagger | Auto-metadata via `@nestjs/swagger` plugin | Via `nestjs-zod` / explicit OpenAPI schemas |

### 🔴 Hard — Result / Either Pattern (`Matchcare`) & Global Exception Filter
Throwing exceptions for *expected* business errors (e.g., `"INSUFFICIENT_BALANCE"`, `"EMAIL_EXISTS"`) mixes control flow with crash handling. `Matchcare` wraps domain outcomes in a typed **`Result<T, DomainError>`** unwrapped centrally by **`ResultInterceptor`** into consistent HTTP status codes + envelopes:
```ts
// Consistent Error Envelope (Zero leaked SQL/stack traces!)
{
  "error": {
    "code": "INSUFFICIENT_BALANCE",
    "message": "Available balance is below required order amount.",
    "requestId": "req_8f92c1a0",
    "timestamp": "2026-12-21T08:40:00Z"
  }
}
```
- **Edge Case:** Map PostgreSQL `23505` / MySQL `ER_DUP_ENTRY` / MongoDB `E11000` unique-constraint errors centrally inside your Exception Filter → **`409 Conflict`** (never leak raw `500` DB errors to clients!).

---

## 6. Clean Architecture & DDD (`MockHero` & `Matchcare`)

### 🟢 Easy — Separation of Concerns (3 Layers)
`Controller` (HTTP I/O) → `Service` (Business logic) → `Repository` (Database queries). Don't write SQL inside controllers, and don't format HTTP status codes inside repositories!

### 🟡 Medium — Bounded Contexts (MockHero DDD Folder Structure)
```text
src/domains/<bounded-context>/
├── domain/
│   ├── entities/          # Pure TS business rules & invariants (ZERO Nest/DB imports!)
│   └── repositories/      # Abstract interfaces / Symbol injection tokens
├── application/
│   ├── dto/               # Input/Output DTOs (Zod / class-validator)
│   └── use-cases/         # Orchestrates domain rules (injects abstract repository!)
└── infrastructure/
    ├── database/
    │   ├── schemas/       # Mongoose schemas or TypeORM entities
    │   └── repositories/  # Concrete Mongo / TypeORM implementation
    └── mappers/           # Pure DB Document ↔ Domain Entity translators
```

### 🔴 Hard — Why DDD Pays Off (and When It's Overkill!)
- **Wins:** (1) Pure millisecond unit tests with fake in-memory repositories, (2) Swap DB/ORM (`MySQL ↔ MSSQL` in Matchcare, `old-backend → NestJS 12` in Edviro) touching *only* `infrastructure/`, (3) Domain invariants enforced in **one place**.
- **Honest Trade-Off (Architect Answer!):** For a tiny CRUD admin panel (e.g., 5 tables, 2 weeks deadline), full DDD adds unnecessary boilerplate (mappers + interfaces + entities). Reserve strict DDD for **core complex domains** (exams, billing, trading, multi-tenant dossiers).

---

## 7. REST API Design, Idempotency, Pagination & Health Probes

### 🟢 Easy — REST Basics & Essential HTTP Status Codes
- Use **plural resource nouns** (`/api/v1/tenants/:id/orders`), NOT verbs (`/getOrders`).
- **Methods:** `GET` (read, safe+idempotent), `POST` (create, **non-idempotent**), `PUT` (full replace, idempotent), `PATCH` (partial update), `DELETE` (delete, idempotent).
- **Must-Know Codes:** `200` OK, `201` Created, `202` Accepted (async job queued!), `204` No Content, `304` Not Modified, `400` Bad Request, `401` Unauthenticated, `403` Forbidden, `404` Not Found, `409` Conflict, `422` Unprocessable Entity, `429` Too Many Requests (`Retry-After`), `500` Internal Error, `502` Bad Gateway, `503` Service Unavailable, `504` Gateway Timeout.

### 🟡 Medium — Versioning, Pagination & Idempotency
- **Versioning:** URI path (`/api/v1/...`) is clearest for Swagger, CDN routing, and mobile clients.
- **Offset vs Cursor (Keyset) Pagination:**
  - Offset (`?page=5000&limit=20`): `OFFSET 100000` scans & discards 100k rows + **duplicates/skips rows** on concurrent inserts!
  - **Cursor (`?starting_after=<cursor>&limit=20`)** *(Stripe standard!)*: Index seek `WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 21` (fetch `limit + 1` to compute `hasMore` cleanly without expensive `COUNT(*)`!).
- **Idempotency Keys (Stripe Pattern!):** Client sends `Idempotency-Key: <uuid-v4>` on `POST /orders` or `POST /payments`. Server stores key + request hash + final response (24h TTL):
  - Same key + *same* payload → replay saved response!
  - Same key + *different* payload → reject `409`/`422` (accidental key reuse!).
  - Same key *in-flight* → lock/return `409` conflict (or wait) so two concurrent clicks never double-charge!

### 🔴 Hard — Health Probes (`/live` vs `/ready`), Microservices & OpenAPI Edge Cases
- **`/api/v1/health/live` (`Edviro`):** Checks only that the Node event loop responds. **Do NOT query DB/Redis here** — a 5-second DB failover would restart every healthy pod simultaneously!
- **`/api/v1/health/ready`:** Checks DB ping + Redis ping + `!isShuttingDown`. Returns `503` so ALB/K8s stops routing traffic until dependencies recover.
- **NestJS Microservices (`@nestjs/microservices`):** Supports TCP, Redis, RabbitMQ, Kafka, gRPC — **`@MessagePattern`** (request-response) vs **`@EventPattern`** (fire-and-forget async event!).
- **OpenAPI / Swagger Production Trap:** Disable/protect `/api/docs` in production (or gate behind VPN/auth) — exposing full Swagger publicly hands attackers a blueprint of every admin endpoint!

---

## 8. Recommended Docs & Real-World Case Studies
- **NestJS Official — Request Lifecycle:** https://docs.nestjs.com/faq/request-lifecycle — *Canonical execution order across global, controller, and route layers.*
- **NestJS Official — Injection Scopes:** https://docs.nestjs.com/fundamentals/injection-scopes — *Official deep dive on `DEFAULT`, `REQUEST`, and `TRANSIENT` performance impact.*
- **NestJS Official — Circular Dependency:** https://docs.nestjs.com/fundamentals/circular-dependency — *`forwardRef()`, `ModuleRef`, and why barrel files break DI.*
- **Stripe Engineering — Designing Robust and Predictable APIs with Idempotency (Brandur Leach):** https://stripe.com/blog/idempotency — *The industry gold standard case study on idempotency keys, atomic phases, and retries.*
- **Stripe Engineering — Scaling Your API with Rate Limiters (Paul Tarjan):** https://stripe.com/blog/scaling-your-api-with-rate-limiters — *Token buckets + concurrent request limiters + load shedding.*

---

## 9. Top Frequently Asked Interview Questions & Scenarios (Easy → Hard)

### 🟢 Easy — Warm-Up Q&A

<details>
<summary>🟢 Q1: Why choose NestJS over plain Express.js for a 6-developer SaaS team?</summary>

**Answer:** Express is unopinionated—six developers quickly create six different patterns for auth, validation, errors, and folders. NestJS adds enforced modularity, TypeScript-first **Dependency Injection** (easy mocking/testing), built-in Guards/Pipes/Interceptors/Filters, Swagger integration, and seamless support for WebSockets/Microservices/Cron.
</details>

<details>
<summary>🟢 Q2: What is the difference between `@Controller` and `@Injectable` (Provider)?</summary>

**Answer:** `@Controller` maps HTTP routes/params/status codes and delegates work (thin layer). `@Injectable` registers a class in Nest's IoC container for business logic, repositories, or utilities so it can be injected anywhere cleanly.
</details>

<details>
<summary>🟢 Q3: Explain `401 Unauthorized` vs `403 Forbidden`.</summary>

**Answer:** `401` = **unauthenticated** (missing/invalid/expired credentials — client should refresh/login). `403` = **authenticated but forbidden** (lacks role/CASL permission). *(Bonus: return `404` on cross-tenant IDs to avoid leaking resource existence!)*
</details>

<details>
<summary>🟢 Q4: What does `PUT` vs `PATCH` mean, and which HTTP methods are idempotent?</summary>

**Answer:** `PUT` replaces the **entire** resource (idempotent). `PATCH` performs a **partial** update (idempotent for `{ status: 'ACTIVE' }`, NOT idempotent for `{ $inc: { balance: 10 } }`). `GET`, `HEAD`, `PUT`, `DELETE` are idempotent; `POST` is not (unless paired with `Idempotency-Key`!).
</details>

<details>
<summary>🟢 Q5: What does `transform: true` and `whitelist: true` do in NestJS `ValidationPipe`?</summary>

**Answer:** `whitelist: true` strips unknown properties not decorated on the DTO (stopping mass-assignment attacks!). `transform: true` converts raw JSON/string params into typed DTO class instances and primitives (e.g., query `?limit=20` → number `20`).
</details>

---

### 🟡 Medium — Core Engineering Q&A

<details>
<summary>🟡 Q6: State the exact NestJS request lifecycle order and give one real use case for each layer.</summary>

**Answer:** `Middleware` (CLS tenant extraction, Helmet/logging) → `Guards` (`JwtAuthGuard`, `CaslPoliciesGuard`) → `Interceptors pre` (timing/cache lookup) → `Pipes` (`ZodValidationPipe` / `ValidationPipe`) → `Controller Handler` → `Interceptors post` (response envelope via `ResultInterceptor`) → `Exception Filters` (map DB `E11000`/`23505` to `409 Conflict` & strip stack traces).
</details>

<details>
<summary>🟡 Q7: Can you store `this.currentUser` inside a singleton NestJS Service?</summary>

**Answer:** **NO!** That is a catastrophic concurrency bug! Singletons are shared across all simultaneous HTTP requests — User B's request overwrites `this.currentUser` while User A is awaiting a DB call, leaking User B's data into User A's response! Pass user context as a method parameter or read it via **`AsyncLocalStorage` (`nestjs-cls`)**.
</details>

<details>
<summary>🟡 Q8: Why is cursor pagination preferred over offset pagination (`LIMIT/OFFSET`) for large tables?</summary>

**Answer:** Deep `OFFSET 100000` forces the DB to scan and discard 100,000 rows (`O(offset)` — gets slower per page!) AND skips/duplicates items when new rows insert during paging. Cursor pagination seeks directly on an indexed `(created_at, id)` tuple in `O(log n)` time regardless of page depth!
</details>

<details>
<summary>🟡 Q9: How do you fix `Nest can't resolve dependencies of XService` errors?</summary>

**Answer:** 99% of the time it's one of 4 causes: (1) provider missing from `providers: [...]`, (2) provider lives in another module and wasn't added to `exports: [...]` (or module wasn't imported), (3) **circular dependency** (`A ↔ B` or barrel `index.ts` import), or (4) custom token `@Inject('TOKEN')` typo.
</details>

<details>
<summary>🟡 Q10: Contrast `Zod` vs `class-validator` in NestJS.</summary>

**Answer:** `class-validator` relies on decorator metadata on classes and integrates out-of-the-box with `ValidationPipe` and Swagger plugin. `Zod` defines composable functional schemas with **zero reflection overhead**, single-source-of-truth static types (`z.infer`), and superior validation for dynamic JSON/AI LLM outputs (`MockHero`).
</details>

<details>
<summary>🟡 Q11: Explain `@MessagePattern` vs `@EventPattern` in `@nestjs/microservices`.</summary>

**Answer:** `@MessagePattern` is **request–response** (caller awaits a return value, e.g., RPC over TCP/gRPC/Redis). `@EventPattern` is **fire-and-forget pub/sub** (caller emits an event like `order.executed` and moves on without waiting for consumers).
</details>

---

### 🔴 Hard — Senior Traps, Edge Cases & Architecture

<details>
<summary>🔴 Q12: Why does reading transformed DTO values inside a NestJS Guard fail?</summary>

**Answer:** Because **Guards execute BEFORE Pipes!** Inside `canActivate()`, `req.body` is still raw unvalidated JSON (and query strings are still strings, not transformed numbers/enums!). Only use verified JWT claims (`req.user`), route metadata (`Reflector`), and raw IDs in Guards—or validate ownership cleanly inside the Use-Case / Interceptor after Pipes run.
</details>

<details>
<summary>🔴 Q13: How does `Scope.REQUEST` cascade across NestJS DI, and how did Matchcare avoid that hit?</summary>

**Answer:** If a deep repository/helper is marked `Scope.REQUEST`, every service and controller injecting it **silently turns `REQUEST`-scoped too**, forcing Nest to re-instantiate the whole subgraph on every request (hurting RPS/GC and breaking singleton crons!). Matchcare keeps `TenantDataSourceManager` as a **`Scope.DEFAULT` singleton** holding a cached `Map<tenantDb, DataSource>`, using **`nestjs-cls` (`AsyncLocalStorage`)** to resolve the current tenant ID ambiently!
</details>

<details>
<summary>🔴 Q14: Design Stripe-grade Idempotency for `POST /api/v1/orders` — handle all 3 edge cases.</summary>

**Answer:** Require `Idempotency-Key` header (UUIDv4, stored with `UNIQUE(tenant_id, key)` + `request_hash` + `status` + `response_body`, 24h TTL):
1. **Duplicate retry after completion + identical payload:** Return the exact cached HTTP status & body without re-executing!
2. **Duplicate key with DIFFERENT payload hash:** Reject with `422`/`409` (`IDEMPOTENCY_KEY_PAYLOAD_MISMATCH`) so client bugs never silently return the wrong order!
3. **Two identical requests hit simultaneously while #1 is in-flight:** First insert acquires unique row lock (`status = 'IN_PROGRESS'`); second request sees conflict → returns `409 Conflict` with `Retry-After` (or waits briefly for completion).
</details>

<details>
<summary>🔴 Q15: Why shouldn't `/api/v1/health/live` ping PostgreSQL or Redis?</summary>

**Answer:** Orchestrators **kill and restart** containers when liveness fails. A brief 5-second DB failover would wipe out every healthy API container simultaneously, turning a minor hiccup into a full cascading outage. Put DB/Redis checks exclusively inside **`/api/v1/health/ready`** (returns `503` to pull pod from load-balancer rotation without restarting it!).
</details>

<details>
<summary>🔴 Q16: How do you safely solve a circular dependency between `OrdersService` and `PaymentsService` without `forwardRef()`?</summary>

**Answer:** `forwardRef()` hides design coupling. Clean fixes: (1) Emit an asynchronous domain event (`order.payment_requested` via EventEmitter or **Transactional Outbox**) so neither imports the other, (2) Extract shared orchestration into a third application use-case (`CheckoutUseCase`), or (3) Depend on an inverted abstract interface. Also remove barrel `index.ts` files that cause false circular imports!
</details>

<details>
<summary>🔴 Q17: Why did `rawBody: true` matter for Razorpay/Stripe webhooks in NestJS, and why does `Express` `trust proxy: true` create a security bug?</summary>

**Answer:** HMAC signatures sign the **exact raw bytes** received over HTTP; re-serializing `req.body` with `JSON.stringify` breaks valid signatures (`rawBody: true` preserves `req.rawBody` Buffer). Setting `trust proxy: true` blindly trusts *any* client-forged `X-Forwarded-For` header, letting attackers spoof IPs and bypass rate limiters — always set the **exact hop count** (e.g., `1` for one NGINX/ALB).
</details>

---

## ✅ Day 2 Mastery Checklist (Easy → Hard)
- [ ] `🟢 Easy:` NestJS modules/controllers/providers, Express middleware basics, HTTP methods & codes, DTOs & `401` vs `403`
- [ ] `🟡 Medium:` Full request lifecycle diagram, DI custom providers (`useFactory`/`useClass`), `ValidationPipe` options, Zod vs `class-validator`, cursor pagination, `@MessagePattern` vs `@EventPattern`
- [ ] `🔴 Hard:` Guards-before-Pipes trap, `Scope.REQUEST` bubbling + `nestjs-cls`, Stripe idempotency (all 3 edge cases!), `rawBody: true`, `trust proxy` hop count, `/live` vs `/ready`, DDD trade-offs, Result/Either pattern, circular dep elimination

[← 02 TypeScript & Node.js](02-typescript-and-nodejs.md) | [Next: 04 Databases & Caching →](04-databases-and-caching.md)

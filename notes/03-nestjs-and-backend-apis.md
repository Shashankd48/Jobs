[← 02 TypeScript & Node.js](02-typescript-and-nodejs.md) | [🏠 Master README](../README.md) | [Next: 04 Databases & Caching →](04-databases-and-caching.md)

# 03 — NestJS, Express & Backend API Engineering

> **Day 2 • ~4 hrs • Priority: CRITICAL (Your #1 Specialist Differentiator!)**  
> **CV Tie-In:** `NestJS`, `Express.js`, `RESTful APIs`, `Microservices`, `DDD`, `nestjs-cls`, `TypeORM`, `Mongoose`, `Zod`, `class-validator`, `Swagger/OpenAPI`, `CASL` — *Matchcare, MockHero, Edviro, Cordly.io*

---

## 1. Exact NestJS Request Lifecycle (Memorize This!)

```mermaid
flowchart LR
    Req["HTTP Request"] --> MW["1. Middleware\n(Global → Module)"]
    MW --> G["2. Guards\n(Auth / RBAC / CASL)"]
    G --> IB["3. Interceptors\n(Pre-handler RxJS)"]
    IB --> P["4. Pipes\n(Validation & Transform)"]
    P --> H["5. Controller\nHandler"]
    H --> IA["6. Interceptors\n(Post-handler RxJS)"]
    IA --> Res["HTTP Response"]
    H -. "throws" .-> EF["7. Exception Filters\n(Controller → Global)"]
```

### When to Use Each Building Block (Common Senior Question!)

| Layer | Has `ExecutionContext`? | Primary Job | Real CV Example |
| :--- | :---: | :--- | :--- |
| **Middleware** | No (raw `req, res, next`) | Ambient context, logging, header extraction, helmet/CORS | `ClsMiddleware` + `MultiTenancyRequestModifierMiddleware` (`Matchcare`) |
| **Guard** | **Yes** | Return `true`/`false` for Authentication & Authorization | `JwtAuthGuard`, `CaslPoliciesGuard` (`Matchcare`, `MockHero`) |
| **Interceptor** | **Yes** (+ RxJS `Observable`) | Response enveloping, timing/tracing, caching, timeout | `ResultInterceptor` (unwrapping `Result<T, E>`), Cache interceptor |
| **Pipe** | No (runs on args) | Schema validation & type coercion | `ValidationPipe({ whitelist: true, transform: true })`, `ZodValidationPipe` |
| **Exception Filter** | Yes (`ArgumentsHost`) | Map domain/HTTP errors to standardized JSON envelopes | Global error filter hiding stack traces in production |

> [!WARNING]
> **Critical Trap:** Do **not** assume NestJS Guards know about `ValidationPipe` DTO transformations—**Guards run BEFORE Pipes!** And Middleware cannot read route metadata via `Reflector` (only Guards, Interceptors, and Filters can!).

---

## 2. Dependency Injection (DI), Scopes & Performance Traps

NestJS uses **Inversion of Control (IoC)** via TypeScript metadata (`reflect-metadata`).

- **`Scope.DEFAULT` (Singleton — Recommended):** One shared instance per module/app. Zero per-request GC overhead.
- **`Scope.TRANSIENT`:** Brand-new instance injected into every consumer class.
- **`Scope.REQUEST`:** New instance created **for every incoming HTTP request** — AND **bubbles upward!** If Provider A is `REQUEST`-scoped and Service B injects A, and Controller C injects B, then **A, B, and C ALL become `REQUEST`-scoped**, multiplying allocations under high RPS!

> [!TIP]
> **Your Kill-Shot Senior Answer (`Matchcare`):**  
> *"In Matchcare, `TenantDataSourceProvider` resolves the tenant DB connection per request. To prevent `REQUEST` scope from cascading unnecessarily across singleton business services, we combine a **`DEFAULT`-scoped `TenantDataSourceManager`** (caching initialized `DataSource` pools by tenant DB key) with **`nestjs-cls` (`AsyncLocalStorage`)** so singleton services can resolve the active `companyId` ambiently with minimal GC pressure."*

### Circular Dependency (`forwardRef`) — Fix the Design First!
- Using `forwardRef(() => ServiceB)` works as a band-aid, **but signals tight coupling**.
- Better architectural fixes:
  1. Extract shared domain logic into a third service (`SharedService`).
  2. Decouple via domain events (`@nestjs/event-emitter` or Outbox).
  3. Invert dependency via abstract interface token (`@Inject(USER_REPO)`).

---

## 3. Clean Architecture & Domain-Driven Design (DDD) in NestJS

From your real **MockHero** & **Matchcare** architecture:

```text
src/domains/<bounded-context>/
├── domain/
│   ├── entities/          # Pure TypeScript domain logic (ZERO Nest/Mongoose/TypeORM imports!)
│   └── repositories/      # Abstract interfaces / Symbol injection tokens
├── application/
│   ├── dto/               # Input/Output validation DTOs (Zod / class-validator)
│   └── use-cases/         # Orchestrates business rules (depends on domain interfaces)
└── infrastructure/
    ├── database/
    │   ├── schemas/       # Mongoose schemas or TypeORM entities
    │   └── repositories/  # Concrete MongoRepository / TypeOrmRepository
    └── mappers/           # Pure DB Document ↔ Domain Entity translators
```

### Why This Matters in Interviews
- **Testability:** Unit test use-cases with in-memory repository fakes in milliseconds (no real MongoDB/MySQL needed!).
- **Portability:** Swap Mongoose → TypeORM or MySQL → MSSQL (`Matchcare`) by replacing only the `infrastructure/` layer.
- **No Framework Leak:** Domain invariants (e.g., *"cannot submit an exam after deadline"*) live inside pure entities, never duplicated across controllers.

---

## 4. `Zod` vs `class-validator` (`MockHero` & `Edviro` vs `Easework`)

| Aspect | `class-validator` + `class-transformer` | `Zod` |
| :--- | :--- | :--- |
| Runtime Style | Decorators on ES classes (`@IsEmail()`) | Functional composable schemas (`z.object({...})`) |
| Type Inference | Separate DTO class needed | **Single source of truth** (`z.infer<typeof Schema>`) |
| NestJS Integration | Built-in `ValidationPipe` + Swagger plugin | Custom `ZodValidationPipe` / `nestjs-zod` |
| AI / LLM Outputs | Awkward for dynamic JSON | **Industry standard** (`schema.safeParse(llmJson)`) |
| Performance / Tree-Shaking | Reflection metadata overhead | Lightweight, explicit, composable transforms |

```ts
// Reusable Zod Validation Pipe in NestJS
import { PipeTransform, BadRequestException } from '@nestjs/common';
import { ZodSchema } from 'zod';

export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodSchema) {}
  transform(value: unknown) {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        errors: parsed.error.flatten().fieldErrors,
      });
    }
    return parsed.data;
  }
}
```

---

## 5. Express.js Internals & How NestJS Wraps It
- Express middleware chain: `(req, res, next) => void`; error middleware has **4 arguments** `(err, req, res, next)`.
- NestJS uses `@nestjs/platform-express` by default (can swap to `@nestjs/platform-fastify` for ~2x raw JSON throughput using Fastify's `ajv` schema serialization).
- Always disable `x-powered-by`, apply `helmet()`, set request body size limits (`express.json({ limit: '1mb' })`), and parse cookies before CSRF/auth guards.

---

## 6. REST API Design Best Practices (Senior Checklist)

- **Resource-oriented nouns, pluralized:** `GET /api/v1/tenants/:id/orders` (not `/getTenantOrders`).
- **HTTP Method Semantics:**

| Method | Idempotent? | Safe? | Proper Status Codes |
| :--- | :---: | :---: | :--- |
| `GET` | Yes | Yes | `200 OK`, `304 Not Modified`, `404` |
| `POST` | **No** *(use `Idempotency-Key`!)* | No | `201 Created` (`Location` header), `202 Accepted` (async job) |
| `PUT` | Yes (full replace) | No | `200 OK`, `204 No Content` |
| `PATCH` | Usually *(watch `$inc`!)* | No | `200 OK`, `409 Conflict` |
| `DELETE` | Yes | No | `204 No Content`, `404` |

- **Critical Status Codes:** `400` Bad Request (malformed/validation), `401` Unauthorized (**unauthenticated**), `403` Forbidden (**authenticated, lacks permission**), `404` Not Found, `409` Conflict (duplicate key / version mismatch), `422` Unprocessable Entity, `429` Too Many Requests (`Retry-After`), `502`/`503`/`504` gateway/availability failures.
- **Versioning:** URI versioning (`/api/v1/...`) is clearest for public APIs & Swagger docs.
- **Pagination:**
  - **Offset (`?page=500&limit=20`):** Slow at high offsets (`OFFSET 10000` scans & discards 10k rows!) and skips/duplicates rows during live inserts.
  - **Cursor / Keyset (`?after=<id_or_ts>&limit=20`):** Uses index seek (`WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT 21`) → **O(log n)** at page 1 or page 10,000!
- **Consistent Error Envelope:** `{ error: { code: "INSUFFICIENT_BALANCE", message: "...", requestId: "...", details: [...] } }` — never leak raw SQL/stack traces!
- **Health Probes (Edviro Pattern):**
  - **`/api/v1/health/live`:** Is the Node process alive / event loop responsive? (Do **NOT** check DB here, or a brief DB blip triggers cascading pod restarts!)
  - **`/api/v1/health/ready`:** Are DB & Redis reachable and is app NOT shutting down? (Returns `503` so ALB/K8s stops routing new traffic here!)

---

## 7. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: In NestJS, what is the exact execution order of Middleware, Guards, Interceptors, Pipes, and Exception Filters?</summary>

**Answer:** `Middleware` → `Guards` → `Interceptors (before handler)` → `Pipes` → `Controller Handler` → `Interceptors (after handler)`. Any exception thrown in Guards/Interceptors/Pipes/Handler skips straight to `Exception Filters`. (Note: errors thrown in raw Middleware before NestJS executes only hit Express-level or global filters properly if handled via Nest's routing.)
</details>

<details>
<summary>❓ Q2: Why shouldn't `/health/live` query PostgreSQL/MongoDB?</summary>

**Answer:** A **liveness** probe tells Kubernetes/orchestrator whether to **kill and restart** the container. If MongoDB/RDS has a 5-second failover and `/live` fails, K8s kills all healthy API containers simultaneously, turning a minor hiccup into a total outage. Check DB/Redis only in the **readiness** probe (`/health/ready`), which simply removes the pod from load-balancer rotation until the dependency recovers.
</details>

<details>
<summary>❓ Q3: Explain `401 Unauthorized` vs `403 Forbidden` with a concrete example.</summary>

**Answer:** `401` means **who are you?** (missing, malformed, or expired JWT — client should refresh token or re-login). `403` means **I know who you are, but you cannot do this** (authenticated candidate trying to access another tenant's admin route blocked by CASL/RBAC). *(Tip: for cross-tenant resource IDs like `/dossiers/123`, returning `404` avoids leaking whether ID `123` even exists!)*
</details>

<details>
<summary>❓ Q4: What does `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` protect against?</summary>

**Answer:** **Mass-assignment attacks!** Without `whitelist: true`, a malicious client sending `{ "name": "Shashank", "role": "ADMIN", "isVerified": true }` could persist unintended properties directly if DTOs are spread into ORM `.create()`/`.update()`. `whitelist` strips unknown fields; `forbidNonWhitelisted` rejects the request with `400`.
</details>

<details>
<summary>❓ Q5: What happens to singleton performance if a deep helper provider uses `Scope.REQUEST`?</summary>

**Answer:** Request scope **bubbles upward** through the entire dependency graph—every service and controller injecting it becomes request-scoped, forcing NestJS to re-instantiate the subgraph on every HTTP request and increasing GC load. Prefer `DEFAULT` singletons + `AsyncLocalStorage` (`nestjs-cls`) for ambient request metadata.
</details>

<details>
<summary>❓ Q6: How do you handle breaking API changes for live mobile clients (like MockHero React Native)?</summary>

**Answer:** Never mutate existing `/api/v1` response fields destructively. Use **expand-and-contract**: add new optional fields first, introduce `/api/v2` only for breaking changes, return `Deprecation` / `Sunset` HTTP headers on old endpoints, monitor traffic metrics per version, and force-update mobile apps via minimum-version check only after adoption reaches safe threshold.
</details>

---

## ✅ Day 2 Checklist
- [ ] Can draw full NestJS request lifecycle from memory
- [ ] Can explain `REQUEST` scope bubbling & how `nestjs-cls` avoids it
- [ ] Can draw MockHero's 3-layer DDD folder structure (`domain`, `application`, `infrastructure`)
- [ ] Can write a `ZodValidationPipe` and contrast Zod vs `class-validator`
- [ ] Know REST idempotency, cursor vs offset pagination, and `/live` vs `/ready` probes

[← 02 TypeScript & Node.js](02-typescript-and-nodejs.md) | [Next: 04 Databases & Caching →](04-databases-and-caching.md)

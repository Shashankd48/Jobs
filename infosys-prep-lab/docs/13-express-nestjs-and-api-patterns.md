---
title: "Express.js, NestJS & API Architecture Mastery"
category: "Backend APIs"
priority: "CRITICAL"
readTime: "13 min"
labLink: "/code-vault"
tags: ["Express", "NestJS", "DI Scope", "REST", "GraphQL", "gRPC", "SSE", "WebSockets", "Versioning", "API Design"]
---

# Express.js, NestJS & API Architecture Mastery (7 YoE)

> **Open the Real Express Code:** Jump to `/code-vault` → `backend-lab/express/` for 6 complete, syntax-checked production Express files (`01-server-bootstrap-graceful.mjs` through `06-streaming-export-worker.mjs`).

## Express.js Production Edge Cases Interviewers Grill You On
1. **Express 4 vs Express 5 Async Error Handling:**
   - **Express 4:** `app.get('/x', async (req, res) => { throw new Error('boom'); })` causes an **unhandled promise rejection & hanging request**! You must wrap in `try/catch -> next(err)` or `express-async-errors`.
   - **Express 5:** Automatically forwards rejected async handlers/middleware straight to your 4-arg error handler `(err, req, res, next)`!
2. **Middleware Order Traps (Real Outages!):**
   - Mounting `express.json()` **before** `/webhooks` destroys the raw `Buffer` needed for Stripe/Razorpay HMAC verification! Mount `express.raw({ type: 'application/json' })` **first** on `/webhooks`.
   - Mounting the 4-argument error handler `(err, req, res, next)` **before** routes means route errors never reach it! Always register **last**.
   - Sending `res.json(...)` and *then* forgetting `return` → code continues and calls `res.status(500)...` → **`ERR_HTTP_HEADERS_SENT`** crash!
3. **`req.ip` Spoofing Behind ALB / Nginx:**
   - Without `app.set('trust proxy', 1)`, `req.ip` is always the ALB/Nginx private IP (`10.0.x.x`), so rate limiting **throttles ALL users together as one IP**!
   - With `app.set('trust proxy', true)` (blind trust!), an attacker spoofs `X-Forwarded-For: 1.2.3.4` to **bypass rate limits completely**! Always set the **exact hop count** (`1` for ALB, `2` for CloudFront → ALB) or trusted CIDR list!
4. **Sync Response Leaks & Event Loop Stalls:**
   - `res.sendFile` / `res.download` without validating resolved path → **Path Traversal (`../../etc/passwd`)**! Always check `resolved.startsWith(allowedRoot + path.sep)`.
   - Giant `express.json({ limit: '50mb' })` lets 10 concurrent attackers freeze V8 JSON parsing and OOM the pod! Keep default `1mb` and stream/S3-presign large uploads.

## NestJS Internals & Hidden Traps (Bonus for TS/Nest Shops)
1. **Exact Request Lifecycle Order:**
   ```text
   Middleware → Guards (Auth/CASL) → Interceptors (before) → Pipes (Zod/Validation)
              → Controller / Service → Interceptors (after) → Exception Filters
   ```
   - *Trap:* Throwing inside **Middleware** skips Interceptors! Checking auth inside an **Interceptor** runs *after* Guards.
2. **The `Scope.REQUEST` Contagion Trap (Huge Performance Bug!):**
   - Marking **one** repository/service as `Scope.REQUEST` causes NestJS to re-instantiate the **entire dependency chain up to the Controller on every single HTTP request** — spiking GC and killing throughput!
   - **Fix:** Keep providers `DEFAULT` (singleton) and pass per-request tenant/trace context via **`AsyncLocalStorage` (`nestjs-cls`)**!
3. **Circular Dependencies (`forwardRef`):**
   - Symptom of blurry domain boundaries. Extract shared domain events or a mediator service instead of littering `forwardRef()`.

## REST vs GraphQL vs gRPC vs WebSockets vs SSE

| Protocol | Transport | Best For | Biggest Production Trap |
| :--- | :--- | :--- | :--- |
| **REST (JSON/HTTP)** | HTTP/1.1–3 | Public APIs, CRUD, CDN-cacheable GETs, webhooks | Over/under-fetching, chatty mobile screens |
| **GraphQL** | HTTP POST | Complex UI-driven client graphs, BFF aggregating N services | **N+1** (use DataLoader!), query-depth DoS, hard HTTP caching |
| **gRPC (Protobuf)** | HTTP/2 binary | Low-latency internal microservice-to-microservice + streaming | Browser needs gRPC-Web proxy; **ALB/K8s L4 LB pins 1 HTTP/2 conn** unless L7 aware! |
| **SSE (Server-Sent Events)** | HTTP unidirectional | **AI/LLM token streaming**, live dashboards, notifications | Nginx `proxy_buffering on` freezes stream; `EventSource` only does `GET` (use `fetch` stream for `POST`!) |
| **WebSockets (Socket.IO)** | Full-duplex TCP | Chat, trading orderbooks, collaborative editing | Stateful conn breaks horizontal scale without **Redis Adapter + Sticky Sessions** (for polling handshake)! |

## API Versioning, Deprecation & Backward Compatibility
- **URL (`/v1/...`)** or **Header (`API-Version: 2026-12-01`)** (Stripe style!).
- **Additive changes are non-breaking:** adding optional fields, new endpoints, new enum values (warn clients to handle unknown enums!).
- **Breaking changes require new version + Sunset policy:** rename/remove field, tighten required validation, change field type or error semantics. Emit `Deprecation` & `Sunset` HTTP headers + track caller version metrics before turning off `v1`!
- **Contract Testing (Pact / OpenAPI diff in CI):** Stops backend PRs from silently breaking mobile/Next.js consumers!

<details>
<summary>Q: Why did setting `app.set('trust proxy', true)` break your Express rate limiter security?</summary>

**Answer:** `trust proxy: true` blindly trusts the leftmost IP inside the `X-Forwarded-For` header, which **any client can spoof** (`curl -H "X-Forwarded-For: 9.9.9.9"`). An attacker rotates that header on every request to bypass IP-based rate limits and poison audit logs. Set the exact hop count (e.g., `1` behind a single ALB/Nginx) or explicit trusted proxy CIDRs.
</details>

<details>
<summary>Q: In Express 4, why does an `async` route throwing `new Error('DB down')` hang the client instead of returning 500?</summary>

**Answer:** Express 4 does not catch rejected Promises returned by route handlers, so `next(err)` is never invoked and the response stays open until proxy timeout (`504`). Wrap async handlers with a helper `(fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)` or upgrade to **Express 5**.
</details>

<details>
<summary>Q: In NestJS, one developer added `@Injectable({ scope: Scope.REQUEST })` to a TenantService and latency tripled. Why?</summary>

**Answer:** `Scope.REQUEST` **bubbles upward** — every singleton controller and service injecting that provider becomes request-scoped too, forcing full DI graph instantiation and garbage collection on *every single HTTP request*. Fix: keep providers singleton (`Scope.DEFAULT`) and store tenant/user/trace context in `AsyncLocalStorage` (e.g., `nestjs-cls`).
</details>

[← 05 Real-Time & Async](05-realtime-async-and-integrations.md) | [🏠 Master README](../README.md) | [Next: 07 Security Protocols →](07-security-protocols-and-auth.md)

# 06 — System Design & Enterprise Architecture

> **Day 4 (PM) – Day 5 (AM) • ~5 hrs • Priority: CRITICAL (The #1 Round That Decides Senior vs Mid-Level Offers!)**  
> **CV Tie-In:** `Multi-Tenant SaaS (DB-per-Tenant)`, `Microservices`, `DDD`, `Transactional Outbox`, `Unit of Work`, `Distributed Systems`, `High Availability`, `Scalability` — *Matchcare, Cordly.io, MockHero, Edviro*

---

## 1. Your 5-Step System Design Interview Framework (45 Mins)

Never jump straight into drawing databases! Run this exact structure:
1. **Requirements & Clarifications (5 min):** Functional (top 4–5 flows) + Non-Functional (read/write ratio, latency p95, consistency vs availability, multi-tenancy, compliance).
2. **Back-of-the-Envelope Estimations (4 min):** DAU → avg RPS → peak RPS (`~3–5×` avg) → storage/year → cache RAM.
   - *Quick math:* `1 day = 86,400 s ≈ 10^5 s`. `1M requests/day ≈ 12 RPS avg, ~50 RPS peak`.
3. **High-Level Design & API Contract (10 min):** Draw Client → CDN/WAF → Load Balancer → Services → DB/Cache/Queue. Define 3–4 core APIs & data schema.
4. **Deep Dives & Failure Scenarios (20 min):** Bottlenecks, hotspots, partitioning/sharding, caching & invalidation, idempotency, outbox, scaling WebSockets, retry/DLQ, disaster recovery.
5. **Observability, Security & Trade-offs (6 min):** Explicitly state what you *traded off* (e.g., *"Chose eventual consistency on analytics to keep checkout p95 < 150ms"*).

---

## 2. Distributed Systems Core Theorems & Building Blocks

- **CAP Theorem (during a Network Partition `P`, pick `C` or `A`):**
  - **CP (Consistency over Availability):** Reject writes/reads if quorum unreachable — *financial balances, order execution (`Cordly.io`), inventory deduction*.
  - **AP (Availability over Consistency):** Serve potentially stale data and converge later — *social feeds, read-heavy catalogs, caching*.
- **Load Balancing Algorithms:** Round Robin, Weighted Round Robin, Least Connections (best for variable/long API requests), Consistent Hashing (best for sticky cache/sharding minimizing key reshuffles when a node joins/leaves!).
- **Database Scaling Ladder (in exact cost/complexity order!):**
  1. Indexes & query optimization (`EXPLAIN ANALYZE`)
  2. Caching (L1 LRU + L2 Redis)
  3. Vertical scaling (bigger RDS instance)
  4. **Read Replicas** (route `SELECT` analytics to replicas — watch **replication lag** for read-after-write!)
  5. Table Partitioning (e.g., monthly partitions on orders/audit logs)
  6. Horizontal Sharding (by `tenant_id` or `user_id` — last resort due to cross-shard join/transaction pain!)
- **Circuit Breaker States:** `CLOSED` (normal) → failure threshold crossed → `OPEN` (fail fast, protect downstream!) → cooldown timer → `HALF-OPEN` (allow probe requests; succeed → `CLOSED`, fail → `OPEN`).

---

## 3. Multi-Tenancy Architecture Comparison (Your Signature Topic — `Matchcare`!)

| Strategy | Isolation | Cost per Tenant | Schema Migrations | Noisy Neighbor Risk | Best For |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Shared DB + Shared Schema (`tenant_id` col + PG RLS)** | Logical (lowest) | Lowest | Easy (1 DB) | High | B2C / SMB SaaS with 10,000+ tiny tenants |
| **Shared DB + Separate Schema** | Medium | Low–Medium | Moderate (per schema) | Medium | Mid-size SaaS (50–500 tenants) |
| **Database-per-Tenant (`Matchcare`)** | **Physical (Highest / GDPR)** | Highest | **Hard (batched CLI runner!)** | Low (can move hot tenant to dedicated server!) | **Regulated healthcare, government, enterprise B2B!** |

### Matchcare 3-Tier Database-per-Tenant Blueprint

```mermaid
flowchart TB
    JWT["Incoming JWT\n(currentCompany, roleId)"] --> MW["CLS + Multi-Tenancy\nMiddleware"]
    MW --> Mgr["TenantDataSourceManager\n(Bounded Pool Map)"]
    Mgr --> M[("MASTER_DB\n(Auth, Companies,\nTenant Routing, Licenses)")]
    Mgr --> C[("CONTENT_DB\n(Shared Templates,\nQuestionnaires, Taxonomies)")]
    Mgr --> T1[("TENANT_DB: Org A")]
    Mgr --> T2[("TENANT_DB: Org B")]
    Mgr --> T3[("TENANT_DB: Org N")]
```

**Trade-offs to proactively explain in interviews (shows true Architect maturity!):**
1. **Connection Pool Explosion:** 500 tenants × 10 pooled connections = 5,000 DB connections! **Mitigations:** lazy initialization on first request, LRU eviction of idle `DataSource` pools, small pool max (`2–5`) per tenant, or **PgBouncer / ProxySQL**.
2. **Migration Orchestration:** Running schema migrations across N tenant DBs requires a **batched CLI runner** (e.g., `migrate:batched5`, `--onErrorAbort`, idempotent tracking table, automatic rollback/alerts on partial failure!).
3. **Cross-Tenant Reporting:** Can't SQL `JOIN` across tenant DBs → feed anonymized aggregates into a central warehouse / analytics DB via async events.

---

## 4. Transactional Outbox Pattern & Unit of Work (`Matchcare`)

**The Dual-Write Bug:**
```ts
// ❌ BROKEN: If app crashes or SQS is down AFTER DB commit, the event is LOST forever!
// Or if publish runs BEFORE DB commit and DB rolls back, downstream sees a GHOST event!
await db.orders.insert(order);
await sqs.sendMessage({ event: 'ORDER_CREATED', orderId: order.id });
```

**The Transactional Outbox Solution:**

```mermaid
sequenceDiagram
    participant API as NestJS Service
    participant DB as SQL Database (ACID)
    participant Relay as Outbox Worker / CDC
    participant Broker as SQS / SNS / Kafka
    participant Sub as Idempotent Consumer

    API->>DB: BEGIN TRANSACTION
    API->>DB: INSERT INTO orders (...)
    API->>DB: INSERT INTO outbox_events (id, payload, status='PENDING')
    API->>DB: COMMIT (Atomic!)
    Relay->>DB: Poll PENDING (FOR UPDATE SKIP LOCKED) or Debezium CDC
    Relay->>Broker: Publish event (messageId = outbox.id)
    Relay->>DB: UPDATE outbox_events SET status='PUBLISHED'
    Broker->>Sub: Deliver (at-least-once)
    Sub->>Sub: Dedupe by event_id (UNIQUE) & process!
```

> [!TIP]
> **Bonus Senior Phrase:** *"When multiple Outbox relay workers poll in parallel, we use **`SELECT ... FROM outbox_events WHERE status = 'PENDING' ORDER BY created_at LIMIT 50 FOR UPDATE SKIP LOCKED`** so two workers never grab the same row simultaneously!"*

---

## 5. Modular Monolith vs Microservices (`Matchcare` & `MockHero` vs Split Workers)

- **Start with a Well-Bounded Modular Monolith** (DDD bounded contexts like `MockHero` & `Matchcare`) when team size < 20–30 engineers: single deployment, local ACID transactions, zero distributed tracing tax, easy refactoring.
- **Extract a Microservice (or Worker!) ONLY when you hit a real driver:**
  1. Independent scaling / resource profile (e.g., `Edviro` heavy PDF/CSV `start:worker` service!).
  2. Strict fault/security isolation (e.g., `Cordly.io` exchange-key vault / order execution).
  3. Separate team ownership / release cadence.
- **Avoid the "Distributed Monolith" trap:** If Service A + Service B must always deploy together and synchronously call each other 5 times per request, they should still be one module!

---

## 6. Five High-Frequency Whiteboard Designs (Rapid Blueprints)

### Design A: Distributed API Rate Limiter
- **Algorithm Choice:**
  - *Fixed Window:* Simple, but allows `2×` burst at window boundary.
  - *Sliding Window Counter / Log:* Smooth, fair; Redis Sorted Set (`ZREMRANGEBYSCORE` + `ZCARD` + `ZADD`) or weighted counter.
  - *Token Bucket:* Best for allowing short bursts while enforcing sustained rate (used by AWS/Stripe/Binance!).
- **Implementation:** Execute check-and-decrement inside a **Redis Lua script** so `GET` + `DECR` is **100% atomic** across all API pods! Fail-open (or local fallback) if Redis briefly drops depending on endpoint sensitivity.

### Design B: Multi-Tenant Webhook & Notification Platform
- **Ingestion API** → verify HMAC / tenant quotas → persist event + Outbox row → **SNS/SQS** partitioned queues (separate high-priority OTP vs bulk marketing!) → **Worker Pool** with per-tenant fair queuing (prevents noisy neighbor!), retry backoff + jitter → **DLQ** + delivery audit log.

### Design C: High-Throughput Exam & Leaderboard Platform (`MockHero`)
- **Exam Start:** Snapshot question set into immutable attempt document/JSON in Redis/CDN (zero hot-row contention on question bank!).
- **Auto-Save Answers:** Client batches diffs every 10–15s (`PATCH /attempts/:id/answers`) + Redis write buffer flushed asynchronously.
- **Submission:** Idempotent submit transition (`IN_PROGRESS → SUBMITTED`), grade via worker, update **Redis Sorted Set (`ZADD leaderboard score userId`)** for **O(log n)** top-K & rank (`ZREVRANK`)!

### Design D: Automated Crypto Trading Signal & Execution Engine (`Cordly.io`)
- Exchange WS Ingestion → Redis latest prices → Strategy Evaluator Worker → **Idempotent Order Intent (`orders` DB + Outbox + deterministic `clientOrderId`)** → Rate-Limited Exchange Execution Adapter (per-exchange Token Bucket + Circuit Breaker) → Fill stream updates ledger (`PostgreSQL NUMERIC`) → **Socket.IO + Telegram Alerts**.

### Design E: Legacy Monolith Strangler Fig Migration (`Edviro`)
- Place Reverse Proxy / API Gateway (NGINX / ALB path rules) in front → migrate **one bounded context at a time** (low-risk read domains first) → shadow-test / dual-verify parity → cut traffic progressively (10% → 50% → 100%) → decommission old routes cleanly with rollback switch intact!

---

## 7. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: In Matchcare's Database-per-Tenant design, how do you onboard a new tenant without restarting the NestJS server?</summary>

**Answer:** Insert tenant record + encrypted DB credentials into `MASTER_DB`, trigger a provisioning job that creates the new `TENANT_DB` and runs all tenant migrations to HEAD, then lazily initialize its TypeORM `DataSource` inside `TenantDataSourceManager` on its first authenticated request (using an in-flight Promise map lock so two simultaneous first requests don't create duplicate pools!).
</details>

<details>
<summary>❓ Q2: Why does the Transactional Outbox still require idempotent consumers?</summary>

**Answer:** Because the Outbox guarantees **at-least-once** delivery, NOT exactly-once. If the relay worker publishes the event to SQS and crashes *before* marking `status = 'PUBLISHED'`, it will republish the same event on restart. Consumers must deduplicate by `event_id`.
</details>

<details>
<summary>❓ Q3: Why use a Redis Lua script for a distributed Token Bucket rate limiter?</summary>

**Answer:** Without Lua, doing `GET tokens` → compute refill in Node → `SET tokens` across 2 concurrent API pods creates a classic **read-modify-write race condition**, letting users exceed their limit. Redis executes a Lua script **atomically** in a single step on its main thread with one network round-trip.
</details>

<details>
<summary>❓ Q4: What is "Read-After-Write" consistency and how do you solve it when using PostgreSQL Read Replicas?</summary>

**Answer:** A user edits their profile (writes to Primary), refreshes immediately, and hits a Read Replica lagging 200ms behind—seeing old data! Fixes: (1) Pin reads for the acting user to Primary for a short window (e.g., 2–5s flag in Redis/cookie), (2) Always serve user's own mutable settings from Primary while serving heavy dashboards/reports from Replicas.
</details>

<details>
<summary>❓ Q5: Compare Consistent Hashing vs simple `hash(key) % N` when scaling caches or shards from 3 nodes to 4 nodes.</summary>

**Answer:** With `hash(key) % N`, changing `N` from 3 to 4 remaps **~75% of all keys**, triggering a massive cache miss storm! With **Consistent Hashing** (hash ring + virtual nodes), adding a 4th node only remaps **`~1/N` (25%)** of keys, keeping cache hit ratio high.
</details>

<details>
<summary>❓ Q6: Explain how `FOR UPDATE SKIP LOCKED` improves job polling in PostgreSQL/MySQL.</summary>

**Answer:** Instead of Worker B blocking/waiting on rows currently locked by Worker A, `SKIP LOCKED` lets Worker B immediately skip locked rows and grab the next 50 unlocked `PENDING` rows—enabling lock-free horizontal worker scaling safely inside SQL.
</details>

---

## ✅ Day 4 PM – Day 5 AM Checklist
- [ ] Can run the 5-step System Design framework in 45 mins cleanly
- [ ] Can compare 3 multi-tenancy strategies & defend Matchcare's DB-per-Tenant trade-offs
- [ ] Can draw Transactional Outbox + `FOR UPDATE SKIP LOCKED` + Idempotent Consumer
- [ ] Know CAP theorem, Database Scaling Ladder, Circuit Breaker, & Consistent Hashing
- [ ] Can sketch all 5 blueprints (Rate Limiter, Webhooks, Leaderboard, Cordly Trading, Strangler Fig)

[← 05 Real-Time & Async](05-realtime-async-and-integrations.md) | [Next: 07 Security Protocols →](07-security-protocols-and-auth.md)

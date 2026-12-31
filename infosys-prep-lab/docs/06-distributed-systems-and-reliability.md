---
title: "Distributed Systems, Reliability & Messaging"
category: "Architecture"
priority: "CRITICAL"
readTime: "14 min"
labLink: "/labs/distributed"
tags: ["Outbox", "Saga", "Idempotency", "SQS", "Kafka", "DLQ", "Circuit Breaker", "Rate Limiter", "CAP"]
---

# Distributed Systems, Reliability & Async Messaging

## The Dual-Write Bug & Transactional Outbox Pattern
**Problem:** You update PostgreSQL *and* publish an event to SQS/Kafka inside `POST /orders`.
- Crash *between* DB commit and Kafka publish → **order saved, email/inventory event LOST forever!**
- Publish *before* DB commit, then DB rolls back → **ghost event dispatched for non-existent order!**

**Solution — Transactional Outbox (Matchcare pattern!):**
1. Inside ONE local DB transaction: `INSERT INTO orders ...` AND `INSERT INTO outbox_events (...) VALUES ('PENDING', ...)`.
2. Background relay worker claims batches using **`SELECT ... FOR UPDATE SKIP LOCKED`** (safe across 10 horizontal pods!) → publishes to SQS/Kafka → marks `PUBLISHED`.
3. Alternative at massive scale: **CDC (Debezium)** tailing Postgres WAL directly into Kafka (zero polling overhead!).
4. **Result:** Guaranteed **at-least-once delivery** — which means **every consumer MUST be idempotent!**

## Exactly-Once Delivery Is a Myth — Build Idempotent Consumers Instead
Store processed `event_id` (or `idempotency_key`) inside a **UNIQUE-constrained DB table** inside the same transaction as the side effect:
```sql
INSERT INTO processed_events (event_id) VALUES ($1) ON CONFLICT DO NOTHING;
-- Only execute business side effect if rowCount === 1!
```
For external side effects (Stripe charge, Binance trade in `Cordly.io`), pass a deterministic **`clientOrderId` / `Idempotency-Key`** and reconcile via `GET` before blindly retrying a timed-out `POST`!

## Saga Pattern (Distributed Transactions Without 2PC)
Never use blocking Two-Phase Commit (2PC) across microservices! Use **Sagas** with **compensating actions**:
- **Choreography (events):** `OrderCreated → PaymentCharged → InventoryReserved → Confirmed`. If `InventoryFailed`, emit `RefundPayment` + `CancelOrder`. Simple for 2–3 steps; **hard to trace/debug at 8+ steps (spaghetti events!).**
- **Orchestration (AWS Step Functions / Temporal):** Central state machine explicitly calls services and triggers compensating rollbacks. Easy to visualize, audit, timeout, and retry!
- **Crucial Edge Case — Compensating action fails:** Retry infinitely with backoff + alert humans + DLQ; design compensations to be **idempotent & semantic** (refund = new ledger entry, never `DELETE`!).

## SQS vs SNS vs Kafka vs RabbitMQ

| Tool | Model | Ordering | Replay | Best Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **SQS** | Managed Pull Queue | Standard: best-effort; FIFO: per `MessageGroupId` | No (delete after ACK) | Async background jobs, decoupling microservices, zero ops |
| **SNS** | Managed Pub/Sub Fan-out | Best-effort (FIFO topic option) | No | Fan-out 1 event to N SQS queues/Lambdas/webhooks (`SNS -> SQS` pattern!) |
| **Kafka** | Distributed Append-Only Log | Strict per **partition** | **Yes** (offset retention!) | Event streaming, analytics, audit log, multi-consumer independent replay |
| **BullMQ (Redis)** | Job Queue | Priority/delayed jobs | Limited | Node.js rich retries/cron/rate-limited jobs — **keep on `noeviction` AOF Redis!** |

### SQS Production Checklist (Every Interviewer Checks These!)
- **`VisibilityTimeout` ≥ 6× consumer p99 processing time** (otherwise a slow message becomes visible again and two workers process it simultaneously!).
- **Long polling (`WaitTimeSeconds = 20`)** to eliminate empty receive costs.
- **Dead Letter Queue (DLQ)** with `maxReceiveCount = 3–5` + **CloudWatch Alarm** when DLQ depth > 0 + replay runbook!
- **Poison pill isolation:** Validate payload schema up front; send permanent validation errors directly to DLQ instead of burning retries.

## Resilience Patterns (Stop Cascading Failures!)
1. **Timeouts Everywhere:** Outgoing HTTP/DB/Redis calls must *always* have tight timeouts (`connect` + `read`) — no hanging sockets starving event loop/pools!
2. **Retries with Exponential Backoff + Full Jitter:**
   `delay = Math.random() * Math.min(maxDelay, base * 2 ** attempt)`
   - **Why jitter?** Without jitter, 1,000 clients retry in synchronized waves and DDoS the recovering DB ("retry storm")!
   - **Only retry transient errors** (`429`, `502`, `503`, `504`, `ECONNRESET`), **never `400`/`401`/`403`/`404`!**
   - **Respect `Retry-After` header** and enforce a **retry budget** (e.g., max 10% retries of total traffic).
3. **Circuit Breaker (`Closed → Open → Half-Open`):** Trips when error rate/timeouts spike → fails fast or serves degraded fallback (L1 cache) so failing downstream gets breathing room to recover!
4. **Bulkhead Isolation:** Separate DB pools / worker queues / HTTP agents per tenant or critical path so a slow PDF export never starves `POST /checkout`!
5. **Load Shedding:** Return `503` (with `Retry-After`) early when queue depth or event-loop lag crosses threshold instead of timing out 100% of users.

## CAP & PACELC (Plain English, 20-Second Answer)
During a network **P**artition, you MUST choose **C**onsistency (reject writes/reads to avoid stale/divergent data — e.g., payments, seat booking) or **A**vailability (accept requests and reconcile later — e.g., social likes, cart viewing). **PACELC** adds: **E**lse (normal operation with no partition), choose **L**atency vs **C**onsistency (e.g., async read replicas trade consistency for lower latency!).

## Rate Limiting Algorithms
- **Fixed Window:** Simple (`INCR` + `EXPIRE`), **BUG: allows 2× burst across window edge!**
- **Sliding Window Log:** Exact (Redis `ZSET`), high RAM at 100k RPS.
- **Sliding Window Counter:** Hybrid approximate weighted average — tiny RAM, smooth!
- **Token Bucket:** Industry favorite (AWS API Gateway, Stripe) — allows controlled bursts while enforcing sustained average rate.
- **Leaky Bucket:** Constant smooth output rate (great for smoothing downstream exchange APIs like Binance/KuCoin!).

<details>
<summary>Q: Your SQS queue has 50,000 messages stuck and workers are at 100% CPU, yet business metrics aren't moving. Why?</summary>

**Answer:** Classic **poison-pill or duplicate-processing loop**! Check: (1) is `VisibilityTimeout` shorter than actual processing time (causing constant redelivery before `DeleteMessage`)? (2) Are messages failing silently and returning to queue without DLQ? (3) Check DLQ depth, oldest message age (`ApproximateAgeOfOldestMessage`), and consumer error rate.
</details>

<details>
<summary>Q: How would you prevent a single noisy enterprise tenant from starving all other tenants in a shared queue?</summary>

**Answer:** **Shuffle sharding / per-tenant fairness!** Either dedicated high-tier queues for enterprise tenants, weighted round-robin consumption across per-tenant sub-queues, or per-tenant concurrency caps / rate limits at enqueue time (`Bulkhead` pattern).
</details>

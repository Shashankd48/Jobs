---
title: "25 Rapid-Fire Senior Scenarios & 4 System Designs"
category: "System Design"
priority: "CRITICAL"
readTime: "15 min"
labLink: "/scenarios"
tags: ["System Design", "BookMyShow", "Flash Sale", "Webhooks", "Enterprise RAG", "Rapid Fire"]
---

# Rapid-Fire Senior Scenarios & 4 Classic System Designs

## 4 Whiteboard System Designs (15-Minute Interview Blueprint)

### Design 1: BookMyShow / IRCTC Ticket Booking System
- **Scale:** 1M concurrent viewers on a concert drop, 50,000 seats, strong consistency (ZERO double-booking!).
- **Architecture:**
  1. **Edge & Static:** CDN caches event metadata & seat-map UI (poll/SSE delta updates every 2–3s!).
  2. **Virtual Waiting Room:** Redis/SQS token queue admits e.g. 2,000 users/min into checkout so origin never melts.
  3. **Seat Hold Service (Node.js + Postgres):** Atomic conditional `UPDATE event_seats SET status='HELD', hold_expires=now()+'10m' WHERE status='AVAILABLE' OR (status='HELD' AND hold_expires<now())` + `UNIQUE(event_id, seat_no)`.
  4. **Payment Service:** Razorpay/Stripe with 8-min expiry (< 10-min DB hold!) + `Idempotency-Key` + HMAC webhook verification → atomic confirm or **auto-refund** if seat expired.
  5. **Outbox + SQS + Workers:** Ticket PDF generation (S3 presigned URL), email/SMS/WhatsApp notification.
- **Killer edge case:** Celebrity drop on 1 hot event row → shard seat inventory by `section_id`, rate-limit per user/device, block bots via WAF/Turnstile!

### Design 2: Flash Sale E-Commerce (100 Items, 500k Buyers in 10 Seconds)
- CDN caches product page + **Redis Lua atomic pre-decrement** (`infra/redis/atomic-stock.lua`) sheds 499,900 requests in <1ms!
- Winners get a signed short-lived **reservation token** → pushed to **SQS** → Order Workers perform authoritative **Postgres atomic `UPDATE ... WHERE stock >= qty` + `CHECK (stock >= 0)`** → payment → Outbox!
- **Key edge case:** Redis node crashes mid-sale → rebuild remaining stock count from Postgres source-of-truth (`actual_stock - active_reservations`), never trust Redis as permanent ledger!

### Design 3: Multi-Tenant SaaS Webhook Delivery Platform
- Tenants register HTTPS endpoints + secret key.
- **Architecture:** Core events land in Outbox → Kafka/SQS → Dispatcher Workers sign payload with HMAC-SHA256 + timestamp (`X-Signature`) → POST with **5s timeout**, **SSRF IP-block filter**, **per-tenant bulkhead/concurrency cap**, exponential retry schedule (1m, 5m, 30m, 2h, 24h) → DLQ + delivery log UI + manual "Replay" button!
- Auto-circuit-break endpoints failing continuously for 24h (email tenant + pause delivery!).

### Design 4: Enterprise AI Knowledge Assistant (RAG on AWS)
- Multi-tenant docs (PDF/DOCX/Confluence) uploaded to S3 → EventBridge → SQS → ECS ingestion worker (extract + PII scrub + semantic chunk + embed via Bedrock Titan) → **Aurora PostgreSQL `pgvector` (HNSW)** + BM25 + `tenant_id` & `acl_role` metadata.
- Online Node.js API: JWT + ACL filter → Input Guardrail (Bedrock Guardrails + injection regex) → Redis semantic cache → Hybrid Search (RRF) + Reranker → Bedrock Claude streaming over SSE (`proxy_buffering off`) → citation logging + token/cost meter + abort on disconnect!

## 10 Extra High-Yield "What Do You Do When..." Questions
1. **CPU suddenly spikes to 100% on Node.js API with low RPS:** Suspect sync blocking loop, ReDoS regex, giant `JSON.parse`, or GC thrashing (`heap` near `max-old-space-size`). Grab `--prof` / clinic.js / flamegraph on canary + inspect `monitorEventLoopDelay`.
2. **DB CPU spikes to 100% after a normal deploy:** Check `pg_stat_statements` for a newly missing index / N+1 / ORM eager-load regression / `Seq Scan`, verify `pg_stat_activity` locks, check connection spike, roll back deploy or add `CREATE INDEX CONCURRENTLY`!
3. **API latency p99 jumps from 80ms to 4s, p50 stays 50ms:** Classic **tail latency** — GC pauses, connection pool queueing, 1 hot DB shard, slow downstream 3rd-party call without hedging/timeout, or **1 noisy tenant**!
4. **Memory grows slowly over 3 days then pod `OOMKilled`:** Take 2 heap snapshots hours apart, compare retaining trees, check unbounded `Map`/cache/EventEmitter listeners/per-tenant TypeORM `DataSource` pool map/non-`pipeline` streams!
5. **Payment webhook succeeded at Razorpay, user says order still "Pending":** Check webhook logs (HMAC mismatch from parsed body instead of raw body? 500 timeout?), inspect DLQ, run **idempotent reconciliation cron** that polls gateway status for orders `PENDING > 5 min`!
6. **Two identical emails/charges sent to a customer:** Check non-idempotent queue consumer (`VisibilityTimeout` too low causing redelivery) or missing `UNIQUE(idempotency_key)` + retry on `POST` timeout!
7. **Users randomly logged out after deploying a second backend instance:** In-memory sessions or local JWT secret mismatch or sticky sessions missing for Socket.IO! Move sessions/adapter to Redis + shared KMS/Secrets Manager key!
8. **Socket.IO users on Server A don't see messages sent from Server B:** Add `@socket.io/redis-adapter` + ALB sticky sessions (for HTTP long-polling handshake) or force WebSocket-only transport with token auth!
9. **Deployment migration locked the `users` table and froze prod for 10 min:** Non-concurrent index or `ALTER TABLE ... ADD COLUMN ...` waiting behind a long query (blocking all subsequent reads in Postgres lock queue!). Always set `lock_timeout = '2s'`, use `CONCURRENTLY` and Expand & Contract!
10. **LLM spend suddenly jumped 10× overnight:** Check runaway agent loop (missing `maxSteps`/budget cap!), bot hammering unauthenticated AI endpoint (missing rate limit + Turnstile!), massive unchunked doc dumped into context, or missing semantic/prompt caching!

<details>
<summary>Final 2-Minute Checklist Before Any Senior / Lead Interview (7 YoE)</summary>

1. Keep your **60-second intro** sharp: *"Senior Backend Engineer & Tech Lead with 7 years of experience in Node.js/NestJS/TS, distributed SaaS platforms, SQL/NoSQL/Redis, and AWS/Azure — owning architecture, reliability, team mentorship (4–6 devs), and production AI-first integrations (RAG, MCP, structured outputs, guardrails)."*
2. Always answer scenarios using **C-A-E-O** (Classify → Immediate Fix → Edge Cases & Trade-Offs → Observability & Prevention).
3. Signal **7-YoE judgment**: state the simpler option you considered, name the failure mode + cost/FinOps impact, and mention observability/rollback before jumping into code.
4. Have **2 sharp reverse-interview questions** ready: *"What are the biggest reliability or scaling bottlenecks your backend faces in the next 6 months?"* and *"Which AI-first workflows are already in production vs exploratory (RAG, agentic automation, evals, Bedrock/LLM observability)?"*
</details>

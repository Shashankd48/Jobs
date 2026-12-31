[← 04 Databases & Caching](04-databases-and-caching.md) | [🏠 Master README](../README.md) | [Next: 06 System Design →](06-system-design-and-architecture.md)

# 05 — Real-Time Systems, Async Queues & External Integrations

> **Day 4 (Morning) • ~2 hrs • Priority: HIGH**  
> **CV Tie-In:** `Socket.IO`, `Event-Driven Systems`, `AWS SQS/SNS/Lambda`, `Binance API`, `KuCoin API`, `Telegram API`, `Razorpay` — *Cordly.io, Edviro, Matchcare*

---

## 1. Real-Time Transport Options (Know When to Pick Each!)

| Protocol | Direction | Underlying | Best Use Case |
| :--- | :--- | :--- | :--- |
| **Short Polling** | Client pulls repeatedly | HTTP | Rarely ideal; simple status check every 10–30s |
| **Long Polling** | Client holds HTTP open | HTTP | Fallback for restricted corporate firewalls |
| **SSE (Server-Sent Events)** | **Server → Client only** | HTTP (`text/event-stream`) | Live LLM token streaming, stock tickers, one-way notifications *(auto-reconnect + works over HTTP/2!)* |
| **WebSockets / Socket.IO** | **Full-Duplex Bidirectional** | TCP upgrade (`ws://`/`wss://`) | Chat, live trading terminals (`Cordly.io`), collaborative UI, rooms & acknowledgments |

---

## 2. Scaling Socket.IO Horizontally (Classic Senior Question!)

A single Node.js instance hits limits on RAM/file descriptors/CPU. When you scale to **3+ NestJS WebSocket pods** behind an AWS ALB:
1. **Problem 1 — Handshake Failure:** Socket.IO starts with HTTP long-polling before upgrading to WebSocket. If HTTP request 1 lands on Pod A and request 2 lands on Pod B, Pod B has no session ID (`400 Session ID unknown`)!
   - **Fix:** Enable **Sticky Sessions** (ALB target-group cookie stickiness) OR force `transports: ['websocket']` only when proxies support it.
2. **Problem 2 — Cross-Pod Broadcasts:** User X is connected to Pod A, User Y is connected to Pod B. `io.to('room').emit()` on Pod A only notifies Pod A!
   - **Fix:** Attach **`@socket.io/redis-adapter`** (uses Redis Pub/Sub to fan out emits across every Node pod!).

```mermaid
flowchart TB
    U1["Client 1"] --> ALB["AWS ALB\n(Sticky Sessions + WSS)"]
    U2["Client 2"] --> ALB
    ALB --> PodA["NestJS Socket.IO Pod A"]
    ALB --> PodB["NestJS Socket.IO Pod B"]
    PodA <--> Redis[("Redis Pub/Sub\n@socket.io/redis-adapter")]
    PodB <--> Redis
```

### Socket.IO Production Hardening Checklist
- **Auth on handshake (`io.use`)**: Validate JWT *before* accepting socket connection (never trust unauthenticated room joins!).
- **Room authorization**: Check tenant & user ownership before `socket.join(\`tenant:${tenantId}:user:${userId}\`)`.
- **Heartbeats & reconnection**: Exponential backoff + jitter on client reconnect (avoid **reconnect storm** when a pod restarts!).
- **Backpressure & slow clients**: Drop stale ticker ticks (conflate latest price per symbol) instead of queuing unbounded frames in RAM.

---

## 3. Event-Driven Messaging: AWS SQS vs SNS vs Kafka vs RabbitMQ

| Tool | Model | Delivery Semantics | Ordering | Best Fit |
| :--- | :--- | :--- | :--- | :--- |
| **AWS SQS (Standard)** | Point-to-point Queue | **At-least-once** *(must be idempotent!)* | Best-effort | Background jobs (emails, PDF gen, order alerts) |
| **AWS SQS (FIFO)** | Queue | Exactly-once processing (dedup ID, 5-min window) | **Strict per MessageGroupId** | Ordered trade events per account (`Cordly.io`) |
| **AWS SNS** | Pub/Sub Topic (Fan-out) | At-least-once | Standard or FIFO | 1 event → fan out to multiple SQS queues + Lambdas + SMS |
| **RabbitMQ** | Smart broker, routing keys | At-least-once | Per queue | Complex routing exchanges, RPC workflows |
| **Apache Kafka** | Distributed append-only log | At-least-once / EOS | **Per partition** | Ultra-high throughput event streaming + **replayability** |

### SNS → SQS Fan-Out + DLQ Pattern (AWS Standard!)

```mermaid
flowchart LR
    API["NestJS API"] --> SNS["SNS Topic\n(order.executed)"]
    SNS --> Q1["SQS: Trade Alerts\n(Telegram/Email)"]
    SNS --> Q2["SQS: Portfolio\nAnalytics"]
    Q1 -- "fails > maxReceiveCount (3)" --> DLQ["Dead Letter Queue (DLQ)\n+ CloudWatch Alert"]
    Q1 --> W1["Worker / Lambda\n(Idempotent Consumer)"]
```

### Critical Queue Concepts You Must Speak Clearly
- **Visibility Timeout:** Once a worker pops a message from SQS, it hides from other workers for `N` seconds (set **≥ 6×** your average job processing time; extend heartbeat if long-running!).
- **Dead-Letter Queue (DLQ):** Captures poison messages after `maxReceiveCount` retries so one bad payload doesn't block healthy traffic forever — **always alert on `ApproximateNumberOfMessagesVisible > 0` on a DLQ!**
- **Idempotency (Mandatory for At-Least-Once!):** Store `processed_event_id` in DB (`UNIQUE` constraint) or Redis before/within the same transaction so receiving a duplicate message produces zero duplicate side effects.
- **AWS Lambda Cold Starts & Concurrency:** Keep Lambdas lightweight, avoid holding persistent DB connections directly (use **RDS Proxy** or DynamoDB/SQS batching!), set **Reserved Concurrency** to protect downstream APIs/DBs from spike storms.

---

## 4. External API & Exchange Integrations (`Cordly.io` & `Edviro`)

### A. Binance & KuCoin Trading APIs (`Cordly.io`)
Expect interviewers to ask **"How do you integrate flaky, rate-limited financial exchanges safely?"**
1. **Authentication & Signing:** API Key + **HMAC-SHA256** signature over query/body + `timestamp` + `recvWindow` (watch NTP clock drift on Linux servers — drift > 5s rejects signed requests!).
   - *Key Security:* Never request withdrawal permissions on trading API keys; encrypt user API secrets at rest (**AES-256-GCM / AWS KMS envelope encryption**), never log headers/keys!
2. **Rate Limits (`429` / `418` IP ban on Binance!):**
   - Track Binance `X-MBX-USED-WEIGHT-1M` headers per IP/key dynamically.
   - Use **Token Bucket rate limiter in Redis** across workers.
   - Honor `Retry-After` with **Exponential Backoff + Full Jitter** (`sleep = random(0, min(cap, base * 2^attempt))`).
3. **Never Place Duplicate Exchange Orders (`newClientOrderId`):**
   - Always generate a deterministic **client order ID** (UUID / hash of internal order ID) and pass it to Binance (`newClientOrderId`) / KuCoin (`clientOid`).
   - If the HTTP POST times out, **DO NOT blindly retry `POST /order`** — first query `GET /order?origClientOrderId=...` to reconcile whether the exchange already filled it!
4. **Precision Arithmetic:** **NEVER use JS floating point (`0.1 + 0.2 = 0.30000000000000004`) for money or crypto quantities!** Use integer minor units (paise/satoshis) or `Decimal.js` / `BigNumber.js`, rounding strictly to exchange `LOT_SIZE` / `TICK_SIZE` filters.
5. **WebSocket User Data Streams:** Subscribe to Binance/KuCoin WS streams for real-time fill updates (much cheaper on rate limits than polling REST!), refresh `listenKey` periodically, and run a periodic **REST reconciliation cron** to catch dropped events.

### B. Telegram Bot API (`Cordly.io`)
- Prefer **Webhook mode** (HTTPS + verify `X-Telegram-Bot-Api-Secret-Token` header!) over polling in production.
- Respect Telegram rate limits (~30 msgs/sec global, ~1 msg/sec per chat); queue alerts in SQS/Redis and handle **`403 Forbidden: bot was blocked by the user`** by disabling notifications cleanly instead of infinite retries!

### C. Razorpay Payment Webhooks (`Edviro`)
```ts
import crypto from 'node:crypto';

export function verifyRazorpaySignature(rawBody: Buffer, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  // Constant-time comparison prevents timing attacks!
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
```
> [!IMPORTANT]
> **Webhook Golden Rules:**
> 1. Verify HMAC signature against the **exact raw request bytes** (NOT re-stringified `JSON.stringify(req.body)`!).
> 2. Store `webhook_event_id` uniquely (dedupe retries!).
> 3. **Acknowledge `200 OK` fast** — push heavy processing (PDF invoice, email, course unlock) to an async queue!
> 4. Always treat **server-to-server webhook / order-fetch** as the source of truth—never trust client-side checkout success callbacks!

---

## 5. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: Why do you get `Session ID unknown` when scaling Socket.IO behind an ALB without sticky sessions?</summary>

**Answer:** Socket.IO's default handshake begins with HTTP long-polling requests that tie session state to a single Node pod's memory. If round-robin ALB sends request 1 to Pod A and request 2 to Pod B, Pod B doesn't recognize the `sid`. Enable ALB sticky sessions (plus `@socket.io/redis-adapter` so emits cross all pods).
</details>

<details>
<summary>❓ Q2: In Cordly.io, your POST to Binance `/api/v3/order` times out after 5 seconds. What must you do next?</summary>

**Answer:** A timeout is an **ambiguous state** — Binance may have received and filled the order! Because we attached a deterministic `newClientOrderId`, we **never blindly send a new order**; we query `GET /api/v3/order?origClientOrderId=...` first to reconcile exact status (`FILLED`, `NEW`, or not found) before taking any retry action.
</details>

<details>
<summary>❓ Q3: Why is `crypto.timingSafeEqual` used instead of `===` when checking webhook HMAC signatures?</summary>

**Answer:** Standard string `===` short-circuits on the first mismatched byte, leaking tiny measurable timing differences (**timing side-channel attack**). `timingSafeEqual` compares equal-length buffers in constant time.
</details>

<details>
<summary>❓ Q4: Explain why SQS visibility timeout matters and what happens if it's too short.</summary>

**Answer:** If visibility timeout is 30s and a PDF/report job takes 45s, SQS assumes the worker died and makes the message **visible again** at 30s — a second worker picks it up, causing duplicate processing and wasted compute (or worse, infinite loops across workers). Set visibility timeout well above worst-case duration or send periodic `ChangeMessageVisibility` heartbeats, and pair with idempotency keys + DLQ.
</details>

<details>
<summary>❓ Q5: When would you pick SSE over WebSockets?</summary>

**Answer:** Whenever communication is strictly **server → client** (e.g., AI LLM token streaming, live order/dashboard notifications). SSE runs over plain HTTP/1.1 or HTTP/2, automatically reconnects with `Last-Event-ID`, plays cleanly with proxies/CDNs/load balancers, and avoids WebSocket upgrade complexity.
</details>

<details>
<summary>❓ Q6: Why must you never use JavaScript `number` arithmetic directly for financial amounts?</summary>

**Answer:** IEEE-754 binary floating-point cannot represent base-10 decimals exactly (`0.1 + 0.2 === 0.30000000000000004`), causing rounding drift across fees, balances, and exchange `LOT_SIZE`/`TICK_SIZE` rejections. Always store/calculate in integer minor units or fixed-precision decimal libraries (`Decimal.js` / SQL `NUMERIC(18,8)`).
</details>

---

## ✅ Day 4 AM Checklist
- [ ] Can explain SSE vs WebSockets vs Polling and Socket.IO horizontal scaling (Sticky + Redis Adapter)
- [ ] Can draw SNS → SQS fan-out + DLQ + Idempotent Worker flow
- [ ] Know Binance/KuCoin HMAC signing, `newClientOrderId` reconciliation, `429`/`418` backoff, and fixed-precision math
- [ ] Can implement `timingSafeEqual` HMAC verification for Razorpay/Telegram webhooks

[← 04 Databases & Caching](04-databases-and-caching.md) | [Next: 06 System Design →](06-system-design-and-architecture.md)

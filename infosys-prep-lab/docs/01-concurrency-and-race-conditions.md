---
title: "Race Conditions, DB Locking & Double-Booking"
category: "Case Study"
priority: "CRITICAL"
readTime: "14 min"
labLink: "/labs/race-condition"
tags: ["Race Condition", "PostgreSQL", "SELECT FOR UPDATE", "Optimistic Lock", "Idempotency", "Deadlocks", "Redlock"]
---

# Case Study 01: Race Conditions — Two Users Booking the Last Ticket / Stock = 1

> **Real Interview Question:** *"Two users hit `POST /buy` at the exact same millisecond for the last product (`stock = 1`) or last concert seat (`A-12`). How do you guarantee only one succeeds, zero overselling, zero double-charging, and no deadlocks?"*

## Why Naive Code Fails (Check-Then-Act / TOCTOU)
```ts
// ❌ BROKEN! Classic Time-Of-Check to Time-Of-Use (TOCTOU) bug
const product = await db.products.findOne({ id }); // Request A reads stock = 1, Request B reads stock = 1
if (product.stock < 1) throw new Error('Out of stock');
await chargeCard(user.card, product.price);        // 200–800ms network gap!
await db.products.update({ id }, { stock: product.stock - 1 }); // Both write 0! TWO buyers charged!
```
**Why `async/await` in single-threaded Node.js does NOT protect you:**  
Node's event loop only runs *synchronous* JS atomically. The moment you hit `await`, another request runs and reads the same stale DB row. And in production you run **multiple pods/containers**, so in-memory JS mutexes (`async-mutex`) completely fail across servers!

## Defense-in-Depth: 6 Production Strategies Compared

| Strategy | How It Works | Best For | Biggest Trap / Edge Case |
| :--- | :--- | :--- | :--- |
| **1. DB Constraint (`CHECK stock >= 0`)** | Hard invariant inside Postgres/MySQL | **ALWAYS** enable as last line of defense | Doesn't prevent double-charge if payment happened *before* DB check |
| **2. Atomic Conditional `UPDATE`** | `UPDATE products SET stock = stock - 1 WHERE id=$1 AND stock >= 1 RETURNING *` | Flash sales, single-row stock/wallet decrement | Multi-row carts need consistent lock ordering to avoid deadlocks |
| **3. Pessimistic Lock (`SELECT ... FOR UPDATE`)** | DB acquires row-level exclusive lock until `COMMIT`/`ROLLBACK` | Complex multi-table validation (coupons, tiers, balance) | Holding lock across external HTTP (Stripe/Razorpay) starves the DB pool! |
| **4. Optimistic Lock (CAS `version`)** | Read `version`, update `WHERE version = $expected`, retry on 0 rows | Low contention, long user form think-time | **Retry storm** on hot SKUs (1000 buyers hammering 1 row!) |
| **5. Distributed Lock (Redis `SET NX PX`)** | Cross-pod mutex with token + Lua compare-and-delete | Short critical sections across non-DB resources | GC pause / network lag causes lease expiry -> two holders! Never skip DB constraints |
| **6. Unique Constraint (`UNIQUE (event_id, seat_no)`)** | Let Postgres guarantee only 1 booking row can exist | One-time ticket booking, coupon redemption, idempotency | Must catch PG error code `23505` cleanly -> map to `409 Conflict` |

## The Production Gold Standard: Two-Phase Seat Hold + Atomic Finalization
For **BookMyShow / IRCTC / Flash Sale**, NEVER hold a DB lock while the user enters card details (5 minutes)!

```sql
-- PHASE 1: Claim a 10-minute temporary hold atomically (includes LAZY EXPIRY!)
UPDATE event_seats
SET status = 'HELD',
    held_by = $user_id,
    hold_expires = now() + interval '10 minutes',
    version = version + 1
WHERE event_id = $event_id
  AND seat_number = $seat_number
  AND (
    status = 'AVAILABLE'
    OR (status = 'HELD' AND hold_expires < now()) -- Reclaim expired hold WITHOUT waiting for cron!
  )
RETURNING id, status, hold_expires;
```
- **0 rows returned** → someone else actively holds or booked it → return `409 Conflict`.
- **1 row returned** → create payment intent tied to `(seat_id, version, idempotency_key)`.

```sql
-- PHASE 2: On Payment Webhook Success (Idempotent & Atomic!)
BEGIN;
  UPDATE event_seats
  SET status = 'BOOKED', booking_id = $booking_id, hold_expires = NULL
  WHERE id = $seat_id AND held_by = $user_id AND status = 'HELD'
    AND hold_expires >= now() -- What if webhook arrives 10s AFTER expiry?!
  RETURNING id;
  -- Edge case: If 0 rows returned because seat expired & someone else took it ->
  -- TRIGGER AUTOMATIC REFUND + notify user! (Never leave user charged with no seat!)
  INSERT INTO orders (id, user_id, seat_id, idempotency_key, status)
  VALUES ($booking_id, $user_id, $seat_id, $idem_key, 'CONFIRMED')
  ON CONFLICT (idempotency_key) DO NOTHING;
  INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
  VALUES ('BOOKING', $booking_id, 'TICKET_CONFIRMED', $payload);
COMMIT;
```

## Critical Edge Cases Interviewers Love to Probe

### Edge Case 1: Late Payment Webhook After Hold Expires
- **Scenario:** User's 10-minute hold expires at `10:10:00`. Cron frees seat at `10:10:01`. User B books it at `10:10:05`. Razorpay/Stripe webhook for User A arrives at `10:10:08` saying *"Payment captured!"*
- **Fix:** Give payment gateway an **8-minute expiry** (shorter than DB's 10-min hold — grace buffer!), check `status='HELD' AND held_by=$userA` inside the final transaction, and if seat is already taken by User B, immediately emit an **auto-refund workflow** via Outbox/SQS + email apology.

### Edge Case 2: Deadlocks on Multi-Item Carts
- **Scenario:** User A buys `[SKU_1, SKU_2]`, User B buys `[SKU_2, SKU_1]`. Tx A locks `SKU_1` and waits for `SKU_2`; Tx B locks `SKU_2` and waits for `SKU_1`. Postgres aborts one with `40P01 deadlock_detected`.
- **Fix:** **Always sort IDs lexicographically** before locking (`ORDER BY id ASC`) + set `lock_timeout = '2s'` + retry `40P01` / `40001` up to 3 times with jitter.

### Edge Case 3: User Double-Clicks or Retries on Flaky Mobile Network
- **Scenario:** User's request succeeds on server, response drops on 4G, client retries `POST /buy`.
- **Fix:** Require `Idempotency-Key` header (UUID generated client-side per checkout click), backed by `UNIQUE (idempotency_key)` in Postgres. Second call returns the **exact saved response** instead of deducting stock twice!

### Edge Case 4: `READ COMMITTED` vs `REPEATABLE READ` vs `SERIALIZABLE`
- Under Postgres default `READ COMMITTED`, two concurrent `UPDATE ... WHERE stock >= 1` are still **safe** because Postgres re-evaluates the `WHERE` predicate after waiting for the first tx's row lock (`EvalPlanQual`).
- Under `REPEATABLE READ` / `SERIALIZABLE`, Postgres raises `40001 could not serialize access` (so your app MUST retry!).
- **Write Skew** (e.g., "at least 1 doctor must remain on-call") is NOT prevented by row-level `UPDATE` on different rows — use `SERIALIZABLE`, `pg_advisory_xact_lock`, or lock a parent row (`FOR UPDATE`).

### Edge Case 5: Redis Distributed Lock & Redlock Pitfalls
- **Bad:** `redis.set('lock', '1', 'EX', 5)` then `redis.del('lock')` → if Holder A stalls 6s (GC pause), Holder B acquires lock, then A wakes up and **deletes B's lock!**
- **Safe Lock Release (Lua compare-and-delete):** store random `ownerToken`, delete ONLY if `redis.call('GET', KEYS[1]) == ARGV[1]`.
- **Fencing Token:** return monotonically increasing counter (`INCR fence:seat:12`) and reject writes in DB where `fence_token < stored_token` — protects against zombie writers after GC pauses!

### Edge Case 6: MongoDB Single-Document Atomicity
- In MongoDB, use `findOneAndUpdate({ _id: id, stock: { $gte: 1 } }, { $inc: { stock: -1 } }, { returnDocument: 'after' })` — atomic on a single document without needing multi-doc transactions!

### Edge Case 7: Celebrity Ticket Drop (1M Users → 1000 Seats)
- A single DB row lock collapses under 50k concurrent connections!
- **Architecture:** Virtual Waiting Room (CloudFront/SQS/Redis queue) → Redis atomic Lua pre-decrement (`infra/redis/atomic-stock.lua`) to shed 99% of losers in <1ms → only winners enter Postgres transactional booking flow!

<details>
<summary>Q: Why is `SELECT ... FOR UPDATE NOWAIT` or `SKIP LOCKED` sometimes better than plain `FOR UPDATE`?</summary>

**Answer:** Plain `FOR UPDATE` blocks connections waiting on the locked row — under a flash sale, hundreds of hanging transactions exhaust your PgBouncer/Node.js connection pool in seconds. `NOWAIT` fails immediately (`55P03`) so you can return a fast `409 Conflict` / "Retry in 2s". `SKIP LOCKED` is perfect for **job queues & outbox workers** so 10 pods each claim disjoint rows without blocking one another.
</details>

<details>
<summary>Q: If your API runs on Node.js Cluster with 4 workers, does an in-memory mutex work?</summary>

**Answer:** **No.** Each Node worker/container/pod has isolated V8 memory. An in-memory lock only serializes inside 1 OS process and silently fails across 4 workers or 5 Kubernetes pods. Concurrency control must live in a shared source of truth (Postgres row lock/conditional update, unique index, or Redis atomic Lua + DB constraint).
</details>

<details>
<summary>Q: Should you call Stripe/Razorpay inside a database transaction?</summary>

**Answer:** **Never.** Payment gateways take 300ms–10s (or time out). Holding a DB row lock and DB pool connection open during an external HTTP call quickly exhausts `max_connections` and blocks unrelated readers/writers. Instead: hold seat briefly → commit → call gateway → confirm/refund via idempotent webhook.
</details>

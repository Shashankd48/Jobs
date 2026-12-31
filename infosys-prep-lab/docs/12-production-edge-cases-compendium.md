---
title: "30 Subtle Production Edge Cases Compendium"
category: "Edge Cases"
priority: "CRITICAL"
readTime: "18 min"
labLink: "/scenarios"
tags: ["Edge Cases", "Money", "Timezones", "SQL NULL", "Soft Delete", "Node.js", "Pagination", "Multi-Tenant", "GDPR"]
---

# 30 Subtle Production Edge Cases Every 7-YoE Backend Engineer Must Know

> **Why Interviewers Ask These:** Textbook answers are easy to memorize. Real senior engineers earn offers by instinctively spotting **the sneaky edge case that breaks at 2 AM in production!**

## 1. Money, Precision & Time Edge Cases
1. **Floating-Point Money (`0.1 + 0.2 === 0.30000000000000004`):**
   - Never store currency in JS `number` floats or SQL `FLOAT`/`DOUBLE`!
   - **Fix:** Store integer **minor units** (`amount_cents BIGINT` — note: some currencies like JPY have 0 decimals, BHD/KWD have 3!) + `currency CHAR(3)`, or Postgres `NUMERIC(18, 4)` + `decimal.js` / `BigInt`.
   - **Rounding Trap:** Splitting `\$100` 3 ways loses 1 cent (`33.33 × 3 = 99.99`). Always assign the remainder to the last share (or use banker's rounding / largest-remainder method)!
2. **Double-Entry Accounting vs Mutable `balance` Column:**
   - Updating `users.balance = balance - 100` leaves zero audit trail on disputes. Use an **append-only ledger** (`ledger_entries` with debit/credit sum = 0) + cached materialized balance!
3. **Timezone & DST Bugs:**
   - Store all timestamps as **`TIMESTAMPTZ` in UTC**. Store user/business preference as an **IANA zone ID** (`Asia/Kolkata`, `America/New_York` — *never* fixed `-05:00` offset!).
   - **DST Cron Trap:** A cron scheduled at `02:30` local time either **skips completely** (spring forward) or **fires twice** (fall back)! Run scheduled jobs in **UTC** and guard with an idempotency key per `(job_id, local_date)`.
4. **Month-End Subscription Billing (`Jan 31 + 1 month`):**
   - Naive `date.setMonth(date.getMonth() + 1)` turns Jan 31 → **Mar 3**! Clamp to last day of target month AND remember the original anchor day (`31`) so March bills on the 31st again, not the 28th forever!
5. **Distributed Clock Skew:**
   - Two pods can disagree on `Date.now()` by tens of milliseconds (or NTP jumps backward!). Never order events purely by app server wall clock — use **`process.hrtime.bigint()`** for durations, **Postgres sequence / `now()`**, or **UUIDv7 / ULID / Hybrid Logical Clocks** for ordering!

## 2. Subtle SQL & Database Edge Cases
6. **`NOT IN` with `NULL` Returns ZERO Rows!**
   - `SELECT * FROM users WHERE id NOT IN (1, 2, NULL)` evaluates `id != NULL` → `UNKNOWN` → **empty result set!** Always use **`NOT EXISTS`** (or `LEFT JOIN ... WHERE right.id IS NULL`)!
7. **Soft Delete + `UNIQUE(email)` Collision:**
   - User deletes account (`deleted_at = now()`), then re-registers with same email → **duplicate key error `23505`!**
   - **Fix:** **Partial unique index:** `CREATE UNIQUE INDEX uq_users_active_email ON users (LOWER(email)) WHERE deleted_at IS NULL;`
8. **`UNIQUE` Allows Multiple `NULL`s:**
   - Standard SQL treats `NULL != NULL`, so `(tenant_id, external_id)` lets duplicates sneak in whenever `external_id IS NULL`. In PostgreSQL 15+, use **`UNIQUE NULLS NOT DISTINCT`** (or partial indexes)!
9. **Missing Index on Foreign Key Column:**
   - Postgres does **NOT** auto-index FK child columns! Deleting 1 parent row scans the **entire 50M-row child table** and holds locks! Always index every FK column you delete/join on.
10. **Sequence Gaps from Rolled-Back Transactions & `ON CONFLICT`:**
    - `BIGSERIAL`/sequences never roll back (they increment even on failed `INSERT` or `ON CONFLICT DO NOTHING`)! Never promise gap-free invoice numbers from DB sequences — generate sequential legal invoice numbers via a dedicated locked counter table inside the finalizing tx!
11. **`LIMIT` Without `ORDER BY`:**
    - Returns arbitrary rows that jump randomly after `UPDATE`/`VACUUM` (MVCC moves tuples!). Always include a deterministic tie-breaker (`ORDER BY created_at DESC, id DESC`).
12. **Connection Pool Leak on Early Return:**
    - Calling `const client = await pool.connect()` and returning/throwing before `client.release()` silently drains the pool until the entire API hangs! Always wrap in `try { ... } finally { client.release(); }`!
13. **MySQL `utf8` (3-byte) Breaks on Emojis:**
    - Legacy MySQL `utf8` (`utf8mb3`) rejects 4-byte emojis (`🚀`) with `Incorrect string value`! Always use **`utf8mb4`**.
14. **UUIDv4 Fragmenting Clustered B-Tree Indexes:**
    - Random UUIDv4 PKs scatter inserts across B-Tree pages (write amplification & cache misses on InnoDB/large Postgres indexes). Prefer **`BIGINT IDENTITY`** or **time-ordered `UUIDv7` / `ULID`**!

## 3. HTTP, API & Integration Edge Cases
15. **Pagination Drift with `OFFSET`:**
    - New row inserted while user scrolls page 1 → page 2 **duplicates** the last item of page 1! Deleted row → page 2 **skips** an item! Fix: **Keyset / Cursor pagination** with unique tie-breaker `(created_at, id)`.
16. **Partial Failure in Bulk Endpoints:**
    - `POST /users/bulk` with 100 items succeeds on 97 and fails validation on 3. Returning `500` hides what committed! Use **explicit all-or-nothing transaction** (if atomic) OR **`207 Multi-Status`** returning per-item `{ index, id, status, error }`.
17. **Retrying on Client Timeout Without Knowing Server State:**
    - Network dropped the `200 OK` *response*, not the request! Server *did* charge the card / place the Binance trade. Always pair with **`Idempotency-Key` / `clientOrderId`** and reconcile via `GET` before blindly retrying non-idempotent writes!
18. **`429` vs `503` + `Retry-After`:**
    - `429 Too Many Requests` = *caller* exceeded quota. `503 Service Unavailable` = *server* overloaded / maintenance / draining. Always include **`Retry-After`** header!
19. **CORS Preflight Storm & Missing `Vary: Origin`:**
    - Custom headers (`X-Tenant-Id`, `Idempotency-Key`) trigger `OPTIONS` preflight before every request → set **`Access-Control-Max-Age: 86400`** AND **`Vary: Origin`** so CDNs don't cache Tenant A's CORS header for Tenant B!
20. **Unicode & Case-Folding Account Takeover / Duplicates:**
    - `Admin@Example.com`, `'a\u0301'` vs `'\u00e1'` (NFC vs NFD), or trailing whitespace! Normalize (`trim().normalize('NFC').toLowerCase()`) before hashing/uniqueness checks!
21. **CSV Formula Injection:**
    - Exporting user-supplied names like `=CMD|' /C calc'!A0` or `+1+1` into CSV executes formulas when an admin opens it in Excel! Prefix cells starting with `=`, `+`, `-`, `@`, `\t`, `\r` with a leading `'`.
22. **Oversized Webhook / Decompression Bomb (Zip Bomb):**
    - A 10KB gzipped upload expands to 10GB in RAM! Enforce strict **decompressed byte caps** in streams, not just `Content-Length`!

## 4. Node.js & JavaScript Runtime Traps
23. **`array.forEach(async () => ...)` Silently Breaks:**
    - `forEach` ignores returned Promises! Errors become unhandled rejections and code after `forEach` runs *before* async work finishes. Use `for (const x of arr) await ...` (sequential) or bounded **`runWithConcurrency`** pool!
24. **`Promise.all()` Fail-Fast Leaves Zombie Writes:**
    - If task 3 rejects, `Promise.all` rejects immediately while tasks 1, 2, 4, 5 **keep mutating DB/APIs in the background!** Use **`Promise.allSettled()`** when every side effect must be inspected/compensated!
25. **`setTimeout(fn, delay)` 32-bit Signed Overflow:**
    - Delays > `2,147,483,647ms` (~**24.85 days**) overflow signed 32-bit int and **fire in `1ms`!** Never schedule monthly jobs with `setTimeout` — use DB/Redis delayed queues or cron!
26. **`JSON.stringify()` Crashes on `BigInt` & Circular Objects:**
    - Throws `TypeError: Do not know how to serialize a BigInt`! Add custom replacer or convert IDs/amounts to strings at the DTO boundary.
27. **`Math.random()` for Tokens / OTPs / Reset Links:**
    - Predictable PRNG — **security vulnerability!** Always use **`crypto.randomBytes()` / `crypto.randomInt()` / `crypto.randomUUID()`**.
28. **Forgetting `.unref()` on Background Timers:**
    - Periodic `setInterval` keeps Node processes & Jest/Vitest runners hanging forever on shutdown! Call `timer.unref()` on non-essential housekeeping intervals.
29. **Noisy-Neighbor Multi-Tenant Starvation:**
    - One enterprise tenant runs a 500k-row export and starves every small tenant's login latency! Isolate via **per-tenant rate limits, query `statement_timeout`, queue fairness (separate queues / weighted round-robin), and bulkheads**!
30. **GDPR Right-to-Be-Forgotten vs Immutable Audit Logs:**
    - How do you delete a user's PII while keeping immutable append-only financial/audit logs? **Crypto-shredding!** Encrypt each user's PII with a per-user KMS data key; on deletion, destroy that user's key so historical backups & audit rows remain intact structurally yet permanently unreadable!

<details>
<summary>Q: `SELECT id FROM users WHERE id NOT IN (SELECT owner_id FROM projects)` suddenly returned 0 users in prod after a migration. Why?</summary>

**Answer:** One single row in `projects` had `owner_id = NULL`! In SQL three-valued logic, `x NOT IN (1, 2, NULL)` evaluates `x != 1 AND x != 2 AND x != NULL`, which is always `UNKNOWN` → 0 rows returned! Replace with `WHERE NOT EXISTS (SELECT 1 FROM projects p WHERE p.owner_id = u.id)`.
</details>

<details>
<summary>Q: Why does a soft-deleted user get a 500/409 when signing up again with the same email, and how do you fix it cleanly?</summary>

**Answer:** A plain `UNIQUE (email)` constraint still indexes rows with `deleted_at IS NOT NULL`. Replace it with a **partial unique index**: `CREATE UNIQUE INDEX uq_users_active_email ON users (LOWER(email)) WHERE deleted_at IS NULL;` — keeping historical records intact while letting active accounts re-register cleanly.
</details>

<details>
<summary>Q: You need to support "Delete My Account" under GDPR, yet Finance requires 7-year immutable audit logs. How do you satisfy both?</summary>

**Answer:** Either **pseudonymize** PII columns while preserving anonymized foreign keys/ledger totals, or use **crypto-shredding** (encrypt each user's PII with a per-subject data encryption key stored in KMS/vault; on erasure request, securely destroy the key so even immutable logs and old backups become cryptographically unrecoverable).
</details>

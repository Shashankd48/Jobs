[← 03 NestJS & Backend APIs](03-nestjs-and-backend-apis.md) | [🏠 Master README](../README.md) | [Next: 05 Real-Time & Async →](05-realtime-async-and-integrations.md)

# 04 — Databases & Hybrid Caching (Easy → Hard)

> **Day 3 • ~4 hrs • Progressive Ladder:** `🟢 Easy` → `🟡 Medium` → `🔴 Hard`  
> **Priority:** **CRITICAL** — Expect live SQL queries, indexing puzzles, MongoDB aggregations, and Redis caching failure scenarios!  
> **CV Tie-In:** `PostgreSQL`, `MySQL`, `MSSQL`, `MongoDB`, `TypeORM`, `Mongoose`, `Redis (L1/L2 Hybrid Caching)`, `Memcached`, `Firebase` — *Matchcare, Cordly.io, MockHero, Edviro*

---

## Table of Contents
1. [SQL vs NoSQL Foundations & Normalization (Easy → Hard)](#1-sql-vs-nosql-foundations--normalization-easy--hard)
2. [SQL Query Writing, Joins, Aggregations & Window Functions](#2-sql-query-writing-joins-aggregations--window-functions)
3. [ACID, Transactions, MVCC, Isolation Levels & Locking](#3-acid-transactions-mvcc-isolation-levels--locking)
4. [Indexing Internals, `EXPLAIN ANALYZE` & Cross-Dialect Portability (`Matchcare`)](#4-indexing-internals-explain-analyze--cross-dialect-portability-matchcare)
5. [MongoDB Internals, ESR Rule, Aggregations & Mongoose](#5-mongodb-internals-esr-rule-aggregations--mongoose)
6. [ORM Pitfalls (N+1, Transactions, Migrations)](#6-orm-pitfalls-n1-transactions-migrations)
7. [Caching Deep Dive: L1 LRU + L2 Redis, Memcached & Distributed Locks](#7-caching-deep-dive-l1-lru--l2-redis-memcached--distributed-locks)
8. [Recommended Docs & Real-World Scaling Case Studies](#8-recommended-docs--real-world-scaling-case-studies)
9. [Top Frequently Asked Interview Questions & Live Drills (Easy → Hard)](#9-top-frequently-asked-interview-questions--live-drills-easy--hard)

---

## 1. SQL vs NoSQL Foundations & Normalization (Easy → Hard)

### 🟢 Easy — Picking SQL vs NoSQL
| Factor | Relational (`PostgreSQL`, `MySQL`, `MSSQL`) | Document (`MongoDB`) |
| :--- | :--- | :--- |
| Data Model | Tables, rows, strict columns & FKs | Collections, BSON documents, flexible schema |
| Transactions | Native multi-table ACID | Multi-doc ACID supported (replica set, higher cost) |
| Joins | Fast native joins | `$lookup` (avoid excessive joins; embed/denormalize!) |
| CV Examples | `Matchcare` dossiers/billing, **`Cordly.io` order ledger** | `MockHero` exam content/questions, logs, dynamic configs |

- **Primary Key vs Foreign Key vs Unique Index:** PK uniquely identifies a row (not null, indexed). FK enforces referential integrity across tables. Unique index prevents duplicates (allows multiple `NULL`s in PG/MySQL, **only ONE `NULL` in default MSSQL!** — classic edge case!).
- **Normalization (1NF → 3NF):** Eliminates duplicate data & update anomalies (1NF: atomic values; 2NF: no partial PK dependency; 3NF: no transitive non-key dependency).
- **When to Denormalize?** Copy `product_price_at_purchase` or `user_display_name` into `order_items` for historical accuracy & fast reads without joins!

### 🟡 Medium — `DELETE` vs `TRUNCATE` vs `DROP` & SQL Clauses Order
- `DELETE`: row-by-row DML, supports `WHERE`, rollbackable, fires triggers, **leaves bloat / slower**.
- `TRUNCATE`: DDL deallocates entire table pages instantaneously, resets auto-increment, **cannot use `WHERE`** (can roll back inside TX in PostgreSQL!).
- `DROP`: deletes table + schema + indexes completely.
- **Exact SQL Execution Order** (why you can't use a `SELECT` alias in `WHERE`!):
  `FROM / JOIN` → **`WHERE`** → `GROUP BY` → **`HAVING`** → `SELECT` → `DISTINCT` → `ORDER BY` → `LIMIT / OFFSET`!

### 🔴 Hard — PK Choice (`BIGINT` vs `UUIDv4` vs `UUIDv7`) & Soft Deletes Trap
- **Random `UUIDv4` PK Trap:** Inserting random UUIDs into a clustered B-Tree primary key (especially MySQL InnoDB / MSSQL!) causes **constant random page splits**, fragmentation, and huge write amplification!
  - **Fix:** Use **`UUIDv7`** (time-ordered, globally unique, B-Tree friendly!) OR internal `BIGINT IDENTITY` PK + external indexed `uuid` column!
- **Soft Deletes (`deleted_at IS NULL`) Edge Case:** A standard `UNIQUE (email)` constraint breaks when a deleted user tries to re-register! **Fix in PostgreSQL:** Partial unique index:
  ```sql
  CREATE UNIQUE INDEX uniq_active_users_email ON users (email) WHERE deleted_at IS NULL;
  ```

---

## 2. SQL Query Writing, Joins, Aggregations & Window Functions

### 🟢 Easy — Joins & `WHERE` vs `HAVING`
- **`INNER JOIN`:** Matching rows in both tables only.
- **`LEFT JOIN`:** All left rows + matched right rows (`NULL` if no match). **Trap:** Putting a right-table filter in `WHERE` (`WHERE r.status = 'PAID'`) silently turns `LEFT JOIN` into `INNER JOIN`! Put it inside `ON r.user_id = u.id AND r.status = 'PAID'`.
- **`WHERE` vs `HAVING`:** `WHERE` filters *rows before grouping*; `HAVING` filters *groups after `GROUP BY`*.
- **`UNION` vs `UNION ALL`:** `UNION` deduplicates (expensive sort/hash); **`UNION ALL`** keeps all rows (much faster!).

### 🟡 Medium — Top-N Queries & `COALESCE` / `NULL` Traps
```sql
-- 2nd highest salary (handles ties properly!)
SELECT DISTINCT salary FROM employees ORDER BY salary DESC LIMIT 1 OFFSET 1;

-- NULL trap: NEVER write `WHERE deleted_at != '2026-01-01'` or `NOT IN (subquery with NULL)`!
-- `NOT IN (1, 2, NULL)` evaluates to UNKNOWN → RETURNS ZERO ROWS! Always use `NOT EXISTS`!
SELECT u.id FROM users u
WHERE NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id);
```

### 🔴 Hard — Window Functions (Asked in Senior Backend Live SQL!)
Unlike `GROUP BY` (collapses rows), **Window Functions** compute aggregates *while keeping every row*!
```sql
-- Top 2 highest-value orders PER TENANT without collapsing rows!
WITH ranked AS (
  SELECT
    tenant_id, id, amount, created_at,
    DENSE_RANK() OVER (PARTITION BY tenant_id ORDER BY amount DESC) AS rnk,
    SUM(amount)  OVER (PARTITION BY tenant_id ORDER BY created_at)  AS running_total,
    LAG(amount)  OVER (PARTITION BY tenant_id ORDER BY created_at)  AS prev_amount
  FROM orders
)
SELECT * FROM ranked WHERE rnk <= 2;
```
- **Know the difference:** `ROW_NUMBER()` (1,2,3,4 — unique), `RANK()` (1,1,3,4 — skips), `DENSE_RANK()` (1,1,2,3 — no gaps!).

---

## 3. ACID, Transactions, MVCC, Isolation Levels & Locking

### 🟢 Easy — What Is ACID?
- **A**tomicity: All-or-nothing (`COMMIT` or `ROLLBACK`).
- **C**onsistency: Constraints/FKs/invariants always hold.
- **I**solation: Concurrent transactions don't corrupt each other.
- **D**urability: Committed writes survive server crashes (**WAL** — Write-Ahead Log!).

### 🟡 Medium — Read Phenomena & Isolation Levels

| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read | Default In |
| :--- | :---: | :---: | :---: | :--- |
| **Read Uncommitted** | Yes | Yes | Yes | — |
| **Read Committed** | No | Yes | Yes | **PostgreSQL**, **MSSQL** |
| **Repeatable Read** | No | No | Yes *(PG MVCC prevents!)* | **MySQL (InnoDB)** |
| **Serializable** | No | No | No | Opt-in (retries on `40001`!) |

### 🔴 Hard — MVCC Internals, Race Conditions & Deadlocks
- **PostgreSQL MVCC (Heap Tuples):** Stores row versions directly in heap pages with **`xmin`** (creator TX ID), **`xmax`** (updater/deleter TX ID; `0` if alive), and **`t_ctid`** (pointer to newer version). **Readers never block writers; writers never block readers!**
  - **Table Bloat & `VACUUM`:** Updates create **dead tuples** until autovacuum marks space reusable! **HOT (Heap-Only Tuples)** skips updating indexes when non-indexed columns change and new tuple fits on the same page.
  - **MySQL InnoDB Difference:** InnoDB updates rows in-place and stores old versions in **Undo Logs**.
- **Double-Spend / Concurrent Wallet Deduction Fix:**
  - **Pessimistic (`FOR UPDATE`):** Ideal for **high contention** (hot merchant wallet):
    ```sql
    BEGIN;
    SELECT balance FROM wallets WHERE id = $1 FOR UPDATE;
    -- check balance >= amount in app (or atomic conditional UPDATE below!)
    UPDATE wallets SET balance = balance - $2 WHERE id = $1 AND balance >= $2;
    COMMIT;
    ```
  - **Optimistic Locking (`version` column):** Ideal for **low contention** (zero lock wait, zero deadlock):
    `UPDATE dossiers SET notes = $1, version = version + 1 WHERE id = $2 AND version = $3;` → check `affectedRows === 1`, else throw **`409 Conflict`**!
- **Deadlock Prevention:** If TX1 locks Wallet A → B and TX2 locks Wallet B → A, deadlock! **Always acquire locks in deterministic ascending ID order (`min(id)` first, then `max(id)`).** Keep transactions **short** — **NEVER call an external HTTP API (Binance/Razorpay) inside an open SQL transaction!**

---

## 4. Indexing Internals, `EXPLAIN ANALYZE` & Cross-Dialect Portability (`Matchcare`)

### 🟢 Easy — What Is an Index (and Why Not Index Every Column)?
An index is a **B-Tree** (balanced sorted search tree — `O(log n)` lookup, like a book's back index) enabling fast reads without scanning every row.
- **Cost of Over-Indexing:** Every `INSERT`/`UPDATE`/`DELETE` must update *all* indexes on that table (slower writes, more RAM/disk/WAL!).

### 🟡 Medium — Composite Index Leftmost Prefix & Covering Indexes
For `CREATE INDEX idx_orders ON orders (tenant_id, status, created_at DESC);`:
- ✅ `WHERE tenant_id = $1`
- ✅ `WHERE tenant_id = $1 AND status = 'OPEN'`
- ✅ `WHERE tenant_id = $1 AND status = 'OPEN' ORDER BY created_at DESC`
- ❌ `WHERE status = 'OPEN'` *(missing leftmost `tenant_id` → full scan!)*
- **Rule:** Put **equality (`=`) columns first**, **sort/range (`ORDER BY`, `>`, `<`) last**.
- **Covering Index (`INCLUDE`):** `CREATE INDEX ... ON orders (tenant_id, status) INCLUDE (amount);` → **Index-Only Scan** (never fetches heap table pages — relies on PostgreSQL **Visibility Map**!).
- **Specialized PG Indexes:** `GIN` (JSONB, arrays, full-text), `Partial Index` (`WHERE status = 'PENDING'` — tiny & fast!), **Functional Index** (`LOWER(email)` — wrapping an indexed column like `WHERE LOWER(email) = $1` *breaks* a normal index!).

### 🔴 Hard — Reading `EXPLAIN (ANALYZE, BUFFERS)` & MySQL ↔ MSSQL (`Matchcare`)
- **`Seq Scan`** on big selective table → missing/wrong index or mismatched column type (`varchar` param vs `int` column!).
- **`Rows Removed by Filter: 980000`** → bad column order in composite index.
- **`Sort Method: external merge Disk`** → missing sort index or `work_mem` too low.
- **`Heap Fetches: 50000`** on Index-Only Scan → table needs `VACUUM` to update Visibility Map!
- **MySQL ↔ MSSQL Portability Pitfalls (`Matchcare` Real Experience!):**
  - Pagination: `LIMIT x OFFSET y` (MySQL) vs `OFFSET y ROWS FETCH NEXT x ROWS ONLY` (MSSQL — *requires `ORDER BY`!*).
  - Upsert: `INSERT ... ON DUPLICATE KEY UPDATE` (MySQL) vs `MERGE` (MSSQL).
  - Unique Nullable: MySQL/PG allow multiple `NULL`s; default MSSQL allows only **one** (use filtered unique index `WHERE col IS NOT NULL`!).
  - Collation & Booleans: case sensitivity defaults; `TINYINT(1)` vs `BIT`; backticks `` `col` `` vs `[col]`.

---

## 5. MongoDB Internals, ESR Rule, Aggregations & Mongoose

### 🟢 Easy — Collections, Documents & Embedding vs Referencing
- **Embed** (1:few, read together, bounded size): user shipping address, order line-item snapshot.
- **Reference** (1:many/unbounded, mutated independently, shared): `MockHero` exam questions ↔ attempt answers!
- **16 MB BSON Limit:** Never store unbounded arrays (comments, audit logs, thousands of chat messages) inside one document!

### 🟡 Medium — ESR Rule (Compound Index Law!) & `.lean()`
**E**quality → **S**ort → **R**ange:
```js
// Query:
db.orders.find({ tenantId: 't1', status: 'active', total: { $gt: 100 } }).sort({ createdAt: -1 });
// ✅ Optimal Index (ESR):
db.orders.createIndex({ tenantId: 1, status: 1, createdAt: -1, total: 1 });
// ❌ Wrong (ERS): { status: 1, total: 1, createdAt: -1 } → forces blocking in-memory SORT (100MB RAM cap!)
```
- **Check `.explain('executionStats')`:** Verify **`IXSCAN`** (never `COLLSCAN`), no blocking `SORT` stage, and `totalDocsExamined ≈ nReturned`!
- **Mongoose `.lean()`:** Skips hydrating heavy Mongoose Document wrappers → plain JS objects (**2–5× faster, lower RAM**; trade-off: no `.save()`, virtuals, or getters!).

### 🔴 Hard — Aggregation Optimization, WiredTiger & Multi-Doc Transactions
- **Pipeline Ordering:** Place **`$match` and `$project` first** so Mongo uses indexes before `$group`/`$lookup`/`$unwind`.
- **100 MB Memory Cap:** Blocking `$sort` / `$group` stages fail past 100 MB unless indexed via ESR or `{ allowDiskUse: true }` (spills to slow disk!).
- **Avoid `$lookup` on huge unindexed foreign fields** — always index the foreign field!
- **WiredTiger Engine:** Document-level locking + compression + internal RAM cache (~50% RAM - 1 GB). Note: MongoDB multi-document ACID transactions require a **Replica Set** (never leave them long-running!).

---

## 6. ORM Pitfalls (N+1, Transactions, Migrations)

### 🟢 Easy — What Is the N+1 Query Problem?
Fetching 100 parent rows (`1` query), then looping to fetch each child (`100` separate queries = **`101` round-trips!**).
```ts
// ❌ N+1
const tenants = await tenantRepo.find();
for (const t of tenants) t.license = await licenseRepo.findOneBy({ tenantId: t.id });

// ✅ Fix: 1 JOIN (or batched WHERE IN)
const tenants = await tenantRepo
  .createQueryBuilder('t')
  .leftJoinAndSelect('t.license', 'l')
  .getMany();
```

### 🟡 Medium — Hidden ORM Traps
- **`leftJoinAndSelect` + Pagination Trap (TypeORM!):** Joining a 1:many relation with `.take(20)`/`.skip(0)` can return fewer parent rows or slow subquery overhead — split ID lookup + hydration when paginating 1:many joins!
- **Auto-`synchronize: true` in Production:** **FORBIDDEN!** One entity rename silently **drops columns and destroys prod data!** Always use versioned migrations (`up`/`down`) and **Expand → Backfill → Contract**.

### 🔴 Hard — Batched Multi-Tenant Migrations (`Matchcare`)
Running migrations across 200 isolated tenant DBs needs: (1) concurrency cap (e.g., `migrate:batched5`), (2) idempotent migration-history table per DB, (3) `--onErrorAbort` stop-on-failure flag, (4) dry-run + automated pre-migration backups!

---

## 7. Caching Deep Dive: L1 LRU + L2 Redis, Memcached & Distributed Locks

### 🟢 Easy — Why Cache & Redis vs Memcached
```mermaid
flowchart LR
    Req["API Request"] --> L1{"L1: In-Memory\nBounded LRU\n(~0.05ms)"}
    L1 -- "Hit" --> Resp["Return Data"]
    L1 -- "Miss" --> L2{"L2: Redis\nCluster\n(~1–3ms)"}
    L2 -- "Hit" --> FillL1["Fill L1\n(short TTL)"] --> Resp
    L2 -- "Miss" --> DB[("Database\n(~10–80ms)")]
    DB --> FillBoth["Write L2 + L1\n(TTL + Jitter)"] --> Resp
    Pub["Redis Pub/Sub\nInvalidation"] -. "evict stale key" .-> L1
```

| Feature | Redis | Memcached |
| :--- | :--- | :--- |
| Structures | Strings, Hashes, Lists, Sets, Sorted Sets, Streams, HyperLogLog | Simple key-value strings only |
| Persistence | RDB snapshots + AOF log | None (volatile RAM only) |
| HA / Cluster | Primary-Replica + Sentinel + Cluster | Client-side consistent hashing |
| Threading | Single-threaded commands (+ I/O threads) | Multi-threaded |
| Best For | Locks, rate limits, leaderboards, Socket.IO adapter, sessions, L2 | Ultra-simple large object caching |

### 🟡 Medium — Write Strategies & Eviction Policies
- **Cache-Aside (Lazy — Most Common):** Read checks cache → miss reads DB → populates cache. **On Write: Update DB FIRST → DELETE cache key!** *(Never update cache before DB — concurrent writes cause stale overwrite!)*
- **Write-Through:** Write to cache + DB synchronously (consistent, higher write latency).
- **Write-Back (Write-Behind):** Write to cache, flush async to DB (fastest, risk of data loss on crash!).
- **Eviction Policy Trap:** Set `allkeys-lru` on **cache-only** Redis. **NEVER** enable eviction on a Redis holding queues/BullMQ/locks (`noeviction`!) — Redis will silently delete queued jobs when RAM fills!
- **Redis `KEYS *` Ban:** Single-threaded `O(N)` command freezes Redis for seconds! Always use cursor-based **`SCAN`**.

### 🔴 Hard — The 3 Cache Failure Modes & Distributed Locking Debate (`Redlock`)
1. **Cache Stampede (Thundering Herd):** Hot key expires → 1,000 requests hit DB simultaneously → **Fix:** Singleflight / mutex lock (`SET lock:key token NX PX 5000`), **TTL jitter**, background refresh.
2. **Cache Penetration:** Queries for non-existent IDs (`id = -999`) bypass cache forever → **Fix:** Cache negative sentinel briefly (30–60s) or **Bloom Filter**.
3. **Cache Avalanche:** Thousands of keys expire together (or Redis dies) → **Fix:** Random **TTL jitter**, L1 fallback cache, Redis Sentinel/Cluster, circuit breaker.
4. **Safe Redis Distributed Lock + Release (Lua!):**
   ```lua
   -- Safe unlock: delete ONLY if caller still owns the unique token!
   if redis.call("GET", KEYS[1]) == ARGV[1] then
     return redis.call("DEL", KEYS[1])
   else
     return 0
   end
   ```
   - **Senior Gold (Martin Kleppmann vs Redlock!):** Distributed locks using wall-clock leases (like Redis `SET NX PX` / Redlock) are **unsafe for strict correctness** (e.g., financial double-spend!) if a Node GC pause or network delay outlives the TTL, letting Client B acquire the lock while Client A resumes thinking it still holds it! Use **fencing tokens** (monotonically increasing token verified by storage DB) or SQL ACID constraints (`UNIQUE` / `FOR UPDATE`) for correctness, and Redis locks only for **efficiency** (avoiding duplicate cron work).

---

## 8. Recommended Docs & Real-World Scaling Case Studies
- **Use The Index, Luke! (Markus Winand):** https://use-the-index-luke.com/ — *Best free SQL indexing & B-Tree performance guide on the internet.*
- **PostgreSQL Official — Chapter 13: Concurrency Control (MVCC):** https://www.postgresql.org/docs/current/mvcc.html — *Definitive reference on isolation levels, row locks, & deadlocks.*
- **PostgreSQL Official — `pageinspect`:** https://www.postgresql.org/docs/current/pageinspect.html — *Inspect raw `xmin`, `xmax`, and `t_ctid` heap tuples.*
- **Figma Engineering — How Figma's Databases Team Lived to Tell the Scale:** https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale — *Famous 100× PostgreSQL scaling case study: vertical partitioning → logical sharding → physical sharding via custom `DBProxy` & "Colos".*
- **Discord Engineering — How Discord Stores Trillions of Messages:** https://discord.com/blog/how-discord-stores-trillions-of-messages — *Evolution from MongoDB → Cassandra (GC p99 spikes) → ScyllaDB + Rust data services.*
- **Slack Engineering — Scaling Datastores with Vitess:** https://slack.engineering/ — *How Slack horizontally sharded MySQL hotspots dynamically via Vitess (`VTGate`).*
- **Redis Official — Distributed Locks Pattern:** https://redis.io/docs/latest/develop/use/patterns/distributed-locks/ — *Single-instance `SET NX PX` + Lua unlock + Redlock algorithm.*
- **Martin Kleppmann — How to Do Distributed Locking:** https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html — *Classic critique explaining GC pauses, clock skew, and fencing tokens.*

---

## 9. Top Frequently Asked Interview Questions & Live Drills (Easy → Hard)

### 🟢 Easy — Warm-Up Q&A

<details>
<summary>🟢 Q1: Compare `DELETE`, `TRUNCATE`, and `DROP` in SQL.</summary>

**Answer:** `DELETE` removes selected rows via `WHERE` (DML, fires triggers, slower, leaves bloat). `TRUNCATE` drops all rows instantly by deallocating pages (resets sequences, no `WHERE`). `DROP` destroys the entire table definition, indexes, and data.
</details>

<details>
<summary>🟢 Q2: What is the difference between `WHERE` and `HAVING`?</summary>

**Answer:** `WHERE` filters individual rows **before** `GROUP BY` (cannot use `COUNT()`/`SUM()`). `HAVING` filters grouped aggregate buckets **after** `GROUP BY` (e.g., `HAVING COUNT(*) > 5`).
</details>

<details>
<summary>🟢 Q3: Explain `INNER JOIN` vs `LEFT JOIN` — and the classic `WHERE` trap.</summary>

**Answer:** `INNER JOIN` returns only matching pairs. `LEFT JOIN` returns all left rows (`NULL` for unmatched right columns). **Trap:** Adding `WHERE r.status = 'PAID'` after a `LEFT JOIN` discards all `NULL` right rows, silently turning it into an `INNER JOIN` — put that filter in the **`ON`** clause!
</details>

<details>
<summary>🟢 Q4: When do you embed vs reference documents in MongoDB?</summary>

**Answer:** **Embed** for 1:few data read together and bounded in size (address, order snapshot). **Reference** for 1:many / unbounded arrays (16 MB BSON limit!), frequently updated shared entities, or cross-entity reuse (`MockHero` question bank).
</details>

<details>
<summary>🟢 Q5: Give 3 differences between Redis and Memcached.</summary>

**Answer:** (1) Redis supports rich data structures (Hashes, Lists, Sets, Sorted Sets, Streams); Memcached is simple strings only. (2) Redis supports persistence (RDB/AOF) & native HA (Sentinel/Cluster); Memcached is pure volatile RAM. (3) Memcached is multi-threaded; Redis executes commands single-threadedly (plus I/O threads).
</details>

---

### 🟡 Medium — Everyday Engineering Q&A

<details>
<summary>🟡 Q6: Why does `SELECT * FROM users WHERE id NOT IN (SELECT user_id FROM banned)` return ZERO rows sometimes?</summary>

**Answer:** If *even one row* in `banned.user_id` is `NULL`, `id != NULL` evaluates to `UNKNOWN`, collapsing the entire `NOT IN` filter to false/empty! Always use **`NOT EXISTS`** (or filter `WHERE user_id IS NOT NULL` inside subquery).
</details>

<details>
<summary>🟡 Q7: Explain the B-Tree leftmost prefix rule with an example.</summary>

**Answer:** An index on `(tenant_id, status, created_at)` speeds up queries filtering `(tenant_id)`, `(tenant_id, status)`, or `(tenant_id, status, created_at)`. It **cannot** efficiently seek on `(status)` alone or `(created_at)` alone because rows are sorted first by `tenant_id`!
</details>

<details>
<summary>🟡 Q8: Explain the MongoDB ESR rule + why `.lean()` matters in Mongoose.</summary>

**Answer:** Order compound index fields **E**quality → **S**ort → **R**ange so Mongo performs an `IXSCAN` returning pre-sorted results without hitting the 100 MB in-memory sort limit. `.lean()` returns plain JS objects (skipping Mongoose document hydration, getters, and `.save()`), making read queries **2–5× faster** with much lower RAM.
</details>

<details>
<summary>🟡 Q9: Why should we "Update DB then DELETE cache" instead of updating the cache directly?</summary>

**Answer:** Under concurrent writes: Request A writes DB v1 → Request B writes DB v2 → Request B sets cache v2 → slow Request A overwrites cache back to **stale v1**! Deleting the key forces the next reader to load the authoritative DB v2 (and saves RAM for cold keys).
</details>

<details>
<summary>🟡 Q10: What is the N+1 query problem and how do you fix it in TypeORM / Mongoose?</summary>

**Answer:** Fetching N parent records in 1 query and then running 1 query *per child* inside a loop (`1 + N` round-trips). Fix via `leftJoinAndSelect` / SQL `JOIN` / batched `WHERE id IN (...)` in TypeORM, or batched `$in` / targeted `$lookup` in MongoDB.
</details>

<details>
<summary>🟡 Q11: Why is `KEYS *` banned in production Redis, and what should `maxmemory-policy` be on a BullMQ/queue Redis?</summary>

**Answer:** `KEYS *` is single-threaded `O(N)` and blocks *all* Redis commands for seconds — use cursor-based **`SCAN`**. On a queue/lock Redis (BullMQ/locks), set **`noeviction`** so Redis never silently deletes queued jobs when RAM fills! Use `allkeys-lru` *only* on dedicated cache instances.
</details>

---

### 🔴 Hard — Senior Internals, Live SQL & Failure Scenarios

<details>
<summary>🔴 Q12: How does PostgreSQL MVCC work (`xmin`, `xmax`, `VACUUM`, HOT), and why does a giant `Index Only Scan` still show `Heap Fetches`?</summary>

**Answer:** Updates create new physical row tuples (`xmin` = new TX, old tuple `xmax` = updating TX). Readers check visibility against their TX snapshot so readers never block writers. `VACUUM` cleans dead tuples and updates the **Visibility Map (VM)**; if a page isn't marked all-visible yet, an `Index Only Scan` must still visit the heap to verify MVCC visibility (`Heap Fetches > 0`). **HOT** chains non-indexed column updates on the same page, skipping index updates!
</details>

<details>
<summary>🔴 Q13: Contrast Pessimistic (`FOR UPDATE`) vs Optimistic (`version`) locking — and how do you prevent deadlocks?</summary>

**Answer:** `FOR UPDATE` locks rows inside a transaction until `COMMIT` (best for **high contention** like hot wallets in `Cordly.io`). Optimistic locking checks `WHERE id = $1 AND version = $2` without holding locks (best for **low contention** like dossier edits in `Matchcare`; returns `409` on conflict). Prevent deadlocks by **acquiring locks in deterministic sorted ID order** and **never making external HTTP calls inside an open SQL transaction**.
</details>

<details>
<summary>🔴 Q14: Design a multi-pod L1 In-Memory LRU + L2 Redis cache invalidation flow (`Matchcare`).</summary>

**Answer:** Read checks L1 (~0.05ms) → miss checks L2 Redis (~1–3ms) → miss reads DB, writes L2 + L1 with TTL jitter. On write (e.g., tenant feature flags/CASL update on Pod A): **Update DB → `DEL` L2 key → `PUBLISH` invalidation event on Redis Pub/Sub** → Pods B, C, D subscribe and evict their stale local L1 entries immediately! *(Plus short L1 TTL of 30–60s as safety net if a Pub/Sub message drops!)*
</details>

<details>
<summary>🔴 Q15: Explain Cache Stampede, Penetration, and Avalanche — and one concrete fix for each.</summary>

**Answer:** **Stampede:** 1 hot key expires, 1k requests hammer DB → **singleflight mutex lock** or background refresh. **Penetration:** invalid IDs miss forever → **cache null sentinel (short TTL)** or **Bloom Filter**. **Avalanche:** many keys expire together or Redis crashes → **TTL jitter**, L1 fallback, Sentinel/Cluster HA.
</details>

<details>
<summary>🔴 Q16: Why does Martin Kleppmann argue Redis distributed locks (Redlock) are unsafe for financial correctness?</summary>

**Answer:** Because Redis leases depend on **wall-clock timers & bounded delays**. If Client A acquires lock, pauses 10s due to a Node GC / network hiccup, the TTL expires → Client B acquires the lock and writes → Client A resumes thinking it still owns the lock and overwrites B! For **correctness** (money/ledgers), use **fencing tokens** verified by storage or SQL ACID (`UNIQUE`, `FOR UPDATE`).
</details>

<details>
<summary>🔴 Q17: Why did Figma build custom PostgreSQL sharding (`Colos` + `DBProxy`) & Discord leave Cassandra for ScyllaDB?</summary>

**Answer:** **Figma** kept Postgres (avoiding rewrite risks) by first vertically partitioning independent tables, then implementing **logical sharding** via `DBProxy` (catching bad cross-shard queries on one DB first!) before **physical sharding** related tables together ("Colos") so joins stayed local! **Discord** hit JVM garbage-collection p99 latency spikes & compaction overhead in Cassandra at trillions of messages, migrating to **ScyllaDB (C++, no JVM GC)** + Rust data services.
</details>

<details>
<summary>🔴 Q18: Live SQL Drill — Write a query returning the **2nd most recent order per tenant** using Window Functions (NOT correlated subquery).</summary>

```sql
WITH ranked AS (
  SELECT id, tenant_id, amount, created_at,
         ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY created_at DESC, id DESC) AS rn
  FROM orders
)
SELECT id, tenant_id, amount, created_at
FROM ranked
WHERE rn = 2;
```
**Edge case:** Adding `, id DESC` tie-breaker guarantees deterministic ordering when two orders share identical `created_at` timestamps!
</details>

---

## ✅ Day 3 Mastery Checklist (Easy → Hard)
- [ ] `🟢 Easy:` SQL vs NoSQL, Normalization, `DELETE`/`TRUNCATE`/`DROP`, `WHERE` vs `HAVING`, SQL execution order, `LEFT JOIN` trap, Embed vs Reference, Redis vs Memcached
- [ ] `🟡 Medium:` `NOT EXISTS` vs `NOT IN` NULL bug, B-Tree leftmost prefix, covering/partial indexes, MongoDB ESR + `.lean()`, Cache-Aside write order, N+1 fixes, `SCAN` vs `KEYS *`, `noeviction` vs `allkeys-lru`
- [ ] `🔴 Hard:` `UUIDv7` vs `UUIDv4`, soft-delete partial unique index, Window Functions (`DENSE_RANK`/`LAG`), PG MVCC (`xmin`/`xmax`/`VACUUM`/HOT), `EXPLAIN ANALYZE`, MySQL↔MSSQL portability (`Matchcare`), L1+L2 Pub/Sub invalidation, Stampede/Penetration/Avalanche, Redlock/fencing tokens, Figma/Discord/Slack case studies

[← 03 NestJS & Backend APIs](03-nestjs-and-backend-apis.md) | [Next: 05 Real-Time & Async →](05-realtime-async-and-integrations.md)

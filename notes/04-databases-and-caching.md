[← 03 NestJS & Backend APIs](03-nestjs-and-backend-apis.md) | [🏠 Master README](../README.md) | [Next: 05 Real-Time & Async →](05-realtime-async-and-integrations.md)

# 04 — Databases & Hybrid Caching

> **Day 3 • ~4 hrs • Priority: CRITICAL (Expect live SQL/index/cache grilling in every Senior round!)**  
> **CV Tie-In:** `PostgreSQL`, `MongoDB`, `MySQL`, `MSSQL`, `TypeORM`, `Mongoose`, `Redis (L1/L2 Caching)`, `Memcached`, `Firebase` — *Matchcare, Cordly.io, MockHero, Edviro*

---

## 1. SQL vs NoSQL — Trade-Off Matrix (How to Choose!)

| Dimension | Relational (`PostgreSQL`, `MySQL`, `MSSQL`) | Document (`MongoDB`) |
| :--- | :--- | :--- |
| Schema | Strict, enforced migrations | Flexible schema-on-read (validate via Mongoose/Zod) |
| Joins & Relations | Native, optimized joins & FKs | `$lookup` (avoid heavy multi-collection joins; embed/denormalize!) |
| Transactions | Strong multi-row ACID by default | Multi-doc ACID supported (replica sets), higher overhead |
| Best For (CV Examples) | Multi-tenant SaaS billing/CRM/dossiers (`Matchcare`), **financial ledgers/orders (`Cordly.io`)** | Polymorphic content, exam questions/attempts (`MockHero`), catalogs, logs |
| Scaling | Vertical + Read Replicas + Partitioning + Sharding (Citus/Vitess) | Built-in Horizontal Sharding + Replica Sets |

---

## 2. Relational Mastery: ACID, MVCC & Isolation Levels

- **A**tomicity: All-or-nothing transaction.
- **C**onsistency: Constraints, FKs, invariants always preserved.
- **I**solation: Concurrent transactions don't corrupt each other.
- **D**urability: Committed writes survive crashes (WAL — Write-Ahead Log).

### Read Phenomena & SQL Isolation Levels

| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read | Default DB |
| :--- | :---: | :---: | :---: | :--- |
| **Read Uncommitted** | Possible | Possible | Possible | — |
| **Read Committed** | Prevented | Possible | Possible | **PostgreSQL**, **MSSQL** |
| **Repeatable Read** | Prevented | Prevented | Possible *(PG MVCC prevents!)* | **MySQL (InnoDB)** |
| **Serializable** | Prevented | Prevented | Prevented | Opt-in (highest lock/retry cost) |

- **MVCC (Multi-Version Concurrency Control):** Readers **do not block writers**, and writers **do not block readers**! PostgreSQL keeps row tuples with `xmin`/`xmax` transaction IDs; `VACUUM` cleans dead tuples.
- **Preventing Race Conditions (Double-Spend / Double-Booking!):**
  - **Pessimistic Locking:** `SELECT balance FROM wallets WHERE id = $1 FOR UPDATE;` (locks row until `COMMIT` — use consistent lock ordering by `id` to prevent **deadlocks**!).
  - **Optimistic Locking:** Add a `version` column: `UPDATE wallets SET balance = $1, version = version + 1 WHERE id = $2 AND version = $3;` (check `affectedRows === 1`, else retry / throw `409 Conflict`).

---

## 3. Indexing Internals & Query Optimization

### B-Tree Composite Index — The Leftmost Prefix Rule!
If you create `CREATE INDEX idx_orders_user_status_created ON orders (user_id, status, created_at DESC);`:
- ✅ `WHERE user_id = $1` (uses index)
- ✅ `WHERE user_id = $1 AND status = 'OPEN'` (uses index)
- ✅ `WHERE user_id = $1 AND status = 'OPEN' ORDER BY created_at DESC` (index scan, zero sort!)
- ❌ `WHERE status = 'OPEN'` (misses leftmost `user_id` → full table scan!)
- **Rule of Thumb (Equality → Range/Sort):** Put **equality (`=`) columns first**, then **sort / range (`>`, `<`, `BETWEEN`) columns last**!
- **Covering Index (`INCLUDE` in PG):** `CREATE INDEX ... ON orders (user_id, status) INCLUDE (amount);` → **Index-Only Scan** (never touches heap table pages!).
- **Other PG Indexes:** `GIN` (JSONB, arrays, full-text search), `Hash` (`=` only), **Partial Index** (`WHERE status = 'PENDING'` — tiny & ultra-fast!).

### Reading `EXPLAIN (ANALYZE, BUFFERS)` Red Flags
- `Seq Scan` on a large table with selective `WHERE` → missing/wrong index (or wrapped column like `LOWER(email)` without functional index!).
- `Rows Removed by Filter: 980000` → composite index column order wrong.
- `Buffers: read=...` huge vs `hit=...` → cold cache or excessive pages scanned.
- `Sort Method: external merge Disk` → `work_mem` exceeded / missing index on `ORDER BY`.

```sql
-- ❌ Slow offset pagination (scans & throws away 100,000 rows!)
SELECT * FROM orders WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 20 OFFSET 100000;

-- ✅ Fast cursor / keyset pagination (O(log n) index seek!)
SELECT id, amount, status, created_at
FROM orders
WHERE tenant_id = $1 AND (created_at, id) < ($2, $3)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```

### Cross-Dialect Portability (`Matchcare`: MySQL ↔ MSSQL!)
Real pitfalls you can speak to directly:
- **Pagination:** MySQL `LIMIT x OFFSET y` vs MSSQL `OFFSET y ROWS FETCH NEXT x ROWS ONLY` (MSSQL requires `ORDER BY`!).
- **Upsert:** MySQL `INSERT ... ON DUPLICATE KEY UPDATE` vs MSSQL `MERGE`.
- **String Collation:** MySQL/MSSQL default case-insensitive collations vs PostgreSQL case-sensitive `=`!
- **Identifiers & Types:** Backticks `` `col` `` vs brackets `[col]`; `TINYINT(1)`/`BOOLEAN` vs `BIT`; `DATETIME` precision differences.
- **UUIDs:** Random UUIDv4 fragments clustered B-Tree primary keys (page splits!) — prefer **UUIDv7** (time-ordered) or `BIGINT` PK + indexed UUID external ID.

---

## 4. MongoDB Internals & Mongoose Optimization

- **Storage Engine (WiredTiger):** Document-level concurrency control + prefix/Snappy compression + internal RAM cache (~50% RAM - 1 GB).
- **ESR Rule (MongoDB Composite Index Law):**
  1. **E**quality fields first (`{ tenantId: 1, status: 1 }`)
  2. **S**ort fields second (`{ createdAt: -1 }`)
  3. **R**ange fields last (`{ score: { $gte: 50 } }`)
- **Aggregation Pipeline Best Practices:**
  - Always put **`$match` and `$project` as early as possible** (so `$match` uses indexes before `$group`/`$lookup`!).
  - Use **`.lean()`** in Mongoose read-only queries (skips hydrating heavy Mongoose Document instances → **2–5x faster & much lower RAM!**).
  - Never allow unbounded arrays inside a single document (**16 MB BSON limit** — e.g., store `MockHero` exam attempt answers in a separate collection when large/unbounded!).
- **Schema Design Decision:**
  - **Embed** when 1:few, read together, rarely mutated independently (e.g., user address, order line-item snapshot).
  - **Reference** when 1:many/unbounded, updated frequently, or shared across entities (e.g., `MockHero` questions vs exams).

```ts
// Check query plan in mongosh:
// db.attempts.find({ tenantId, status: 'COMPLETED' }).sort({ createdAt: -1 }).explain('executionStats')
// Verify winningPlan uses IXSCAN (NOT COLLSCAN) and totalDocsExamined ≈ nReturned!
```

---

## 5. TypeORM & Mongoose: The N+1 Query Problem

```ts
// ❌ N+1 Problem: 1 query for 100 tenants + 100 separate queries for licenses!
const companies = await companyRepo.find();
for (const c of companies) {
  c.license = await licenseRepo.findOne({ where: { companyId: c.id } });
}

// ✅ Fix: Single JOIN / eager batching (`IN (...)`) or QueryBuilder
const companies = await companyRepo
  .createQueryBuilder('c')
  .leftJoinAndSelect('c.license', 'l')
  .where('c.active = :active', { active: true })
  .getMany();
```

---

## 6. Hybrid Multi-Tier Caching: L1 In-Memory LRU + L2 Redis (+ Memcached)

```mermaid
flowchart LR
    Req["API Request"] --> L1{"L1: In-Memory\nBounded LRU\n(~0.05ms)"}
    L1 -- "Hit" --> Resp["Return Data"]
    L1 -- "Miss" --> L2{"L2: Redis\nCluster\n(~1–3ms)"}
    L2 -- "Hit" --> FillL1["Populate L1\n(short TTL)"] --> Resp
    L2 -- "Miss" --> DB[("Database\n(~10–80ms)")]
    DB --> FillBoth["Write L2 + L1\n(TTL + Jitter)"] --> Resp
    Pub["Redis Pub/Sub\nInvalidation Event"] -. "evict key" .-> L1
```

### Redis vs Memcached (Asked Directly Because Both Are On Your CV!)

| Feature | Redis | Memcached |
| :--- | :--- | :--- |
| Data Structures | Strings, Hashes, Lists, Sets, Sorted Sets, Streams, HyperLogLog, Bitmaps | Strings (key-value blobs) only |
| Persistence | RDB snapshots + AOF (Append-Only File) | None (pure volatile RAM) |
| Replication / HA | Primary-Replica + Sentinel + Cluster | Client-side consistent hashing only |
| Threading | Single-threaded command loop (+ I/O threads) | Multi-threaded |
| Best For | Distributed locks, rate limiters, Socket.IO adapter, leaderboards, sessions, L2 cache | Ultra-simple high-throughput static object caching |

### The 3 Classic Cache Failure Modes (MUST Know!)
1. **Cache Stampede (Thundering Herd):** Hot key expires → 1,000 concurrent requests hammer DB simultaneously.
   - **Fixes:** Singleflight / mutex lock (`SET lock:key 1 NX EX 5`), **TTL jitter** (`ttl + random(0, 60)`), or probabilistic early expiration / background refresh.
2. **Cache Penetration:** Malicious requests query non-existent IDs (`id = -999`), bypassing cache straight to DB.
   - **Fixes:** Cache negative/null sentinel briefly (`TTL 30–60s`) or put a **Bloom Filter** in front.
3. **Cache Avalanche:** 10,000 keys expire at the exact same second (or Redis crashes).
   - **Fixes:** Random **TTL jitter**, L1 fallback cache, Redis Sentinel/Cluster HA, circuit breaker.

### Key Eviction & Write Strategies
- **Cache-Aside (Lazy Loading):** App checks cache → miss → reads DB → populates cache. On write: **Update DB FIRST, then DELETE cache key** *(never update cache before DB — risks stale race overwrite!)*.
- **Eviction Policy:** Set `maxmemory-policy allkeys-lru` (or `volatile-lru`) for cache-only Redis. **Never** use eviction on Redis storing BullMQ jobs/locks (`noeviction` on queue instance!).
- **Multi-Pod L1 Invalidation (`Matchcare`):** When Pod A updates tenant feature flags/CASL rules, Pod A updates DB → deletes Redis key → **publishes invalidation message on Redis Pub/Sub** so Pods B, C, D immediately evict their stale L1 LRU entry!

---

## 7. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: On a write, why do we "Update DB then DELETE cache" instead of "Update DB then UPDATE cache"?</summary>

**Answer:** Two reasons: (1) Under concurrency, Request A writes DB (v1), Request B writes DB (v2), Request B updates cache (v2), then slow Request A overwrites cache back to stale v1! Deleting the cache key lets the next read load the true v2. (2) Lazy population avoids wasting RAM caching keys nobody reads immediately.
</details>

<details>
<summary>❓ Q2: Why can adding an index actually make your application SLOWER?</summary>

**Answer:** Every `INSERT`, `UPDATE`, and `DELETE` must also update every B-Tree index on that table (write amplification + extra disk/RAM/WAL). Over-indexing write-heavy tables (like `Cordly.io` tick/order logs) degrades throughput and bloats buffer pool RAM.
</details>

<details>
<summary>❓ Q3: Explain `SELECT ... FOR UPDATE` vs optimistic locking (`version` column) for wallet balance deduction.</summary>

**Answer:** Pessimistic `FOR UPDATE` acquires an exclusive row lock inside a transaction so concurrent writers wait—ideal for **high contention** (hot merchant wallet) where retries would thrash. Optimistic locking reads without locking and checks `WHERE id = $1 AND version = $2` on update—ideal for **low contention** (editing a form/profile) with better throughput and zero deadlock risk.
</details>

<details>
<summary>❓ Q4: In Redis, why is `KEYS *` forbidden in production? What do you use instead?</summary>

**Answer:** Redis executes commands on a single main thread. `KEYS *` is **O(N)** blocking—on millions of keys it freezes Redis for seconds, triggering cascading timeouts and cluster failovers across every microservice! Always use cursor-based **`SCAN`** (incremental, non-blocking) or track related keys in a Redis `SET` / namespace version tag.
</details>

<details>
<summary>❓ Q5: Why do we use `.lean()` in Mongoose read queries, and what is the one catch?</summary>

**Answer:** `.lean()` returns plain JavaScript objects instead of full Mongoose `Document` instances (no getters/setters/change-tracking/save() method), cutting CPU and memory significantly (often 2–5x faster). The catch: **getters, virtuals, and `.save()` won't exist** on returned objects, so only use it on read-only endpoints.
</details>

<details>
<summary>❓ Q6: Explain the MongoDB ESR rule with an example.</summary>

**Answer:** **E**quality → **S**ort → **R**ange. For `find({ tenantId: X, status: 'PAID', amount: { $gt: 100 } }).sort({ createdAt: -1 })`, the optimal index is **`{ tenantId: 1, status: 1, createdAt: -1, amount: 1 }`**. Putting `amount` before `createdAt` forces an in-memory blocking sort!
</details>

---

## ✅ Day 3 Checklist
- [ ] Can explain ACID, MVCC, isolation levels & optimistic vs pessimistic locking
- [ ] Can design composite B-Tree indexes (leftmost prefix + covering `INCLUDE`) & read `EXPLAIN ANALYZE`
- [ ] Can explain cursor vs offset pagination & MySQL↔MSSQL dialect pitfalls (`Matchcare`)
- [ ] Know MongoDB ESR rule, `.lean()`, and embed vs reference trade-offs
- [ ] Can draw L1 LRU + L2 Redis + Pub/Sub invalidation and explain Stampede/Penetration/Avalanche

[← 03 NestJS & Backend APIs](03-nestjs-and-backend-apis.md) | [Next: 05 Real-Time & Async →](05-realtime-async-and-integrations.md)

---
title: "Databases, MVCC, Indexing & Scaling"
category: "Data"
priority: "CRITICAL"
readTime: "14 min"
labLink: "/code-vault"
tags: ["PostgreSQL", "MVCC", "Isolation Levels", "Indexes", "EXPLAIN ANALYZE", "Sharding", "Replication Lag", "MongoDB"]
---

# Databases, Transactions, MVCC, Indexing & Scaling

## ACID & Isolation Levels — Exact Anomaly Matrix

| Isolation Level | Dirty Read | Non-Repeatable Read | Phantom Read | Write Skew | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `READ UNCOMMITTED` | Possible (PG treats as RC) | Possible | Possible | Possible | Avoid in prod |
| `READ COMMITTED` *(PG default)* | No | Possible | Possible | Possible | Each statement sees latest committed snapshot |
| `REPEATABLE READ` *(MySQL default)* | No | No | PG: No / MySQL: Mostly No (gap locks) | Possible | PG raises `40001` on concurrent update conflict |
| `SERIALIZABLE` | No | No | No | **No** | SSI overhead; **app MUST retry `40001`!** |

- **Write Skew example:** Two doctors simultaneously read `count(on_call) = 2` and each updates their *own* row to `off_call`. Both commit → `0` doctors on call! Fix: `SERIALIZABLE`, `pg_advisory_xact_lock`, or lock a shared parent `shift` row `FOR UPDATE`.

## PostgreSQL MVCC (Why Dead Tuples & VACUUM Matter!)
- Postgres **never overwrites rows in place** on `UPDATE`/`DELETE`. Every `UPDATE` writes a **new tuple version** with `xmin`/`xmax` transaction IDs. Readers don't block writers and writers don't block readers!
- **Hidden production failures from MVCC:**
  1. **Table/Index Bloat:** High-update tables (job queues, counters) accumulate dead tuples → `VACUUM` marks space reusable (`VACUUM FULL` locks table exclusively — use `pg_repack` instead!).
  2. **Long-running open transaction (`idle in transaction`):** Prevents `VACUUM` from cleaning dead tuples *across the entire DB*! Always set `idle_in_transaction_session_timeout = '10s'`.
  3. **Transaction ID (XID) Wraparound:** At ~2B transactions without `autovacuum` freezing, Postgres shuts down to avoid data loss! Monitor `age(datfrozenxid)`.
  4. **Connection Scaling:** Each Postgres connection forks a backend OS process (~5–10MB RAM). Never let 100 Lambda/Node pods open 20 connections each (2,000 conns = crash!) → put **PgBouncer (transaction pooling)** or **RDS Proxy** in front! *(Note: avoid prepared statements mismatch with older PgBouncer transaction mode.)*

## Indexing Mastery (Stop Slow Queries Cold!)
- **B-Tree (default):** Equality, ranges (`<, >, BETWEEN`), sorting (`ORDER BY`), prefix `LIKE 'abc%'`.
- **Composite Index Rule (Equality → Sort → Range):**
  `WHERE tenant_id = ? AND status = 'PAID' AND created_at > ? ORDER BY created_at DESC`  
  → Index on `(tenant_id, status, created_at DESC)`.
- **Why your index gets IGNORED (classic interview traps!):**
  - Wrapping column in a function: `WHERE LOWER(email) = 'a@b.com'` (fix: functional index `ON users (LOWER(email))` or `citext`).
  - Leading wildcard: `LIKE '%token%'` (fix: `pg_trgm` GIN index).
  - Implicit type cast: querying `TEXT` column with integer `123` (or `VARCHAR` vs `NVARCHAR` in MSSQL!).
  - Low selectivity (e.g., `is_active = true` matching 95% of rows) — Postgres wisely chooses Seq Scan!
- **Partial Index:** `CREATE INDEX idx_pending ON orders(created_at) WHERE status = 'PENDING'` — 10x smaller & faster!
- **Covering Index:** `INCLUDE (name, price)` → enables **Index-Only Scan** (zero heap lookup).
- **Production Safety:** Always use **`CREATE INDEX CONCURRENTLY`** in Postgres (never locks writes!). Note: cannot run inside a transaction block.
- **MongoDB ESR Rule:** Equality → Sort → Range for compound indexes; watch out for **unbounded arrays** hitting the **16MB BSON doc limit**!

## Scaling Reads & Writes — Progression Ladder
1. **Query optimization & proper indexes** (100x gain before spending \$1!)
2. **Redis L1/L2 caching** (read-heavy hot paths)
3. **Connection pooling** (PgBouncer / RDS Proxy)
4. **Read Replicas** — Watch out for **Replication Lag**!
   - *Classic Bug:* User updates profile → redirects → `GET /profile` hits lagging Read Replica → user sees OLD data and thinks save failed!
   - *Fixes:* Route user's reads to **Primary** for 5–10s after write ("sticky write window" cookie/Redis flag), or check replica LSN (`pg_last_wal_replay_lsn()`), or return updated entity from `POST/PUT` response!
5. **Table Partitioning** (range by `created_at` month for logs/events — instant `DROP TABLE` archival instead of slow `DELETE`!).
6. **Horizontal Sharding** (last resort!) — Consistent hashing / shard key (usually `tenant_id` or `user_id`). Pain points: **cross-shard joins, cross-shard transactions, hot shards (celebrity tenant), resharding migrations**.

## SQL vs NoSQL (Practical Decision, Not Dogma!)
- **PostgreSQL (default choice!):** Relational integrity, ACID joins, JSONB, full-text, AND **`pgvector`** for AI RAG — covers 85% of modern apps!
- **MongoDB:** Flexible polymorphic schemas (exchange payloads/configs in `Cordly.io`), fast doc writes, nested aggregates — watch out for inconsistent schema migrations & join-heavy analytics.
- **DynamoDB:** Single-digit ms serverless scale on AWS with strict **access-pattern-first** single-table design — bad for ad-hoc queries without GSIs/OpenSearch.

## Pagination: Why `OFFSET` Dies at Scale
`OFFSET 500000 LIMIT 20` forces Postgres to scan and discard 500,020 rows AND drifts/duplicates rows if new records insert mid-scroll!  
**Fix — Keyset / Cursor Pagination:**
```sql
SELECT id, created_at, title
FROM orders
WHERE (created_at, id) < ($cursor_ts, $cursor_id)
ORDER BY created_at DESC, id DESC
LIMIT 20;
```
Uses composite index `(created_at DESC, id DESC)` → **O(log N)** even on page 50,000!

## N+1 Query Problem (TypeORM / Prisma / Mongoose)
Loading 100 orders + lazily querying `order.user` in a loop = **101 DB round trips**.  
**Fix:** Batch with `IN (...)` / `JOIN` / `DataLoader` (per-request batching+memoization) / `$lookup` or populate + enable query-count assertions in integration tests!

<details>
<summary>Q: `EXPLAIN` shows good estimated cost, yet production query takes 8 seconds. What do you run next?</summary>

**Answer:** **`EXPLAIN (ANALYZE, BUFFERS)`** (caution: executes the query — wrap writes in `BEGIN; ... ROLLBACK;`!). Compare `estimated rows` vs `actual rows` (stale stats → `ANALYZE`), look for `Rows Removed by Filter`, `Buffers: shared read` (disk I/O), `Sort Method: external merge Disk` (`work_mem`), or lock waiting.
</details>

<details>
<summary>Q: How do you safely add a `NOT NULL` column with a backfill to a 100M-row table with zero downtime?</summary>

**Answer:** **Expand & Contract** pattern!
1. Add nullable column (instant metadata op in PG11+; non-volatile `DEFAULT` is also metadata-only in PG11+!).
2. Deploy code that **dual-writes** old & new column / handles NULLs safely.
3. Backfill historical rows in **small throttled batches** (e.g., 2,000 rows/tx with 50ms sleep) so you don't bloat WAL or saturate replication.
4. Add `CHECK (col IS NOT NULL) NOT VALID`, then `VALIDATE CONSTRAINT` (doesn't hold `ACCESS EXCLUSIVE` lock!).
5. Promote to `SET NOT NULL` (instant once validated in PG12+!), then drop old column in a later deploy.
</details>

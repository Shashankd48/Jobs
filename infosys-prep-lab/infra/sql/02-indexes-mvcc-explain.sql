-- ============================================================================
-- PostgreSQL Indexing, MVCC, Bloat & EXPLAIN ANALYZE Interview Cheatsheet
-- ============================================================================

-- 1. Composite Index Rule (Equality -> Sort -> Range, ESR / Leftmost Prefix)
-- Query: WHERE tenant_id = $1 AND status = 'PAID' AND created_at >= $2 ORDER BY created_at DESC LIMIT 20
CREATE INDEX CONCURRENTLY idx_orders_tenant_status_created
    ON orders (user_id, status, created_at DESC);
-- NOTE: Always use CONCURRENTLY in production! Otherwise CREATE INDEX blocks writes!

-- 2. Partial Index (dramatically smaller, faster writes & hot-subset scans)
CREATE INDEX CONCURRENTLY idx_orders_pending_only
    ON orders (created_at)
    WHERE status = 'PENDING';

-- 3. Covering Index (Index-Only Scan — zero heap fetches if Visibility Map is clean)
-- CREATE INDEX CONCURRENTLY idx_orders_covering ON orders (user_id) INCLUDE (status, created_at);

-- 4. GIN Index (JSONB, full-text search, arrays)
CREATE INDEX CONCURRENTLY idx_outbox_payload_gin
    ON outbox_events USING GIN (payload jsonb_path_ops);

-- 5. Vector Index with pgvector (AI-First RAG!)
-- HNSW: fast queries, higher RAM, build incrementally
-- IVFFlat: smaller RAM, needs training/lists tuning, slower build
-- CREATE INDEX idx_doc_chunks_hnsw ON doc_chunks USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64);

-- 6. Always inspect real execution plans, NOT just EXPLAIN:
-- EXPLAIN (ANALYZE, BUFFERS, VERBOSE, SETTINGS) SELECT ...;
-- Red flags to call out in interviews:
--   - "Seq Scan" on 10M+ row table (missing/unusable index: function on column, implicit cast, leading wildcard LIKE '%abc')
--   - "Buffers: shared read=" huge (cold cache / working set > RAM)
--   - "Rows Removed by Filter:" massive (index selectivity poor)
--   - "Sort Method: external merge Disk" (work_mem too low for this query)
--   - Actual rows wildly off from estimated rows (stale statistics -> run ANALYZE)

-- 7. Diagnose Lock Contention & Blocked Queries in Production
SELECT
    blocked.pid              AS blocked_pid,
    blocked.query            AS blocked_query,
    age(now(), blocked.query_start) AS blocked_duration,
    blocking.pid             AS blocking_pid,
    blocking.query           AS blocking_query,
    blocking.state           AS blocking_state
FROM pg_stat_activity blocked
JOIN pg_locks bl ON bl.pid = blocked.pid AND NOT bl.granted
JOIN pg_locks kl ON kl.locktype = bl.locktype
    AND kl.database IS NOT DISTINCT FROM bl.database
    AND kl.relation IS NOT DISTINCT FROM bl.relation
    AND kl.page IS NOT DISTINCT FROM bl.page
    AND kl.tuple IS NOT DISTINCT FROM bl.tuple
    AND kl.transactionid IS NOT DISTINCT FROM bl.transactionid
    AND kl.pid != bl.pid AND kl.granted
JOIN pg_stat_activity blocking ON blocking.pid = kl.pid;

-- 8. Safety Timeouts for Production Node.js Services (Prevent runaway locks!)
-- SET lock_timeout = '2s';                      -- Don't queue behind stuck locks forever
-- SET statement_timeout = '5s';                 -- Kill slow queries before pool starves
-- SET idle_in_transaction_session_timeout = '10s'; -- Kill forgotten open transactions!

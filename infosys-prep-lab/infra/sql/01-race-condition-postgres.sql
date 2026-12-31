-- ============================================================================
-- PostgreSQL 16: Bulletproof Solutions for Race Conditions (Stock=1 / Last Seat)
-- Run directly against docker-compose.lab.yml Postgres (port 5439):
--   psql "postgres://labuser:labpassword@localhost:5439/interview_lab"
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Products / Inventory table
CREATE TABLE IF NOT EXISTS products (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku         TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    stock       INTEGER NOT NULL CHECK (stock >= 0), -- LAST LINE OF DEFENSE: DB invariant!
    version     INTEGER NOT NULL DEFAULT 1,          -- For optimistic locking (CAS)
    price_cents INTEGER NOT NULL CHECK (price_cents > 0),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Orders table with idempotency_key UNIQUE constraint
CREATE TABLE IF NOT EXISTS orders (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          TEXT NOT NULL,
    product_id       UUID NOT NULL REFERENCES products(id),
    quantity         INTEGER NOT NULL CHECK (quantity > 0),
    status           TEXT NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'CANCELLED', 'REFUNDED')),
    idempotency_key  TEXT NOT NULL UNIQUE, -- Blocks duplicate retries & double-clicks!
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Ticket Seat Locking (BookMyShow / IRCTC style temporary hold + expiry!)
CREATE TABLE IF NOT EXISTS event_seats (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id      TEXT NOT NULL,
    seat_number   TEXT NOT NULL,
    status        TEXT NOT NULL CHECK (status IN ('AVAILABLE', 'HELD', 'BOOKED')),
    held_by       TEXT,
    hold_expires  TIMESTAMPTZ,
    booking_id    UUID,
    version       INTEGER NOT NULL DEFAULT 1,
    UNIQUE (event_id, seat_number)
);

-- Partial index: lightning fast lookup for active seats & expired holds reaper
CREATE INDEX IF NOT EXISTS idx_seats_expired_holds
    ON event_seats (hold_expires)
    WHERE status = 'HELD';

-- 4. Transactional Outbox (publish OrderConfirmed event reliably — NO dual-write bug!)
CREATE TABLE IF NOT EXISTS outbox_events (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    aggregate_type TEXT NOT NULL,
    aggregate_id   UUID NOT NULL,
    event_type     TEXT NOT NULL,
    payload        JSONB NOT NULL,
    status         TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'DEAD')),
    attempts       INTEGER NOT NULL DEFAULT 0,
    next_retry_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending
    ON outbox_events (next_retry_at, created_at)
    WHERE status = 'PENDING';

-- Seed demo items
INSERT INTO products (sku, name, stock, price_cents)
VALUES ('IPHONE-LAST-1', 'iPhone 17 Pro (Last Unit)', 1, 129900)
ON CONFLICT (sku) DO UPDATE SET stock = 1, version = 1;

INSERT INTO event_seats (event_id, seat_number, status)
VALUES ('COLDPLAY-MUM-2027', 'A-12', 'AVAILABLE')
ON CONFLICT (event_id, seat_number) DO UPDATE SET status = 'AVAILABLE', held_by = NULL, hold_expires = NULL;

-- ============================================================================
-- PATTERN A: Atomic Conditional UPDATE (FASTEST for single-row stock decrement!)
-- No long-held lock! PostgreSQL takes a row lock only for the statement duration.
-- ============================================================================
-- BEGIN;
--   UPDATE products
--   SET stock = stock - $qty, version = version + 1, updated_at = now()
--   WHERE id = $product_id AND stock >= $qty
--   RETURNING id, stock;
--   -- If 0 rows returned -> ROLLBACK and return 409 Conflict ("Out of stock")!
--   INSERT INTO orders (user_id, product_id, quantity, status, idempotency_key)
--   VALUES ($user_id, $product_id, $qty, 'CONFIRMED', $idem_key);
--   INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
--   VALUES ('ORDER', $order_id, 'ORDER_CONFIRMED', $payload);
-- COMMIT;

-- ============================================================================
-- PATTERN B: Pessimistic Lock (SELECT ... FOR UPDATE)
-- Best when you must READ complex state (coupons, tiers, multi-table rules)
-- BEFORE deciding to update.
-- DEADLOCK PREVENTION: ALWAYS lock multiple rows in sorted ORDER BY id!
-- ============================================================================
-- BEGIN;
--   SELECT id, stock FROM products
--   WHERE id = ANY($product_ids::uuid[])
--   ORDER BY id ASC           -- <-- prevents AB / BA deadlocks!
--   FOR UPDATE;               -- Or NOWAIT (fail fast!) or SKIP LOCKED (job queues!)
--   -- validate stock >= qty for every item in app
--   UPDATE products SET stock = stock - $qty WHERE id = $product_id;
-- COMMIT;

-- ============================================================================
-- PATTERN C: Optimistic Locking (Compare-And-Swap via version column)
-- Best for LOW-contention reads with long user think-time (no DB lock held).
-- High contention causes retry storms!
-- ============================================================================
-- 1. Read: SELECT id, stock, version FROM products WHERE id = $id;
-- 2. Update:
--    UPDATE products
--    SET stock = stock - 1, version = version + 1
--    WHERE id = $id AND version = $expected_version AND stock >= 1;
-- 3. If rowCount === 0 -> either out of stock or stale version -> retry w/ jitter or 409!

-- ============================================================================
-- PATTERN D: BookMyShow Temporary Seat Hold (with Lazy Expiry + Atomic Claim!)
-- Edge case: Never rely ONLY on a cron job to expire seats!
-- Reclaim expired holds directly inside the WHERE predicate.
-- ============================================================================
-- UPDATE event_seats
-- SET status = 'HELD',
--     held_by = $user_id,
--     hold_expires = now() + interval '10 minutes',
--     version = version + 1
-- WHERE event_id = $event_id
--   AND seat_number = $seat_number
--   AND (
--     status = 'AVAILABLE'
--     OR (status = 'HELD' AND hold_expires < now()) -- atomic reclaim!
--   )
-- RETURNING *;

-- ============================================================================
-- PATTERN E: Outbox Worker Polling WITHOUT Duplicate Dispatch (SKIP LOCKED)
-- Allows 10 horizontal worker pods to poll the SAME table safely!
-- ============================================================================
-- WITH claimed AS (
--   SELECT id FROM outbox_events
--   WHERE status = 'PENDING' AND next_retry_at <= now()
--   ORDER BY created_at ASC
--   LIMIT 50
--   FOR UPDATE SKIP LOCKED
-- )
-- UPDATE outbox_events e
-- SET status = 'PROCESSING', attempts = attempts + 1
-- FROM claimed
-- WHERE e.id = claimed.id
-- RETURNING e.*;

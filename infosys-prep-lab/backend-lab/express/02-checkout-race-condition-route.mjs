// ============================================================================
// EXPRESS 02: Race-Condition-Safe Checkout & Seat Booking Router (PostgreSQL)
// Pattern: Atomic conditional UPDATE + UNIQUE(idempotency_key) + Outbox insert
//          + Deadlock retry (40P01) + Zero external HTTP calls inside DB tx!
// ============================================================================
import express from 'express';

const RETRYABLE_PG_CODES = new Set(['40P01', '40001']); // deadlock / serialization failure

async function withTxRetry(pool, work, maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SET LOCAL lock_timeout = '2s'");
      await client.query("SET LOCAL statement_timeout = '5s'");
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      if (RETRYABLE_PG_CODES.has(err.code) && attempt < maxAttempts) {
        const jitterMs = Math.floor(Math.random() * 40 * attempt);
        await new Promise((r) => setTimeout(r, jitterMs));
        continue;
      }
      throw err;
    } finally {
      client.release();
    }
  }
}

export function createCheckoutRouter(pool) {
  const router = express.Router();

  // POST /api/orders — Last-unit product purchase (stock = 1 safe!)
  router.post('/orders', async (req, res, next) => {
    const idempotencyKey = req.get('idempotency-key');
    if (!idempotencyKey) {
      return res.status(400).json({ error: 'Idempotency-Key header is required' });
    }

    const { productId, quantity = 1 } = req.body ?? {};
    const userId = req.user.id; // Always from verified JWT, NEVER from req.body!

    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return res.status(400).json({ error: 'Invalid productId or quantity' });
    }

    try {
      const outcome = await withTxRetry(pool, async (client) => {
        // 1. Check idempotency BEFORE decrementing stock
        const existing = await client.query(
          'SELECT id, status, product_id, quantity FROM orders WHERE idempotency_key = $1',
          [idempotencyKey],
        );
        if (existing.rowCount > 0) {
          return { replayed: true, order: existing.rows[0] };
        }

        // 2. Single atomic conditional UPDATE (microsecond row lock, CHECK stock >= 0)
        const updated = await client.query(
          `UPDATE products
           SET stock = stock - $2, version = version + 1, updated_at = now()
           WHERE id = $1 AND stock >= $2
           RETURNING id, name, stock, price_cents`,
          [productId, quantity],
        );
        if (updated.rowCount === 0) {
          return { outOfStock: true };
        }

        // 3. Persist order + Transactional Outbox row in SAME DB transaction!
        const orderRes = await client.query(
          `INSERT INTO orders (user_id, product_id, quantity, status, idempotency_key)
           VALUES ($1, $2, $3, 'CONFIRMED', $4)
           RETURNING id, status, created_at`,
          [userId, productId, quantity, idempotencyKey],
        );
        const order = orderRes.rows[0];

        await client.query(
          `INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
           VALUES ('ORDER', $1, 'ORDER_CONFIRMED', $2::jsonb)`,
          [order.id, JSON.stringify({ orderId: order.id, userId, productId, quantity })],
        );

        return { replayed: false, order, remainingStock: updated.rows[0].stock };
      });

      if (outcome.outOfStock) {
        return res.status(409).json({ error: 'Item sold out — please check availability' });
      }
      if (outcome.replayed) {
        res.setHeader('x-idempotent-replay', 'true');
        return res.status(200).json({ order: outcome.order });
      }
      return res.status(201).json(outcome);
    } catch (err) {
      // Edge case: parallel identical idempotency key raced past step 1 SELECT
      if (err.code === '23505') {
        const dup = await pool.query('SELECT id, status FROM orders WHERE idempotency_key = $1', [idempotencyKey]);
        return res.status(200).json({ replayed: true, order: dup.rows[0] });
      }
      next(err);
    }
  });

  // POST /api/seats/:seatId/hold — BookMyShow / IRCTC temporary 10-min seat hold
  router.post('/seats/:seatId/hold', async (req, res, next) => {
    try {
      const held = await pool.query(
        `UPDATE event_seats
         SET status = 'HELD',
             held_by = $2,
             hold_expires = now() + interval '10 minutes',
             version = version + 1
         WHERE id = $1
           AND (status = 'AVAILABLE' OR (status = 'HELD' AND hold_expires < now()))
         RETURNING id, event_id, seat_number, hold_expires`,
        [req.params.seatId, req.user.id],
      );
      if (held.rowCount === 0) {
        return res.status(409).json({ error: 'Seat already held or booked by another user' });
      }
      return res.status(200).json({ seat: held.rows[0] });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

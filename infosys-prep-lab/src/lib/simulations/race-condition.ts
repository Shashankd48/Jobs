export type RaceStrategy = 'naive' | 'pessimistic' | 'optimistic' | 'atomic-idempotent';

export interface RaceEvent {
  seq: number;
  userId: string;
  idempotencyKey: string;
  outcome: 'PURCHASED' | 'OUT_OF_STOCK' | 'DEDUPED' | 'CONFLICT_RETRY_EXHAUSTED' | 'OVERSELL';
  attempts: number;
  latencyMs: number;
  stockAfter: number;
  note: string;
}

export interface RaceSimulationResult {
  strategy: RaceStrategy;
  initialStock: number;
  concurrentBuyers: number;
  duplicateRetries: number;
  totalRequests: number;
  ordersCreated: number;
  oversoldCount: number;
  finalStock: number;
  lockConflicts: number;
  dedupedCount: number;
  elapsedMs: number;
  verdict: 'SAFE' | 'CRITICAL_OVERSELL';
  sqlSnippet: string;
  expressSnippet: string;
  explanation: string;
  events: RaceEvent[];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rand = (max: number) => Math.floor(Math.random() * max);

const SQL_SNIPPETS: Record<RaceStrategy, string> = {
  naive: `-- ❌ BROKEN (TOCTOU Read-Then-Write)
SELECT stock FROM products WHERE id = $1;     -- All 50 see stock = 1!
-- [await payment / network gap here]
UPDATE products SET stock = $read - 1 WHERE id = $1; -- Oversells!`,
  pessimistic: `-- ✅ PESSIMISTIC LOCK (Best for complex multi-table validation)
BEGIN;
  SELECT id, stock FROM products WHERE id = $1 ORDER BY id ASC FOR UPDATE;
  -- Verify stock >= qty (never call external HTTP while holding lock!)
  UPDATE products SET stock = stock - 1 WHERE id = $1;
COMMIT;`,
  optimistic: `-- ⚠️ OPTIMISTIC LOCK (CAS — great for LOW contention, retry storm on hot SKU)
SELECT stock, version FROM products WHERE id = $1;
UPDATE products
SET stock = stock - 1, version = version + 1
WHERE id = $1 AND version = $expected_version AND stock >= 1;
-- If rowCount === 0 -> retry with exponential backoff + jitter!`,
  'atomic-idempotent': `-- 🏆 PRODUCTION GOLD STANDARD (Single Atomic Statement + Unique Idempotency Key)
BEGIN;
  UPDATE products
  SET stock = stock - 1, version = version + 1
  WHERE id = $1 AND stock >= 1
  RETURNING id, stock; -- 0 rows -> 409 Out of Stock!
  INSERT INTO orders (user_id, product_id, idempotency_key, status)
  VALUES ($user, $1, $idem_key, 'CONFIRMED')
  ON CONFLICT (idempotency_key) DO NOTHING;
COMMIT;`,
};

const EXPRESS_SNIPPETS: Record<RaceStrategy, string> = {
  naive: `// ❌ BROKEN Express Route — DO NOT ship this to production!
router.post('/api/buy', async (req, res, next) => {
  try {
    const { productId } = req.body;
    // T1: All 30 concurrent buyers read stock = 1 before anyone writes!
    const { rows } = await pool.query('SELECT stock FROM products WHERE id = $1', [productId]);
    if (rows[0].stock < 1) return res.status(409).json({ error: 'Sold out' });

    // async/await yields the Node.js event loop -> other requests sneak in here!
    await chargePaymentGateway(req.user.id, productId);

    // T2: Overwrites stock blindly -> multiple buyers charged for 1 item!
    await pool.query('UPDATE products SET stock = $1 WHERE id = $2', [rows[0].stock - 1, productId]);
    return res.status(201).json({ status: 'CONFIRMED' });
  } catch (err) {
    next(err);
  }
});`,

  pessimistic: `// ✅ Express + PostgreSQL Pessimistic Lock (SELECT ... FOR UPDATE)
// Great when checking complex rules across multiple tables before updating.
router.post('/api/buy', async (req, res, next) => {
  const { productId, quantity = 1 } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '2s'");      // Fail fast, don't pile up!
    await client.query("SET LOCAL statement_timeout = '5s'");

    // Row locked exclusively until COMMIT/ROLLBACK.
    // Multi-row cart? ALWAYS add ORDER BY id ASC to prevent 40P01 deadlocks!
    const { rows } = await client.query(
      'SELECT id, stock FROM products WHERE id = $1 ORDER BY id ASC FOR UPDATE',
      [productId],
    );
    if (!rows[0] || rows[0].stock < quantity) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Out of stock' });
    }

    // NEVER call Stripe/Razorpay HTTP API while holding this DB lock!
    await client.query('UPDATE products SET stock = stock - $2 WHERE id = $1', [productId, quantity]);
    const order = await client.query(
      \`INSERT INTO orders (user_id, product_id, quantity, status)
       VALUES ($1, $2, $3, 'CONFIRMED') RETURNING id, status\`,
      [req.user.id, productId, quantity],
    );

    await client.query('COMMIT');
    return res.status(201).json({ order: order.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '55P03') return res.status(409).json({ error: 'Busy, retry shortly' });
    next(err);
  } finally {
    client.release(); // ALWAYS release or pool leaks and hangs the API!
  }
});`,

  optimistic: `// ⚠️ Express + Optimistic Locking (Compare-And-Swap via version column)
// Ideal for LOW contention. Under hot SKU = 1 drops, triggers retry storms!
router.post('/api/buy', async (req, res, next) => {
  const { productId, quantity = 1 } = req.body;
  const MAX_RETRIES = 3;

  try {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      // 1. Read snapshot (no DB lock held!)
      const { rows } = await pool.query(
        'SELECT stock, version FROM products WHERE id = $1',
        [productId],
      );
      if (!rows[0] || rows[0].stock < quantity) {
        return res.status(409).json({ error: 'Out of stock' });
      }

      // 2. Conditional CAS update — succeeds ONLY if version hasn't changed
      const updated = await pool.query(
        \`UPDATE products
         SET stock = stock - $2, version = version + 1
         WHERE id = $1 AND version = $3 AND stock >= $2
         RETURNING id, stock, version\`,
        [productId, quantity, rows[0].version],
      );

      if (updated.rowCount === 1) {
        return res.status(201).json({ status: 'CONFIRMED', stockLeft: updated.rows[0].stock });
      }

      // Version changed mid-flight -> exponential backoff + random jitter!
      const delayMs = Math.floor(Math.random() * 25 * 2 ** attempt);
      await new Promise((r) => setTimeout(r, delayMs));
    }

    return res.status(409).json({ error: 'High contention — please retry' });
  } catch (err) {
    next(err);
  }
});`,

  'atomic-idempotent': `// 🏆 PRODUCTION GOLD STANDARD — Express + Atomic Conditional UPDATE + Idempotency Key
router.post('/api/buy', async (req, res, next) => {
  const idempotencyKey = req.get('idempotency-key');
  if (!idempotencyKey) {
    return res.status(400).json({ error: 'Idempotency-Key header is required' });
  }

  const { productId, quantity = 1 } = req.body;
  const userId = req.user.id; // Always from verified JWT, never req.body!
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL lock_timeout = '2s'");

    // 1. Return saved order immediately on duplicate 4G/mobile retries
    const existing = await client.query(
      'SELECT id, status FROM orders WHERE idempotency_key = $1',
      [idempotencyKey],
    );
    if (existing.rowCount > 0) {
      await client.query('ROLLBACK');
      res.setHeader('x-idempotent-replay', 'true');
      return res.status(200).json({ order: existing.rows[0] });
    }

    // 2. Single atomic statement (microsecond lock + DB CHECK stock >= 0!)
    const updated = await client.query(
      \`UPDATE products
       SET stock = stock - $2, version = version + 1, updated_at = now()
       WHERE id = $1 AND stock >= $2
       RETURNING id, stock\`,
      [productId, quantity],
    );
    if (updated.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Item sold out' });
    }

    // 3. Insert order + Transactional Outbox event in the SAME DB tx
    const order = await client.query(
      \`INSERT INTO orders (user_id, product_id, quantity, status, idempotency_key)
       VALUES ($1, $2, $3, 'CONFIRMED', $4)
       RETURNING id, status\`,
      [userId, productId, quantity, idempotencyKey],
    );
    await client.query(
      \`INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload)
       VALUES ('ORDER', $1, 'ORDER_CONFIRMED', $2::jsonb)\`,
      [order.rows[0].id, JSON.stringify({ orderId: order.rows[0].id, userId, productId })],
    );

    await client.query('COMMIT');
    return res.status(201).json({ order: order.rows[0], remainingStock: updated.rows[0].stock });
  } catch (err) {
    await client.query('ROLLBACK');
    // Edge case: parallel duplicate retry raced past step 1 SELECT -> catch UNIQUE 23505!
    if (err.code === '23505') {
      const dup = await pool.query('SELECT id, status FROM orders WHERE idempotency_key = $1', [idempotencyKey]);
      return res.status(200).json({ replayed: true, order: dup.rows[0] });
    }
    next(err);
  } finally {
    client.release();
  }
});`,
};

const EXPLANATIONS: Record<RaceStrategy, string> = {
  naive:
    'Every concurrent request reads stock = 1 before the first writer commits. Because async/await yields the Node.js event loop, dozens of buyers pass the check and oversell the single unit.',
  pessimistic:
    'Row-level locking serializes every request cleanly — zero overselling. Trade-off: under massive flash sales, queued transactions can exhaust your DB pool. Always sort multi-row IDs (ORDER BY id) to prevent deadlocks!',
  optimistic:
    'No DB lock is held during app work. One buyer wins version 1 -> 2; everyone else hits a stale version conflict and retries with jitter. Safe against overselling, though hot single-SKU drops cause wasted retry storms.',
  'atomic-idempotent':
    'PostgreSQL locks the row only for microseconds during the single conditional UPDATE (enforcing CHECK stock >= 0). Paired with UNIQUE(idempotency_key), duplicate mobile retries return the original order instead of double-charging!',
};

export async function runRaceConditionSimulation(params: {
  strategy: RaceStrategy;
  initialStock: number;
  concurrentBuyers: number;
  duplicateRetries: number;
}): Promise<RaceSimulationResult> {
  const initialStock = Math.min(Math.max(params.initialStock, 1), 10);
  const concurrentBuyers = Math.min(Math.max(params.concurrentBuyers, 2), 80);
  const duplicateRetries = Math.min(Math.max(params.duplicateRetries, 0), 10);

  let stock = initialStock;
  let version = 1;
  let ordersCreated = 0;
  let lockConflicts = 0;
  let dedupedCount = 0;
  let lockHeld = false;
  const lockQueue: Array<() => void> = [];
  const idempotencyStore = new Map<string, string>();

  const acquire = async () => {
    if (!lockHeld) {
      lockHeld = true;
      return;
    }
    await new Promise<void>((res) => lockQueue.push(res));
  };
  const release = () => {
    const next = lockQueue.shift();
    if (next) next();
    else lockHeld = false;
  };

  const requests: Array<{ seq: number; userId: string; idempotencyKey: string }> = [];
  let seq = 1;
  for (let i = 1; i <= concurrentBuyers; i++) {
    requests.push({ seq: seq++, userId: `user_${String(i).padStart(2, '0')}`, idempotencyKey: `idem_u${i}` });
  }
  for (let r = 1; r <= duplicateRetries; r++) {
    requests.push({ seq: seq++, userId: 'user_01', idempotencyKey: 'idem_u1' });
  }

  const startedAt = performance.now();

  const events = await Promise.all(
    requests.map(async (req): Promise<RaceEvent> => {
      const t0 = performance.now();

      if (params.strategy === 'naive') {
        const seen = stock;
        await sleep(2 + rand(12));
        if (seen >= 1) {
          stock = seen - 1;
          ordersCreated++;
          const isOversell = ordersCreated > initialStock;
          return {
            seq: req.seq,
            userId: req.userId,
            idempotencyKey: req.idempotencyKey,
            outcome: isOversell ? 'OVERSELL' : 'PURCHASED',
            attempts: 1,
            latencyMs: Math.round(performance.now() - t0),
            stockAfter: stock,
            note: isOversell ? `Read stale stock=${seen} before commit!` : 'Won first write',
          };
        }
        return {
          seq: req.seq,
          userId: req.userId,
          idempotencyKey: req.idempotencyKey,
          outcome: 'OUT_OF_STOCK',
          attempts: 1,
          latencyMs: Math.round(performance.now() - t0),
          stockAfter: stock,
          note: 'Saw 0 stock',
        };
      }

      if (params.strategy === 'pessimistic') {
        await acquire();
        try {
          await sleep(1);
          if (stock >= 1) {
            stock -= 1;
            ordersCreated++;
            return {
              seq: req.seq,
              userId: req.userId,
              idempotencyKey: req.idempotencyKey,
              outcome: 'PURCHASED',
              attempts: 1,
              latencyMs: Math.round(performance.now() - t0),
              stockAfter: stock,
              note: 'Acquired FOR UPDATE lock, decremented safely',
            };
          }
          return {
            seq: req.seq,
            userId: req.userId,
            idempotencyKey: req.idempotencyKey,
            outcome: 'OUT_OF_STOCK',
            attempts: 1,
            latencyMs: Math.round(performance.now() - t0),
            stockAfter: stock,
            note: 'Waited on lock, saw stock=0',
          };
        } finally {
          release();
        }
      }

      if (params.strategy === 'optimistic') {
        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
          const snapStock = stock;
          const snapVer = version;
          if (snapStock < 1) {
            return {
              seq: req.seq,
              userId: req.userId,
              idempotencyKey: req.idempotencyKey,
              outcome: 'OUT_OF_STOCK',
              attempts: attempt,
              latencyMs: Math.round(performance.now() - t0),
              stockAfter: stock,
              note: attempt > 1 ? `Out of stock after ${attempt - 1} CAS retries` : 'Sold out on initial read',
            };
          }
          await sleep(1 + rand(8));
          if (version === snapVer && stock >= 1) {
            stock -= 1;
            version += 1;
            ordersCreated++;
            return {
              seq: req.seq,
              userId: req.userId,
              idempotencyKey: req.idempotencyKey,
              outcome: 'PURCHASED',
              attempts: attempt,
              latencyMs: Math.round(performance.now() - t0),
              stockAfter: stock,
              note: `CAS succeeded on version ${snapVer} -> ${version}`,
            };
          }
          lockConflicts++;
          await sleep(2 * attempt + rand(4));
        }
        return {
          seq: req.seq,
          userId: req.userId,
          idempotencyKey: req.idempotencyKey,
          outcome: 'CONFLICT_RETRY_EXHAUSTED',
          attempts: 4,
          latencyMs: Math.round(performance.now() - t0),
          stockAfter: stock,
          note: '409 Version conflict after max retries',
        };
      }

      // atomic-idempotent
      await sleep(rand(6));
      if (idempotencyStore.has(req.idempotencyKey)) {
        dedupedCount++;
        return {
          seq: req.seq,
          userId: req.userId,
          idempotencyKey: req.idempotencyKey,
          outcome: 'DEDUPED',
          attempts: 1,
          latencyMs: Math.round(performance.now() - t0),
          stockAfter: stock,
          note: `Duplicate key -> returned cached result (${idempotencyStore.get(req.idempotencyKey)})`,
        };
      }
      if (stock >= 1) {
        stock -= 1;
        version += 1;
        ordersCreated++;
        idempotencyStore.set(req.idempotencyKey, 'ORDER_CONFIRMED');
        return {
          seq: req.seq,
          userId: req.userId,
          idempotencyKey: req.idempotencyKey,
          outcome: 'PURCHASED',
          attempts: 1,
          latencyMs: Math.round(performance.now() - t0),
          stockAfter: stock,
          note: 'Atomic UPDATE succeeded + idempotency key stored',
        };
      }
      idempotencyStore.set(req.idempotencyKey, 'OUT_OF_STOCK');
      return {
        seq: req.seq,
        userId: req.userId,
        idempotencyKey: req.idempotencyKey,
        outcome: 'OUT_OF_STOCK',
        attempts: 1,
        latencyMs: Math.round(performance.now() - t0),
        stockAfter: stock,
        note: '0 rows updated (stock >= 1 predicate false)',
      };
    }),
  );

  const oversoldCount = Math.max(0, ordersCreated - initialStock);

  return {
    strategy: params.strategy,
    initialStock,
    concurrentBuyers,
    duplicateRetries,
    totalRequests: requests.length,
    ordersCreated,
    oversoldCount,
    finalStock: stock,
    lockConflicts,
    dedupedCount,
    elapsedMs: Math.round(performance.now() - startedAt),
    verdict: oversoldCount === 0 && stock >= 0 ? 'SAFE' : 'CRITICAL_OVERSELL',
    sqlSnippet: SQL_SNIPPETS[params.strategy],
    expressSnippet: EXPRESS_SNIPPETS[params.strategy],
    explanation: EXPLANATIONS[params.strategy],
    events: events.sort((a, b) => a.seq - b.seq),
  };
}

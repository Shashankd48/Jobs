// ============================================================================
// LAB 01: Race Condition Simulator — 50 Concurrent Buyers for 1 Last Ticket!
// Run: node backend-lab/01-race-condition-sim.mjs
//
// Proves visually why naive read-then-write oversells in production, and how
// Pessimistic Lock, Optimistic CAS, Atomic Conditional UPDATE, and Idempotency
// Keys behave under real async event-loop interleaving.
// ============================================================================

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const jitter = (max = 8) => Math.floor(Math.random() * max);

class FakeDatabase {
  constructor(initialStock = 1) {
    this.stock = initialStock;
    this.version = 1;
    this.orders = [];
    this.idempotencyKeys = new Map();
    this.lockHeld = false;
    this.lockQueue = [];
    this.conflicts = 0;
  }

  async acquireRowLock() {
    if (!this.lockHeld) {
      this.lockHeld = true;
      return;
    }
    await new Promise((resolve) => this.lockQueue.push(resolve));
  }

  releaseRowLock() {
    const next = this.lockQueue.shift();
    if (next) next();
    else this.lockHeld = false;
  }
}

// 1. NAIVE (BROKEN!): Read -> await payment/network -> Write
//    Every buyer reads stock = 1 before the first writer commits!
async function buyNaive(db, userId) {
  const currentStock = db.stock; // T1: all 50 read 1
  await sleep(1 + jitter(10));   // Simulated network / payment / ORM gap
  if (currentStock < 1) return { ok: false, reason: 'OUT_OF_STOCK' };
  db.stock = currentStock - 1;   // Lost update / negative stock / oversell!
  db.orders.push({ userId });
  return { ok: true };
}

// 2. PESSIMISTIC LOCK (SELECT ... FOR UPDATE): serializes access on the row
async function buyPessimistic(db, userId) {
  await db.acquireRowLock();
  try {
    const currentStock = db.stock;
    await sleep(1); // Hold lock only briefly! Never call external payment gateway inside lock!
    if (currentStock < 1) return { ok: false, reason: 'OUT_OF_STOCK' };
    db.stock -= 1;
    db.orders.push({ userId });
    return { ok: true };
  } finally {
    db.releaseRowLock();
  }
}

// 3. OPTIMISTIC LOCKING (CAS via version column): no lock held during think/IO
async function buyOptimistic(db, userId, _idempotencyKey, maxRetries = 5) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const snapshotStock = db.stock;
    const snapshotVersion = db.version;
    if (snapshotStock < 1) return { ok: false, reason: 'OUT_OF_STOCK' };
    await sleep(1 + jitter(6));

    // Atomic single-tick Compare-And-Swap (simulating UPDATE ... WHERE id=? AND version=? AND stock>=1)
    if (db.version === snapshotVersion && db.stock >= 1) {
      db.stock -= 1;
      db.version += 1;
      db.orders.push({ userId });
      return { ok: true };
    }
    db.conflicts++;
    await sleep(2 * 2 ** attempt + jitter(5)); // Exponential backoff + jitter
  }
  return { ok: false, reason: 'VERSION_CONFLICT_EXHAUSTED' };
}

// 4. ATOMIC CONDITIONAL UPDATE + IDEMPOTENCY KEY (Production Gold Standard!)
//    SQL: UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock >= 1 RETURNING stock;
async function buyAtomicWithIdempotency(db, userId, idempotencyKey) {
  if (db.idempotencyKeys.has(idempotencyKey)) {
    return { ...db.idempotencyKeys.get(idempotencyKey), deduped: true };
  }
  await sleep(jitter(6)); // Simulated non-locking request parsing / auth before DB statement

  // Single atomic statement in Postgres (implicit row lock only for microseconds)
  let result;
  if (db.idempotencyKeys.has(idempotencyKey)) {
    return { ...db.idempotencyKeys.get(idempotencyKey), deduped: true };
  }
  if (db.stock >= 1) {
    db.stock -= 1;
    db.version += 1;
    db.orders.push({ userId, idempotencyKey });
    result = { ok: true, orderId: `ord_${userId}` };
  } else {
    result = { ok: false, reason: 'OUT_OF_STOCK' };
  }
  db.idempotencyKeys.set(idempotencyKey, result);
  return result;
}

async function runStrategy(name, fn, buyers = 50, includeDuplicateClicks = false) {
  const db = new FakeDatabase(1);
  const start = performance.now();

  const tasks = [];
  for (let i = 1; i <= buyers; i++) {
    const userId = `user_${i}`;
    tasks.push(() => fn(db, userId, `idem_${userId}`));
  }
  if (includeDuplicateClicks) {
    // Simulate user_1 retrying 5x on flaky 4G mobile network!
    for (let r = 0; r < 5; r++) {
      tasks.push(() => fn(db, 'user_1', 'idem_user_1'));
    }
  }

  const results = await Promise.all(tasks.map((t) => t()));
  const elapsedMs = Math.round(performance.now() - start);
  const sold = db.orders.length;
  const oversold = Math.max(0, sold - 1);
  const deduped = results.filter((r) => r.deduped).length;

  return {
    strategy: name,
    requests: tasks.length,
    sold,
    oversold,
    finalStock: db.stock,
    conflicts: db.conflicts,
    deduped,
    elapsedMs: `${elapsedMs}ms`,
    verdict: oversold === 0 && db.stock >= 0 ? 'SAFE' : 'OVERSELL BUG!',
  };
}

async function main() {
  console.log('\n=== LAB 01: Race Condition Simulator (Stock = 1, 50 Concurrent Buyers) ===\n');
  const rows = [
    await runStrategy('1. Naive Read-Then-Write', buyNaive, 50),
    await runStrategy('2. Pessimistic (FOR UPDATE)', buyPessimistic, 50),
    await runStrategy('3. Optimistic Lock (CAS)', buyOptimistic, 50),
    await runStrategy('4. Atomic UPDATE + IdemKey', buyAtomicWithIdempotency, 50, true),
  ];
  console.table(rows);
  console.log('Key takeaway: Never trust app-level `if (stock > 0)`. Enforce invariant in DB with');
  console.log('atomic conditional UPDATE + CHECK (stock >= 0) + UNIQUE (idempotency_key).\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

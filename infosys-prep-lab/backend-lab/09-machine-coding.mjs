// ============================================================================
// LAB 09: 6 Classic Backend Machine-Coding Drills (Runnable + Assertions!)
// Run: node backend-lab/09-machine-coding.mjs
// ============================================================================
import assert from 'node:assert/strict';

// 1. O(1) LRU Cache with TTL (using JS Map insertion order)
class LRUCache {
  constructor(capacity, ttlMs = 60_000) {
    if (capacity <= 0) throw new Error('Capacity must be > 0');
    this.capacity = capacity;
    this.ttlMs = ttlMs;
    this.map = new Map();
  }
  get(key) {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }
  set(key, value, ttlMs = this.ttlMs) {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.capacity) {
      this.map.delete(this.map.keys().next().value);
    }
    this.map.set(key, { value, expiresAt: Date.now() + ttlMs });
  }
}

// 2. Bounded Async Concurrency Pool (preserves order, never stalls on 1 slow job!)
async function runWithConcurrency(tasks, limit) {
  const results = new Array(tasks.length);
  let nextIdx = 0;

  async function worker() {
    while (nextIdx < tasks.length) {
      const idx = nextIdx++; // Atomic in single-threaded JS (no await before ++)
      try {
        results[idx] = { status: 'fulfilled', value: await tasks[idx]() };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, () => worker()));
  return results;
}

// 3. Retry with Exponential Backoff + Full Jitter
async function withRetry(fn, { retries = 3, baseMs = 5, maxMs = 50, isRetryable = () => true } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      if (attempt >= retries || !isRetryable(err)) throw err;
      const delay = Math.random() * Math.min(maxMs, baseMs * 2 ** attempt);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

// 4. Error-Isolated Event Bus (on / once / off / emit)
class EventBus {
  constructor() { this.listeners = new Map(); }
  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(fn);
    return () => this.off(event, fn);
  }
  once(event, fn) {
    const off = this.on(event, (...args) => {
      off();
      fn(...args);
    });
    return off;
  }
  off(event, fn) { this.listeners.get(event)?.delete(fn); }
  emit(event, payload) {
    const errs = [];
    for (const fn of [...(this.listeners.get(event) || [])]) {
      try { fn(payload); } catch (e) { errs.push(e); }
    }
    return errs;
  }
}

// 5. In-Memory Transactional KV Store (BEGIN / COMMIT / ROLLBACK, nested!)
const DELETED = Symbol('DELETED');
class TransactionalKV {
  constructor() {
    this.base = new Map();
    this.layers = [];
  }
  set(key, val) {
    const target = this.layers.length ? this.layers[this.layers.length - 1] : this.base;
    target.set(key, val);
  }
  delete(key) {
    if (this.layers.length) this.layers[this.layers.length - 1].set(key, DELETED);
    else this.base.delete(key);
  }
  get(key) {
    for (let i = this.layers.length - 1; i >= 0; i--) {
      if (this.layers[i].has(key)) {
        const v = this.layers[i].get(key);
        return v === DELETED ? undefined : v;
      }
    }
    return this.base.get(key);
  }
  begin() { this.layers.push(new Map()); }
  rollback() {
    if (!this.layers.length) throw new Error('NO_ACTIVE_TRANSACTION');
    this.layers.pop();
  }
  commit() {
    if (!this.layers.length) throw new Error('NO_ACTIVE_TRANSACTION');
    const top = this.layers.pop();
    const target = this.layers.length ? this.layers[this.layers.length - 1] : this.base;
    for (const [k, v] of top.entries()) {
      if (v === DELETED && target === this.base) target.delete(k);
      else target.set(k, v);
    }
  }
}

// 6. Throttle (at most once per intervalMs)
function throttle(fn, intervalMs) {
  let last = 0;
  return (...args) => {
    const now = Date.now();
    if (now - last >= intervalMs) {
      last = now;
      return fn(...args);
    }
    return undefined;
  };
}

// --- Verify All 6 Drills ---
console.log('\n=== LAB 09: 6 Backend Machine-Coding Drills ===\n');

const lru = new LRUCache(2, 100);
lru.set('a', 1); lru.set('b', 2); lru.get('a'); lru.set('c', 3);
assert.equal(lru.get('b'), undefined); assert.equal(lru.get('a'), 1);
console.log('1. LRU Cache (O(1) + TTL)      : PASS');

let active = 0, peak = 0;
const tasks = Array.from({ length: 12 }, (_, i) => async () => {
  active++; peak = Math.max(peak, active);
  await new Promise((r) => setTimeout(r, 8));
  active--;
  if (i === 5) throw new Error('boom');
  return i;
});
const res = await runWithConcurrency(tasks, 3);
assert.equal(peak <= 3, true);
assert.equal(res[5].status, 'rejected');
assert.equal(res[0].value, 0);
console.log(`2. Concurrency Pool (peak=${peak}/3) : PASS`);

let tries = 0;
const val = await withRetry(async () => {
  if (++tries < 3) throw Object.assign(new Error('503'), { status: 503 });
  return 'ok';
}, { isRetryable: (e) => e.status === 503 });
assert.equal(val, 'ok'); assert.equal(tries, 3);
console.log(`3. Retry w/ Full Jitter (${tries} try): PASS`);

const bus = new EventBus();
const seen = [];
bus.on('order', () => { throw new Error('bad listener'); });
bus.once('order', (d) => seen.push(d));
const errs = bus.emit('order', 'ord_1');
bus.emit('order', 'ord_2');
assert.deepEqual(seen, ['ord_1']); assert.equal(errs.length, 1);
console.log('4. EventBus (once + isolation) : PASS');

const kv = new TransactionalKV();
kv.set('x', 10);
kv.begin(); kv.set('x', 20);
kv.begin(); kv.delete('x'); assert.equal(kv.get('x'), undefined);
kv.rollback(); assert.equal(kv.get('x'), 20);
kv.commit(); assert.equal(kv.get('x'), 20);
console.log('5. Transactional KV (nested)   : PASS');

let calls = 0;
const ping = throttle(() => ++calls, 50);
ping(); ping(); ping();
assert.equal(calls, 1);
console.log('6. Throttle                    : PASS');
console.log('\nAll 6 machine-coding drills passed!\n');

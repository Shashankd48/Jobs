// ============================================================================
// LAB 07: 8 Subtle Backend & Node.js Edge Cases Proven Live!
// Run: node backend-lab/07-edge-cases-proof.mjs
// ============================================================================
import crypto from 'node:crypto';

console.log('\n=== LAB 07: 8 Subtle Backend & Node.js Edge Cases ===\n');

// 1. Floating-point money bug vs minor-unit integer cents
const floatSum = 0.1 + 0.2;
const centsSum = (10 + 20) / 100;
console.log('1. Money float bug (0.1 + 0.2 === 0.3):', floatSum === 0.3, `(${floatSum}) | Integer cents:`, centsSum === 0.3);

// 2. Splitting $100 across 3 recipients without losing 1 cent
function splitCents(totalCents, parts) {
  const base = Math.floor(totalCents / parts);
  const remainder = totalCents - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < remainder ? 1 : 0));
}
console.log('2. Split $100.00 (10000c) 3 ways:', splitCents(10000, 3), 'sum =', splitCents(10000, 3).reduce((a, b) => a + b, 0));

// 3. Array.prototype.sort() lexicographical trap + mutation
const nums = [10, 2, 30, 5];
console.log('3. Naive .sort():', [...nums].sort(), '| Safe numeric toSorted:', nums.toSorted((a, b) => a - b));

// 4. Month-end billing bug (Jan 31 + 1 month -> Mar 3 instead of Feb 28!)
const naive = new Date('2027-01-31T00:00:00Z');
naive.setUTCMonth(naive.getUTCMonth() + 1);
function addMonthsClamped(date, months) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const targetDay = date.getUTCDate();
  const lastDayOfTarget = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(targetDay, lastDayOfTarget)));
}
console.log('4. Jan 31 + 1 mo naive:', naive.toISOString().slice(0, 10), '| Clamped:', addMonthsClamped(new Date('2027-01-31T00:00:00Z'), 1).toISOString().slice(0, 10));

// 5. CSV Formula Injection sanitizer
function sanitizeCsvCell(val) {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
console.log('5. CSV injection neutralized:', sanitizeCsvCell("=CMD|' /C calc'!A0"));

// 6. Promise.allSettled vs Promise.all for partial failure visibility
const settled = await Promise.allSettled([
  Promise.resolve('charged_card'),
  Promise.reject(new Error('email_timeout')),
  Promise.resolve('updated_crm'),
]);
console.log('6. Promise.allSettled statuses:', settled.map((s) => s.status));

// 7. Cryptographically safe OTP (NEVER Math.random()!)
const otp = crypto.randomInt(100000, 1000000);
console.log('7. CSPRNG 6-digit OTP:', otp, '(crypto.randomInt)');

// 8. O(1) LRU Cache with TTL (classic machine-coding drill!)
class LRUCache {
  constructor(capacity, ttlMs = 60_000) {
    this.capacity = capacity;
    this.ttlMs = ttlMs;
    this.map = new Map();
  }
  get(k) {
    const e = this.map.get(k);
    if (!e) return undefined;
    if (Date.now() > e.exp) { this.map.delete(k); return undefined; }
    this.map.delete(k); this.map.set(k, e);
    return e.v;
  }
  set(k, v) {
    if (this.map.has(k)) this.map.delete(k);
    else if (this.map.size >= this.capacity) this.map.delete(this.map.keys().next().value);
    this.map.set(k, { v, exp: Date.now() + this.ttlMs });
  }
}
const lru = new LRUCache(2);
lru.set('a', 1); lru.set('b', 2); lru.get('a'); lru.set('c', 3); // evicts 'b', keeps 'a'!
console.log('8. LRU evicted b (undef) & kept a (1):', { a: lru.get('a'), b: lru.get('b'), c: lru.get('c') });

// Note on setTimeout 32-bit overflow (2,147,483,647 ms ~= 24.85 days -> overflows to 1ms!)
console.log('   Bonus: MAX_32BIT_TIMEOUT_MS =', 2 ** 31 - 1, '(~24.85 days; anything higher fires immediately!)\n');

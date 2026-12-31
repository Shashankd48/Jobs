// ============================================================================
// LAB 08: Practical Backend DSA Patterns (6 Runnable Proofs + Assertions!)
// Run: node backend-lab/08-dsa-patterns.mjs
// ============================================================================
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 1. Sliding Window — Peak requests inside any windowMs span
export function maxRequestsInWindow(timestamps, windowMs) {
  const sorted = [...timestamps].sort((a, b) => a - b);
  let left = 0;
  let best = 0;
  for (let right = 0; right < sorted.length; right++) {
    while (sorted[right] - sorted[left] >= windowMs) left++;
    best = Math.max(best, right - left + 1);
  }
  return best;
}

// 2. Min-Heap (JS has no built-in heap!) — Top-K slowest API endpoints
export class MinHeap {
  constructor(compare = (a, b) => a - b) {
    this.data = [];
    this.compare = compare;
  }
  get size() { return this.data.length; }
  peek() { return this.data[0]; }
  push(val) {
    this.data.push(val);
    this._siftUp(this.data.length - 1);
  }
  pop() {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop();
    if (this.data.length > 0) {
      this.data[0] = last;
      this._siftDown(0);
    }
    return top;
  }
  _siftUp(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.compare(this.data[i], this.data[p]) >= 0) break;
      [this.data[i], this.data[p]] = [this.data[p], this.data[i]];
      i = p;
    }
  }
  _siftDown(i) {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const l = i * 2 + 1;
      const r = i * 2 + 2;
      if (l < n && this.compare(this.data[l], this.data[smallest]) < 0) smallest = l;
      if (r < n && this.compare(this.data[r], this.data[smallest]) < 0) smallest = r;
      if (smallest === i) break;
      [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
      i = smallest;
    }
  }
}

function topKSlowest(logs, k) {
  const heap = new MinHeap((a, b) => a.ms - b.ms);
  for (const log of logs) {
    if (heap.size < k) heap.push(log);
    else if (log.ms > heap.peek().ms) {
      heap.pop();
      heap.push(log);
    }
  }
  return heap.data.sort((a, b) => b.ms - a.ms);
}

// 3. Merge Intervals + Peak Concurrent Bookings (Sweep Line)
function mergeIntervals(intervals) {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged = [[...sorted[0]]];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    const last = merged[merged.length - 1];
    if (s < last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

function peakOverlap(intervals) {
  const events = [];
  for (const [s, e] of intervals) {
    events.push([s, 1], [e, -1]);
  }
  // On exact timestamp tie, end (-1) runs BEFORE start (+1) for half-open [s, e)
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0, peak = 0;
  for (const [, delta] of events) {
    cur += delta;
    peak = Math.max(peak, cur);
  }
  return peak;
}

// 4. Topological Sort (Kahn's BFS) + Cycle Detection
function topoSort(nodes, edges) {
  const inDeg = new Map(nodes.map((n) => [n, 0]));
  const adj = new Map(nodes.map((n) => [n, []]));
  for (const [u, v] of edges) {
    adj.get(u).push(v);
    inDeg.set(v, inDeg.get(v) + 1);
  }
  const q = nodes.filter((n) => inDeg.get(n) === 0);
  const order = [];
  while (q.length) {
    const cur = q.shift();
    order.push(cur);
    for (const nxt of adj.get(cur)) {
      inDeg.set(nxt, inDeg.get(nxt) - 1);
      if (inDeg.get(nxt) === 0) q.push(nxt);
    }
  }
  if (order.length !== nodes.length) throw new Error('CYCLE_DETECTED');
  return order;
}

// 5. Binary Search on Answer — Min workers to process job batches in <= maxHours
function minWorkersForDeadline(jobHours, maxHours) {
  let lo = 1;
  let hi = jobHours.reduce((a, b) => a + b, 0);
  const canFinish = (rate) => {
    const total = jobHours.reduce((sum, j) => sum + Math.ceil(j / rate), 0);
    return total <= maxHours;
  };
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (canFinish(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

// 6. Trie (Prefix Tree) — Autocomplete / Route Lookup
class Trie {
  constructor() { this.root = { children: new Map(), end: false }; }
  insert(word) {
    let cur = this.root;
    for (const ch of word) {
      if (!cur.children.has(ch)) cur.children.set(ch, { children: new Map(), end: false });
      cur = cur.children.get(ch);
    }
    cur.end = true;
  }
  startsWith(prefix, limit = 5) {
    let cur = this.root;
    for (const ch of prefix) {
      if (!cur.children.has(ch)) return [];
      cur = cur.children.get(ch);
    }
    const out = [];
    const dfs = (node, path) => {
      if (out.length >= limit) return;
      if (node.end) out.push(path);
      for (const [ch, child] of node.children.entries()) dfs(child, path + ch);
    };
    dfs(cur, prefix);
    return out;
  }
}

// --- Verify All 6 Patterns (only when executed directly) ---
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
console.log('\n=== LAB 08: Practical Backend DSA Patterns ===\n');

// [200, 950, 1050, 1100, 1150] all fall inside [200, 1200) -> 5 requests!
const peakWin = maxRequestsInWindow([100, 200, 950, 1050, 1100, 1150, 2500], 1000);
assert.equal(peakWin, 5);
console.log('1. Sliding Window max req/1s   :', peakWin);

const slowLogs = [
  { route: '/health', ms: 2 },
  { route: '/export', ms: 920 },
  { route: '/orders', ms: 140 },
  { route: '/search', ms: 610 },
  { route: '/ai/rag', ms: 1850 },
];
const top2 = topKSlowest(slowLogs, 2);
assert.deepEqual(top2.map((x) => x.route), ['/ai/rag', '/export']);
console.log('2. Min-Heap Top-2 slowest APIs :', top2.map((x) => `${x.route}(${x.ms}ms)`));

const merged = mergeIntervals([[9, 11], [10, 12], [12, 14], [15, 16]]);
assert.deepEqual(merged, [[9, 12], [12, 14], [15, 16]]);
assert.equal(peakOverlap([[9, 11], [10, 12], [12, 14]]), 2);
console.log('3. Merged slots / Peak overlap :', JSON.stringify(merged), '/ peak =', 2);

const order = topoSort(['db', 'redis', 'api', 'worker'], [['db', 'api'], ['redis', 'api'], ['db', 'worker']]);
assert.equal(order[order.length - 1] === 'api' || order[order.length - 2] === 'api', true);
assert.throws(() => topoSort(['a', 'b'], [['a', 'b'], ['b', 'a']]), /CYCLE_DETECTED/);
console.log('4. Topo Sort order (no cycle)  :', order.join(' -> '));

const minRate = minWorkersForDeadline([3, 6, 7, 11], 8);
assert.equal(minRate, 4);
console.log('5. Binary Search min rate      :', minRate);

const trie = new Trie();
['/api/orders', '/api/orders/bulk', '/api/auth/login', '/api/ai/stream'].forEach((r) => trie.insert(r));
assert.deepEqual(trie.startsWith('/api/o'), ['/api/orders', '/api/orders/bulk']);
console.log('6. Trie prefix "/api/o"        :', trie.startsWith('/api/o'));
console.log('\nAll 6 backend DSA proofs passed!\n');
}

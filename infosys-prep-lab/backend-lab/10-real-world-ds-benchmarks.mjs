// ============================================================================
// LAB 10: Real-World Data Structures — Measured Before vs After Benchmarks!
// Run: node backend-lab/10-real-world-ds-benchmarks.mjs
//
// Proves WHY picking the right data structure improves latency & RAM in real
// backend systems (NOT toy examples!).
// ============================================================================
import { MinHeap } from './08-dsa-patterns.mjs';

const now = () => performance.now();
const fmt = (ms) => `${ms.toFixed(2)}ms`;

console.log('\n=== LAB 10: Real-World DS Benchmarks (Naive vs Right Structure) ===\n');

// ----------------------------------------------------------------------------
// 1. Webhook / Idempotency Key Dedupe (20,000 stored keys, 5,000 lookups)
// ----------------------------------------------------------------------------
const keys = Array.from({ length: 20_000 }, (_, i) => `wh_evt_${i}`);
const probes = Array.from({ length: 5_000 }, (_, i) => `wh_evt_${(i * 7) % 25_000}`);
const keySet = new Set(keys);

let t0 = now();
let hitsArr = 0;
for (const p of probes) if (keys.includes(p)) hitsArr++;
const arrMs = now() - t0;

t0 = now();
let hitsSet = 0;
for (const p of probes) if (keySet.has(p)) hitsSet++;
const setMs = now() - t0;

console.log('1. Webhook Dedupe (20k stored x 5k checks)');
console.log(`   Array.includes (O(N)) : ${fmt(arrMs)} (hits=${hitsArr})`);
console.log(`   Set.has        (O(1)) : ${fmt(setMs)} (hits=${hitsSet})  -> ${(arrMs / Math.max(setMs, 0.01)).toFixed(0)}x faster!\n`);

// ----------------------------------------------------------------------------
// 2. Top-10 Slowest API Logs (200,000 log entries)
// ----------------------------------------------------------------------------
const logs = Array.from({ length: 200_000 }, (_, i) => ({
  id: i,
  ms: Math.floor(Math.random() * 5000),
}));

t0 = now();
const topSort = [...logs].sort((a, b) => b.ms - a.ms).slice(0, 10);
const sortMs = now() - t0;

t0 = now();
const heap = new MinHeap((a, b) => a.ms - b.ms);
for (const l of logs) {
  if (heap.size < 10) heap.push(l);
  else if (l.ms > heap.peek().ms) {
    heap.pop();
    heap.push(l);
  }
}
const topHeap = heap.data.sort((a, b) => b.ms - a.ms);
const heapMs = now() - t0;

console.log('2. Top-10 Slowest API Logs (200k entries)');
console.log(`   Full sort (O(N log N), O(N) RAM) : ${fmt(sortMs)} (top=${topSort[0].ms}ms)`);
console.log(`   Min-Heap  (O(N log K), O(K) RAM) : ${fmt(heapMs)} (top=${topHeap[0].ms}ms) -> ${(sortMs / Math.max(heapMs, 0.01)).toFixed(1)}x faster & 20,000x less RAM!\n`);

// ----------------------------------------------------------------------------
// 3. Route Matching (800 routes x 8,000 incoming HTTP requests)
// ----------------------------------------------------------------------------
const routes = Array.from({ length: 800 }, (_, i) => `/api/v1/resource-${i}/items`);
const routeRegexes = routes.map((r) => new RegExp(`^${r}$`));
const reqPaths = Array.from({ length: 8_000 }, (_, i) => routes[(i * 13) % routes.length]);

// Build simple segment Trie
const root = { children: new Map(), match: false };
for (const r of routes) {
  let cur = root;
  for (const seg of r.split('/').filter(Boolean)) {
    if (!cur.children.has(seg)) cur.children.set(seg, { children: new Map(), match: false });
    cur = cur.children.get(seg);
  }
  cur.match = true;
}
function matchTrie(path) {
  let cur = root;
  for (const seg of path.split('/').filter(Boolean)) {
    cur = cur.children.get(seg);
    if (!cur) return false;
  }
  return cur.match;
}

t0 = now();
let matchedRegex = 0;
for (const p of reqPaths) {
  for (const re of routeRegexes) {
    if (re.test(p)) { matchedRegex++; break; }
  }
}
const reMs = now() - t0;

t0 = now();
let matchedTrie = 0;
for (const p of reqPaths) if (matchTrie(p)) matchedTrie++;
const trieMs = now() - t0;

console.log('3. HTTP Route Matching (800 routes x 8,000 requests)');
console.log(`   Linear Regex Scan (O(R)) : ${fmt(reMs)} (matched=${matchedRegex})`);
console.log(`   Segment Trie      (O(L)) : ${fmt(trieMs)} (matched=${matchedTrie}) -> ${(reMs / Math.max(trieMs, 0.01)).toFixed(0)}x faster!\n`);

// ----------------------------------------------------------------------------
// 4. Fake-ID Cache Penetration Filter (Exact Set vs Bloom Filter Bit Array)
// ----------------------------------------------------------------------------
const validIds = Array.from({ length: 50_000 }, (_, i) => `prod_uuid_${i}`);
// Simple 3-hash Bloom Filter (~9.6 bits/item for ~1% false positive rate!)
const bitCount = 500_000; // 62.5 KB total!
const bits = new Uint8Array(Math.ceil(bitCount / 8));
const hash = (str, seed) => {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619) >>> 0;
  }
  return h % bitCount;
};
const addBloom = (id) => {
  for (const s of [2166136261, 31337, 99991]) {
    const idx = hash(id, s);
    bits[idx >> 3] |= 1 << (idx & 7);
  }
};
const hasBloom = (id) =>
  [2166136261, 31337, 99991].every((s) => {
    const idx = hash(id, s);
    return (bits[idx >> 3] & (1 << (idx & 7))) !== 0;
  });

for (const id of validIds) addBloom(id);
let falsePositives = 0;
for (let i = 0; i < 10_000; i++) {
  if (hasBloom(`bot_fake_${i}`)) falsePositives++;
}
const estSetBytes = validIds.length * 48; // Rough V8 string + Set slot footprint
console.log('4. Cache Penetration Defense (50,000 valid products, 10,000 bot fake IDs)');
console.log(`   Exact Set memory (est.) : ~${(estSetBytes / 1024).toFixed(0)} KB`);
console.log(`   Bloom Filter memory     : ${(bits.byteLength / 1024).toFixed(1)} KB (${(estSetBytes / bits.byteLength).toFixed(0)}x smaller!)`);
console.log(`   Bot DB queries blocked  : ${10_000 - falsePositives}/10,000 (${((1 - falsePositives / 10_000) * 100).toFixed(2)}% stopped before Postgres!)\n`);

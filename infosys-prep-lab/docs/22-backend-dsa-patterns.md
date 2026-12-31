---
title: "Practical Backend DSA Patterns (Node.js & JS)"
category: "DSA & Coding"
priority: "CRITICAL"
readTime: "16 min"
labLink: "/code-vault"
tags: ["DSA", "Sliding Window", "Heap", "Top-K", "Trie", "Topological Sort", "Intervals", "Binary Search", "Big-O"]
---

# Practical Backend DSA Patterns (What Actually Shows Up at 7 YoE)

> **Why These 9 Patterns Matter:** Senior backend rounds rarely ask obscure DP puzzles. They ask the data structures that **power real production systems** — rate limiters, LRU caches, URL routers, priority job queues, slot-conflict booking, and dependency DAG schedulers!

## Quick Pattern Recognition Table
| When the Problem Says... | Reach For | Complexity | Real Backend System |
| :--- | :--- | :--- | :--- |
| O(1) lookup, counts, duplicates, subarray sum | **HashMap / Set / Prefix Sum** | `O(N)` | Idempotency keys, request dedupe, rolling metrics |
| Last `K` seconds/items, longest valid streak | **Sliding Window / Two Pointers** | `O(N)` | Sliding window rate limiter, anomaly detection |
| O(1) cache get/put + evict oldest | **HashMap + Doubly Linked List (`Map`)** | `O(1)` | L1 LRU Cache, Redis eviction |
| Top-K largest/slowest, next scheduled job | **Min/Max Heap (Priority Queue)** | `O(N log K)` | Top-10 slow SQL queries, delayed job scheduler |
| Overlapping bookings, meeting rooms, downtime | **Sort + Merge Intervals** | `O(N log N)` | Calendar/doctor slot booking, SLA uptime calculation |
| Sorted search, consistent ring, min capacity | **Binary Search (incl. On Answer)** | `O(log N)` | Hash ring lookup, B-Tree, `git bisect`, pool sizing |
| Prefix match, autocomplete, route matching | **Trie / Radix Tree** | `O(L)` | Express/Fastify router, IP CIDR longest-prefix |
| Dependency order, cycle detection, org tree | **Graph (BFS / DFS / Topo Sort)** | `O(V + E)` | CI/CD DAG, DB migration order, circular DI check |
| Rolling max/min over last `K` readings | **Monotonic Deque / Stack** | `O(N)` | Peak latency alert window, trading span |

## 1. Sliding Window — Exact Rate Limiter & Subarray Window
```js
// Rolling max unique requests in a window or minimum window length
export function maxRequestsInWindow(timestamps, windowMs) {
  let left = 0;
  let best = 0;
  for (let right = 0; right < timestamps.length; right++) {
    while (timestamps[right] - timestamps[left] >= windowMs) {
      left++; // Shrink window from left until valid
    }
    best = Math.max(best, right - left + 1);
  }
  return best;
}
```
- **Edge cases:** Empty array, unsorted timestamps (sort first!), exact boundary (`>=` vs `>` — `[0, 1000)` is 1000ms!).

## 2. Min-Heap — Top-K Slowest API Endpoints in `O(N log K)`
Sorting 1,000,000 log lines takes `O(N log N)` RAM and CPU. Keeping a **Min-Heap of size `K`** keeps only the top `K` slowest endpoints in `O(K)` memory!
- **Interview Trap:** JavaScript has **NO built-in Heap** — know how to write `push`, `pop`, `siftUp`, `siftDown` cleanly! *(Runnable implementation in `backend-lab/08-dsa-patterns.mjs`.)*
- **Why Min-Heap for Top-K *Largest*?** The smallest element among the top K sits at the root — when a slower endpoint arrives (`latency > heap.peek()`), pop the root and push the new one!

## 3. Merge Intervals — Calendar Booking & Overlapping Holds
```js
// Check & merge overlapping [start, end) intervals (clinic shifts, SLA outages!)
export function mergeIntervals(intervals) {
  if (intervals.length <= 1) return intervals;
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const out = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const [start, end] = sorted[i];
    const last = out[out.length - 1];
    if (start < last[1]) {          // Use <= if touching intervals merge!
      last[1] = Math.max(last[1], end);
    } else {
      out.push([start, end]);
    }
  }
  return out;
}
```
- **Backend tie-in:** Minimum meeting rooms / peak concurrent active requests = **sweep-line** (`+1` at `start`, `-1` at `end`, sort events with `-1` before `+1` on ties!).

## 4. Topological Sort (Kahn's Algorithm BFS) — Job DAG & Cycle Detection
Determines valid execution order for tasks with dependencies (`A` must run before `B`) — AND detects circular dependencies (`NestJS` DI cycles, deadlocked migrations)!
```js
export function topoSort(nodes, edges) {
  const inDegree = new Map(nodes.map((n) => [n, 0]));
  const adj = new Map(nodes.map((n) => [n, []]));
  for (const [from, to] of edges) {
    adj.get(from).push(to);
    inDegree.set(to, inDegree.get(to) + 1);
  }
  const queue = [...nodes].filter((n) => inDegree.get(n) === 0);
  const order = [];
  while (queue.length) {
    const cur = queue.shift();
    order.push(cur);
    for (const next of adj.get(cur)) {
      inDegree.set(next, inDegree.get(next) - 1);
      if (inDegree.get(next) === 0) queue.push(next);
    }
  }
  if (order.length !== nodes.length) throw new Error('CYCLE_DETECTED');
  return order;
}
```
- **Tip:** If you pop multiple nodes with `inDegree === 0` simultaneously, those tasks can run **in parallel** using `Promise.all`!

## 5. Binary Search on Answer — Minimum Capacity / Worker Count
Whenever a question asks *"what is the **minimum** number of workers / bandwidth / rate limit to finish all jobs within `H` hours?"* and feasibility is **monotonic** (if `k` workers succeed, `k + 1` also succeed!) → Binary Search `[1, maxPossible]`!

## 6. Trie (Prefix Tree) — Autocomplete & Route Matching
Insert/search any prefix in **`O(L)`** (word length), independent of whether the dictionary has 1,000 or 10,000,000 keys! Fastify/Find-My-Way uses a **compressed Radix Trie** to match HTTP routes in nanoseconds.

## 7. Run the Live DSA Proofs!
```bash
npm run lab:dsa
```
Runs all 6 patterns (`Sliding Window`, `Min-Heap Top-K`, `Merge Intervals + Peak Concurrency`, `Topo Sort + Cycle Detection`, `Binary Search on Answer`, and `Trie Autocomplete`) with assertion checks in `backend-lab/08-dsa-patterns.mjs`.

<details>
<summary>Q: Why do we use a Min-Heap (not a Max-Heap) to find the Top-10 slowest requests among 10 million logs?</summary>

**Answer:** A Max-Heap over all 10M items wastes `O(N)` RAM and `O(N log N)` time. A **Min-Heap capped at size `K = 10`** keeps only the 10 slowest seen so far (`O(K)` RAM!). The fastest of the slow 10 sits at the root; every faster request is ignored in `O(1)`, and slower ones replace the root in `O(log 10)`!
</details>

<details>
<summary>Q: How does Kahn's Algorithm detect a circular dependency in migrations or NestJS modules?</summary>

**Answer:** Any node trapped inside a cycle (or depending on one) **never reaches `inDegree === 0`**, so it is never pushed into the queue. After the loop finishes, `order.length < totalNodes` proves a cycle exists!
</details>

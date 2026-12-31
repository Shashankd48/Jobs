---
title: "Core DSA Foundations: Trees, Graphs, Backtracking & DP"
category: "DSA & Coding"
priority: "CRITICAL"
readTime: "16 min"
labLink: "/code-vault"
tags: ["DSA", "Trees", "BST", "Graphs", "BFS", "DFS", "Dijkstra", "Backtracking", "Dynamic Programming", "Big-O"]
---

# Core DSA Foundations — Easy Explanations & Clean JS Templates

> **Rule of Thumb for 7 YoE:** You don’t need obscure competitive-programming tricks. Master **how to pick the right data structure fast**, write bug-free JS/TS, handle edge cases (`empty`, `1 node`, `cycles`, `negative numbers`), and state **Time & Space complexity** clearly!

## 1. Complete Big-O Data Structure Cheat Sheet

| Data Structure | Access | Search | Insert | Delete | Real Backend Use |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Array** | `O(1)` | `O(N)` | `O(N)` mid / `O(1)` end | `O(N)` | Ordered buffers, pagination lists |
| **HashMap (`Map`/`Set`)** | — | `O(1)` avg | `O(1)` avg | `O(1)` avg | Idempotency keys, caches, counts |
| **Linked List** | `O(N)` | `O(N)` | `O(1)` w/ ptr | `O(1)` w/ ptr | LRU Cache ordering, queues |
| **Stack / Queue** | `O(1)` top | `O(N)` | `O(1)` | `O(1)` | DFS, undo stack / BFS, job queues |
| **Balanced BST / B-Tree** | — | `O(log N)` | `O(log N)` | `O(log N)` | **PostgreSQL/MySQL indexes**, sorted ranges |
| **Heap (Priority Queue)** | `O(1)` peek | `O(N)` | `O(log N)` | `O(log N)` | Top-K slow APIs, cron/delayed scheduler |
| **Trie (Prefix Tree)** | — | `O(L)` | `O(L)` | `O(L)` | Express/Fastify router, autocomplete |
| **Graph (Adj List)** | — | `O(V+E)` | `O(1)` edge | `O(E)` | Dependencies, social graph, routing |

> **JS Performance Trap:** Calling `array.shift()` inside a large BFS loop is **`O(N)`** per pop (turns BFS into `O(V²)`!). For big graphs, use a pointer index (`let head = 0; const cur = queue[head++];`) for true `O(1)` dequeue!

---

## 2. Trees & Binary Search Trees (BST)
- **DFS Traversals:**
  - **Preorder (`root → left → right`):** serialize/clone tree structure.
  - **Inorder (`left → root → right`):** visits **BST nodes in sorted ascending order!**
  - **Postorder (`left → right → root`):** delete tree, evaluate expressions, bottom-up heights.
- **BFS (Level Order):** shortest path in unweighted tree, print tree level by level (org charts, category menus!).

```js
// Validate BST (Classic Trap: checking only node.left < node < node.right is WRONG!)
// Must pass (min, max) bounds down the entire subtree!
export function isValidBST(node, min = -Infinity, max = Infinity) {
  if (!node) return true;
  if (node.val <= min || node.val >= max) return false;
  return isValidBST(node.left, min, node.val) && isValidBST(node.right, node.val, max);
}
```
- **Tree Edge Cases:** Empty tree (`null`), single node, skewed tree (depth = `N` → stack overflow on recursion!).

---

## 3. Graphs — BFS vs DFS vs Dijkstra

```mermaid
flowchart TD
    G{"What graph question?"} -->|Shortest path,\nunweighted edges| BFS["BFS (Queue + pointer)\nO(V + E)"]
    G -->|Weighted positive\nedge costs| DIJ["Dijkstra (Min-Heap)\nO((V + E) log V)"]
    G -->|Dependency order\nor cycle in DAG| TOPO["Kahn's Topo Sort\nO(V + E)"]
    G -->|Connected components,\nflood fill, paths| DFS["DFS / Union-Find\nO(V + E)"]
```

```js
// Clean BFS Shortest Path in Unweighted Graph (O(1) dequeue via head pointer!)
export function shortestHops(adj, start, target) {
  const queue = [[start, 0]];
  const visited = new Set([start]);
  let head = 0;

  while (head < queue.length) {
    const [node, dist] = queue[head++];
    if (node === target) return dist;
    for (const next of adj.get(node) || []) {
      if (!visited.has(next)) {
        visited.add(next); // Mark visited on ENQUEUE (not dequeue!) to prevent duplicates!
        queue.push([next, dist + 1]);
      }
    }
  }
  return -1; // Unreachable
}
```
- **Common Graph Trap:** Marking `visited` on *dequeue* instead of *enqueue* pushes the same node dozens of times and blows up memory!

---

## 4. Two Pointers & Prefix Sums (Zero Extra Loops!)
- **Two Pointers:** Sorted two-sum, palindrome check, container with most water, removing duplicates in-place (`O(N)` time, `O(1)` space!).
- **Prefix Sum + HashMap:** Count subarrays summing to `K` (including **negative numbers**, where Sliding Window fails!):
```js
export function countSubarraysWithSum(nums, k) {
  const seen = new Map([[0, 1]]);
  let sum = 0, count = 0;
  for (const x of nums) {
    sum += x;
    count += seen.get(sum - k) || 0;
    seen.set(sum, (seen.get(sum) || 0) + 1);
  }
  return count;
}
```

---

## 5. Backtracking (Choose → Explore → Undo)
Use when asked for **all combinations, permutations, subsets, or valid paths**:
1. Push choice to `path`
2. Recurse deeper
3. Pop choice (**undo!**) to try the next branch cleanly!
- **Backend example:** Generating all valid RBAC permission sets, coupon combinations, or constraint-based scheduling.

---

## 6. Essential Dynamic Programming (Only the 5 High-ROI Patterns!)
Don't memorize 100 DP formulas! Recognize **overlapping subproblems + optimal substructure**:
1. **1D Linear (`Climbing Stairs` / `House Robber`):** `dp[i]` depends only on `dp[i-1]` and `dp[i-2]` → compress to **`O(1)` space!**
2. **Unbounded Knapsack (`Coin Change`):** minimum coins/requests to reach target `amount`.
3. **0/1 Knapsack (`Partition Equal Subset Sum`):** take-or-skip each item **once**.
4. **Two-String Grid (`LCS` / `Edit Distance`):** diff tools, spellcheck, fuzzy search!
5. **Longest Increasing Subsequence (`LIS`):** `O(N²)` DP or `O(N log N)` binary search tails!

```js
// Coin Change (Bottom-Up DP) — Time: O(amount * coins.length) | Space: O(amount)
export function minCoins(coins, amount) {
  const dp = new Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let a = 1; a <= amount; a++) {
    for (const c of coins) {
      if (a >= c) dp[a] = Math.min(dp[a], dp[a - c] + 1);
    }
  }
  return dp[amount] === Infinity ? -1 : dp[amount];
}
```

## 7. 5-Step Approach When You Freeze on Any Coding Question
1. **Clarify inputs & edge cases:** empty, single item, duplicates, negative values, huge `N` (does `O(N²)` time out?).
2. **Say the brute force in 10 seconds** (`O(N²)`), then spot the repeated work!
3. **Match the pattern** (sorted → two pointers/binary search; lookup → HashMap; Top-K → Heap; dependencies → Graph).
4. **Write clean modular code** with clear names — keep JS quirks safe (`nums.sort((a, b) => a - b)`!).
5. **Dry-run 1 small example + 1 edge case** out loud *before* saying "I'm done!"

<details>
<summary>Q: When does Sliding Window FAIL and require Prefix Sum + HashMap instead?</summary>

**Answer:** Sliding Window relies on shrinking the left pointer monotonically reducing the sum — which breaks the instant the array contains **negative numbers**! With negative numbers, use **Prefix Sum + HashMap** (`seen.get(sum - k)`), which runs in `O(N)` regardless of sign!
</details>

<details>
<summary>Q: Why is `visited.add(next)` placed when *enqueuing* in BFS instead of when *dequeuing*?</summary>

**Answer:** In a dense graph, 10 neighboring nodes can all see `next` before `next` reaches the front of the queue. Marking visited on enqueue ensures each node enters the queue **at most once**, keeping memory and runtime strictly `O(V + E)`!
</details>

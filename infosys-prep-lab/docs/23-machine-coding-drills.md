---
title: "6 Classic Backend Machine-Coding Drills (Node.js)"
category: "DSA & Coding"
priority: "CRITICAL"
readTime: "15 min"
labLink: "/code-vault"
tags: ["Machine Coding", "LRU Cache", "Concurrency Pool", "Event Bus", "Transactional KV", "Debounce", "Retry Jitter"]
---

# 6 Classic Backend Machine-Coding Drills (Type Cold!)

> **How Senior Live-Coding Rounds Are Graded:** It’s not just getting the right answer — interviewers score **clean decomposition, edge-case handling, time/space complexity, error isolation, and clear naming**!

## Drill 1: `O(1)` LRU Cache with TTL
- **Why interviewers love it:** Tests HashMap + Doubly Linked List intuition AND Node.js `Map` insertion-order mastery!
- **Edge cases to mention:** `capacity <= 0`, updating existing key (must refresh recency without growing size!), checking TTL expiry *before* returning on `get()` (don't count expired key as hit!).
- **Real-world tie-in:** L1 in-memory cache in Node.js pods (paired with Redis Pub/Sub invalidation!).

## Drill 2: Bounded Async Concurrency Pool (`runWithConcurrency`)
- **Prompt:** *"Fetch 500 URLs or send 500 emails, but run AT MOST 5 requests concurrently and preserve result order!"*
- **Why `Promise.all` fails:** Opens 500 sockets at once → rate-limited (`429`), exhausted pool, or OOM!
- **Why chunking (`batches of 5`) is suboptimal:** One slow request in batch 1 stalls the other 4 worker slots idle!
- **Optimal solution:** Spawn `Math.min(limit, tasks.length)` async workers pulling from a shared `nextIndex++` pointer (safe in single-threaded JS synchronous turn!) and writing into `results[idx]` using `PromiseSettledResult` semantics!

## Drill 3: Retry With Exponential Backoff + Full Jitter
- **Must-have checks:**
  - `isRetryable(err)` callback (retry `429/502/503/504/ECONNRESET`, **NEVER `400/401/403/404`!**).
  - Honor `Retry-After` header if present.
  - Full jitter: `Math.random() * Math.min(maxDelay, base * 2 ** attempt)` to avoid synchronized retry storms!

## Drill 4: Typed In-Memory Pub/Sub Event Bus (`on`, `once`, `off`, `emit`)
- **Edge cases:**
  - Returning an `unsubscribe()` function from `on()`.
  - Handling `once()` cleanly even if unsubscribed before firing.
  - Isolating listener exceptions inside `try/catch` so 1 broken subscriber never stops the other 4!
  - Preventing mutation-during-iteration if a listener calls `off()` while `emit()` loops (`[...listeners]`).

## Drill 5: In-Memory Key-Value Store With Nested Transactions (`BEGIN / COMMIT / ROLLBACK`)
- **Super popular 45-min senior coding prompt (Redis-style)!**
- **Clean design:** Maintain a `stack` of overlay `Map`s (`layers`).
  - `set(k, v)` writes to top layer (using a unique `DELETED` Symbol tombstone for `delete(k)` so deleting a key committed in a parent layer hides it!).
  - `get(k)` scans from top layer down to base store!
  - `BEGIN` pushes a new empty `Map`.
  - `ROLLBACK` pops the top `Map` (`O(1)` instant undo!).
  - `COMMIT` merges top layer into the layer beneath it (or commits to base if stack size = 1)!
- **Edge cases:** Calling `COMMIT`/`ROLLBACK` with no open tx, deleting a key inside nested tx then rolling back, reading uncommitted writes inside inner tx!

## Drill 6: Debounce vs Throttle (Rate-Shaping Utilities)
- **Debounce:** Wait until calls **stop** for `delayMs` (search box autocomplete, config reload file watcher). Support `.cancel()` to avoid leaks!
- **Throttle:** Fire **at most once** every `intervalMs` (scroll events, periodic metrics flush, outgoing API pacing).

## Run All 6 Live With Verification Assertions!
```bash
npm run lab:coding
```
Full clean reference code lives in `backend-lab/09-machine-coding.mjs` (browseable inside the **VS Code Vault** at `/code-vault`!).

<details>
<summary>Q: In `runWithConcurrency`, why is `const idx = nextIndex++;` safe without a mutex?</summary>

**Answer:** Node.js executes synchronous JavaScript lines atomically on a single thread. Between reading `nextIndex` and incrementing it there is **no `await`**, so two workers can never claim the same `idx`. The `await` happens *after* `idx` is already assigned locally!
</details>

<details>
<summary>Q: In the Transactional KV Store, why do we need a `DELETED` Symbol tombstone instead of calling `topLayer.delete(k)`?</summary>

**Answer:** If `k` exists in the committed base store and you just call `topLayer.delete(k)`, `get(k)` will keep falling through to the base store and return the old value! Storing `topLayer.set(k, DELETED)` shadows the base key until `COMMIT` deletes it from base (or `ROLLBACK` discards the tombstone cleanly!).
</details>

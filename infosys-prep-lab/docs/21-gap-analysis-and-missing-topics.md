---
title: "7-YoE Gap Analysis, Missing Topics & Capacity Math"
category: "Strategy"
priority: "CRITICAL"
readTime: "15 min"
labLink: "/faq"
tags: ["Gap Analysis", "Consistent Hashing", "Bloom Filter", "OpenSearch", "OLTP vs OLAP", "Capacity Math", "k6", "Priorities"]
---

# Honest Gap Analysis & Remaining High-ROI Backend Topics

> **Purpose:** Shows you **what is already strong**, **what was missing (now added!)**, **where to spend 80% of your study time for a 7-YoE loop**, plus crash courses on the 4 remaining classic backend primitives (**Consistent Hashing, Bloom Filters, OpenSearch/OLAP, and Capacity Estimation Math**).

## 1. Honest Audit: Where You Should Focus Most (7-YoE Priority Matrix)

| Priority | Topic Area | Current Site Coverage | Why It Matters at 7 YoE |
| :---: | :--- | :--- | :--- |
| **P0 (Must Nail Cold)** | Concurrency, Locking & Idempotency | Very Strong (`doc 01`, Lab, SQL, FAQ) | Tested in almost every senior backend screen |
| **P0 (Must Nail Cold)** | Redis OOM, Caching & Stampede | Very Strong (`doc 02`, Lab, Lua, FAQ) | Classic production outage scenario |
| **P0 (Must Nail Cold)** | Production Ops, Outages & Nginx/Linux | Strong (`doc 03`, `doc 20`, War Room!) | Differentiates real operators from tutorial devs |
| **P0 (Must Nail Cold)** | Security Risks & Fixes (OWASP + Cloud + AI) | Strong (`doc 09`, **`doc 19` NEW!**) | Huge senior bar-raiser expectation |
| **P0 (Must Nail Cold)** | Databases, MVCC, Indexes & Migrations | Very Strong (`doc 04/05`, SQL Vault) | Daily bread-and-butter bottleneck |
| **P1 (High Differentiator)** | AI-First / GenAI (LLM, RAG, Agents, MCP) | Very Strong (`docs 10, 14–17`, Code!) | Fast-growing requirement across 2026–27 senior roles |
| **P1 (High Differentiator)** | Design Patterns & Clean Architecture | Strong (**`doc 18` NEW!**) | Tested in LLD / PR-review / refactoring rounds |
| **P1 (High Differentiator)** | Distributed Systems (Outbox, Saga, Queues) | Very Strong (`doc 06`, `doc 11`) | Core system design building blocks |
| **P1 (High Differentiator)** | AWS Cloud & FinOps | Strong (`doc 07`, Terraform, SVG) | Expected ownership for cloud-native roles |
| **P2 (Round Out Edges)** | Search/OLAP, Hashing, Bloom Filters, Capacity Math | Covered right below! | Elevates System Design whiteboard rounds |

> **Recommended Focus Rule (If Time Is Tight):** Spend **50%** on **P0** (master Top 30 FAQ + Case Studies `01`, `02`, `03`, `19`, `20`), **35%** on **P1** (`14`–`18` + System Designs), and **15%** skimming **P2** below!

---

## 2. Consistent Hashing (Sharding, Redis Cluster & Load Balancing)
**Problem:** With naive `hash(key) % N`, adding 1 new server (`N = 4 → 5`) remaps **~80% of ALL cache keys**, causing a massive cache-miss storm!
**Solution:** Place both servers and keys on a virtual **0 → 2³²−1 ring**. Each key maps clockwise to the next server. Adding/removing 1 server only moves **`~1/N` of keys**!
- **Virtual Nodes (vnodes):** Assign each physical server e.g. `150` random points on the ring so load stays balanced evenly (prevents one server from getting 50% of traffic!).
```mermaid
flowchart LR
    K["Key hash(user:42)"] --> RING["Hash Ring (0..2^32)"]
    RING -->|"Clockwise next node"| S2["Node B (vnode #17)"]
    S2 -.add Node D.-> ONLY["Only ~1/N keys move\n(NOT 80%!)"]
```

## 3. Probabilistic Data Structures (Tiny RAM, Big Scale!)
| Structure | What It Answers | Memory Magic | Real Production Use |
| :--- | :--- | :--- | :--- |
| **Bloom Filter** | *"Definitely NOT in set"* vs *"Maybe in set"* (zero false negatives!) | Millions of keys in a few MB | Stop **Cache Penetration** (reject fake IDs before DB!), check compromised passwords, SSTable lookups |
| **HyperLogLog (Redis `PFADD`/`PFCOUNT`)** | Approximate unique count (~0.8% error) | **12 KB** per counter even for **1B users!** | Unique daily visitors, distinct ad impressions |
| **Bitmaps / Roaring Bitmaps** | Boolean flags per user ID | 1M users = **125 KB** | Daily active user streaks (`BITOP AND` retention!) |
| **Geohash / PostGIS** | Nearby locations within radius | Spatial B-Tree / prefix | Uber drivers, nearby restaurants/clinics |

## 4. Search Engines (OpenSearch / Elasticsearch) & OLTP vs OLAP
- **Why `SELECT * FROM products WHERE description LIKE '%wireless noise%'` dies:** Leading wildcard `%` disables B-Tree indexes → scans millions of rows!
- **How OpenSearch / Elasticsearch wins:** Builds an **Inverted Index** (maps every word/token → sorted list of doc IDs containing it!) with BM25 relevance scoring, fuzzy typo tolerance, and fast faceted filters (`brand`, `price`).
- **Syncing Postgres → OpenSearch safely:** Use **Transactional Outbox → SQS → Worker** (or Debezium CDC) so writes never lose sync! *Never* treat OpenSearch as your primary source of truth!
- **OLTP vs OLAP:**
  - **OLTP (PostgreSQL / MySQL):** Row-oriented, fast single-row lookups & ACID transactions (`POST /orders`).
  - **OLAP (ClickHouse / BigQuery / Redshift / S3 Parquet + Athena):** Column-oriented, compresses columns 10×, blasts through 100M-row revenue aggregations in milliseconds! **Never run heavy 5-year BI group-bys on your checkout primary!**

## 5. Back-of-the-Envelope Capacity Math (45-Min System Design Cheat Sheet)
**Handy Powers & Benchmarks (Memorize These 6!):**
- `1 day = 86,400 seconds` (~`10⁵ s`) → **1M req/day ≈ 12 RPS** (peak ≈ `3×–5×` = **40–60 RPS**!).
- **100M req/day ≈ 1,200 RPS** (peak ≈ **4,000–6,000 RPS**!).
- **Latency sanity:** L1 RAM `~0.1ms` | Same-AZ Redis `~1ms` | Indexed PG query `~2–10ms` | Cross-AZ RTT `~1–2ms` | S3 `~20–80ms` | LLM TTFT `~300–1500ms`.
- **Little’s Law (`L = λ × W`):** Concurrency = RPS × avg latency (sec).
  - Example: `500 RPS` × `0.05s (50ms)` = **`25` concurrent in-flight requests**!
  - If an external payment API slows down to `2s`, concurrency explodes to `500 × 2 =` **`1,000` open sockets** — **that’s how slow dependencies melt healthy pools!**
- **Storage quick math:** `1,000 bytes/row × 10M rows = 10 GB` (budget `~2×–3×` including indexes, WAL & MVCC headroom!).
- **Single-node rough ceilings:** Node.js API `~2k–10k RPS` (I/O bound) | Tuned Postgres `~1k–5k writes/s` (depends on indexes/NVMe) | Single Redis shard `~50k–100k ops/s`.

## 6. Testing Beyond Unit Tests (Often Missed at 7 YoE!)
1. **Contract Testing (Pact / OpenAPI diff in CI):** Proves backend PRs won’t break mobile/Next.js consumers without needing fragile full-stack staging runs!
2. **Testcontainers:** Spin up real ephemeral Postgres/Redis containers inside Jest/Vitest integration tests — catches real SQL locking, `NULL`, and index bugs!
3. **Shadow Traffic (Dark Launching):** Mirror 1–5% of real read traffic to a new rewritten service, diff responses silently, and return the old response to users until parity hits `99.99%`!
4. **Chaos / Failure Injection:** Deliberately kill 1 pod, add 200ms Redis latency, or revoke a replica in Staging during quarterly GameDays to prove circuit breakers & alerts actually fire!

<details>
<summary>Q: Using Little’s Law, your API serves 400 RPS cleanly at 25ms latency. Suddenly a third-party API slows to 1.5s — what happens?</summary>

**Answer:** At 25ms (`0.025s`), concurrency is `400 × 0.025 = 10` active requests. At `1.5s`, concurrency jumps **60×** to `400 × 1.5 = 600` simultaneous in-flight requests — exhausting DB pools, HTTP agents, and container RAM in seconds! Fix with **tight timeouts, circuit breakers, bulkheads, and load shedding**!
</details>

<details>
<summary>Q: Why would you choose OpenSearch over PostgreSQL full-text search for an e-commerce catalog?</summary>

**Answer:** Postgres `tsvector` + `pg_trgm` handles small-to-medium internal search nicely with zero extra infra. OpenSearch shines when you need **typo tolerance, synonym tuning, custom analyzers, real-time faceted aggregations** across millions of SKUs, and horizontal shard scaling isolated from transactional checkout writes (keep Postgres as source of truth and sync via Outbox/CDC!).
</details>

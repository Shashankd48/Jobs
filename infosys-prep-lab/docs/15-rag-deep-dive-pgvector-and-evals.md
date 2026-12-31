---
title: "RAG Deep Dive: Chunking, pgvector, Hybrid RRF & Evals"
category: "AI & GenAI"
priority: "CRITICAL"
readTime: "16 min"
labLink: "/labs/ai-rag"
tags: ["RAG", "Chunking", "Embeddings", "pgvector", "HNSW", "IVFFlat", "Hybrid Search", "RRF", "Reranking", "RAGAS"]
---

# RAG Deep Dive: Ingestion, `pgvector`, Hybrid Search & Evals

> **What RAG Actually Does:** Instead of hoping an LLM memorized your private company data, RAG **searches your authorized documents first**, pastes the top matching passages into the prompt, and forces the model to answer *only* from those passages with citations!

## 1. Chunking Strategies (The #1 Hidden Cause of Bad RAG!)

| Strategy | How It Splits | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **Fixed Token + Overlap** | e.g., 500 tokens, 75-token overlap | Simple, predictable | Slices tables, SQL, and paragraphs mid-thought! |
| **Recursive / Structure-Aware** | Splits by Markdown `#`, paragraphs, sentences, then tokens | **Best default!** Keeps headings & code intact | Needs slight parser logic per file type |
| **Parent-Child (Small-to-Big)** | Embed tiny child chunks (150–250 tok) for sharp matching; return full parent section (800–1200 tok) to LLM | **Best accuracy!** Crisp search + rich answer context | Slightly larger storage |
| **Contextual Retrieval** | Prepend a 1-sentence doc summary to each chunk before embedding | Fixes orphan chunks like *"It rose 14% in Q3"* | Extra one-time ingestion LLM cost |

> **Golden Chunking Rule:** Always attach **metadata** to every chunk: `tenant_id`, `doc_id`, `doc_version`, `section_title`, `page`, `acl_roles[]`, `content_sha256`!

## 2. Embeddings & Vector Storage (`pgvector` SQL Schema)

```sql
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE doc_chunks (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID NOT NULL,
  doc_id         UUID NOT NULL,
  acl_roles      TEXT[] NOT NULL DEFAULT '{public}',
  source_title   TEXT NOT NULL,
  content        TEXT NOT NULL,
  content_hash   TEXT NOT NULL,                  -- Dedupes unchanged chunks on re-ingest!
  -- Generated tsvector for fast PostgreSQL BM25-style keyword search!
  tsv            TSVECTOR GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  embedding      VECTOR(1536) NOT NULL,          -- Match your embedding model dimension!
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dense vector index: HNSW (fast, high recall, higher RAM, incremental inserts!)
CREATE INDEX idx_chunks_embedding_hnsw
  ON doc_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- Sparse lexical index (GIN) for exact error codes (40P01), SKUs, function names!
CREATE INDEX idx_chunks_tsv_gin ON doc_chunks USING GIN (tsv);

-- Metadata ACL pre-filter index
CREATE INDEX idx_chunks_tenant_doc ON doc_chunks (tenant_id, doc_id);
```

### HNSW vs IVFFlat
- **HNSW:** Higher recall, faster queries, works incrementally as docs arrive, **uses more RAM**. Default choice for most production apps!
- **IVFFlat:** Smaller memory footprint, needs representative training data + periodic rebuilds as dataset shifts, lower recall at tight speed targets.
- **Dedicated Vector DB (OpenSearch / Qdrant / Pinecone) vs `pgvector`:** Start with **PostgreSQL + `pgvector`** when you already run Postgres and have <10–20M vectors — ACID joins with `tenant_id`, RBAC, and zero extra infra! Move to OpenSearch/Qdrant when vector scale, sharding, or high QPS filtering outgrows Postgres RAM.

## 3. Hybrid Search + Reciprocal Rank Fusion (RRF) in Real SQL!
Why hybrid? Dense vectors understand *meaning* (“server ran out of memory” ≈ “OOM”). Keyword search (`tsvector`/BM25) hits **exact codes (`40P01`, `ERR_CONN_REFUSED`, order IDs, names)** that embeddings blur!

```sql
WITH vec_search AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY embedding <=> $query_vec::vector) AS r
  FROM doc_chunks
  WHERE tenant_id = $tenant_id AND acl_roles && $user_roles::text[] -- ACL PRE-FILTER!
  ORDER BY embedding <=> $query_vec::vector
  LIMIT 30
),
kw_search AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY ts_rank_cd(tsv, plainto_tsquery('english', $q)) DESC) AS r
  FROM doc_chunks
  WHERE tenant_id = $tenant_id AND acl_roles && $user_roles::text[]
    AND tsv @@ plainto_tsquery('english', $q)
  LIMIT 30
)
SELECT c.id, c.source_title, c.content,
       COALESCE(1.0 / (60 + v.r), 0.0) + COALESCE(1.0 / (60 + k.r), 0.0) AS rrf_score
FROM vec_search v
FULL OUTER JOIN kw_search k ON v.id = k.id
JOIN doc_chunks c ON c.id = COALESCE(v.id, k.id)
ORDER BY rrf_score DESC
LIMIT 15; -- Optionally pass top 15 through a Cross-Encoder Reranker -> top 5!
```

## 4. 5 Sneaky Production RAG Failure Modes
1. **Multi-Tenant HNSW Over-Filtering Trap:** Global HNSW scans top `ef_search` neighbors *first*; if Tenant A owns only 0.5% of rows, filtering `WHERE tenant_id = A` can return **0 rows**! Fix: enable `SET hnsw.iterative_scan = 'relaxed_order';` (pgvector 0.8+), partition by `tenant_id`, or use filtered kNN in OpenSearch/Qdrant.
2. **Stale / Deleted Document Ghost Answers:** User deletes confidential PDF from S3, yet its vectors stay in `doc_chunks` forever → chatbot keeps quoting deleted secrets! **Fix:** S3 delete event → delete `doc_chunks WHERE doc_id = $1` AND purge semantic cache for that tenant!
3. **Embedding Model Upgrade Mismatch:** Switching from model A (1536-dim) to model B (1024-dim or same dim different vector space) makes old & new vectors incomparable! Always store `embedding_model` version column and **re-embed into a shadow column/index before swapping!**
4. **Re-Ingesting Unchanged Docs Burns Money:** Hash each chunk (`sha256`) and skip calling the embeddings API when `content_hash` hasn't changed!
5. **ACL Leaks via Prompt Instructions:** Never retrieve HR/Finance chunks and tell the LLM *"hide secrets from non-admins."* Filter `tenant_id` and `acl_roles` in SQL **before** the prompt exists!

## 5. Debugging Hallucinations & Measuring Quality (Evals)
Always **bisect Retrieval vs Generation**:
1. Print the exact top-5 retrieved chunks for the failing question.
   - **Fact NOT in top-5?** → **Retrieval bug** (fix chunking, hybrid search, query rewriting, reranker, or stale index).
   - **Fact IS in top-5, yet LLM answered wrong?** → **Generation bug** (lower temperature, tighten grounding prompt, require inline `[source]` citations, add *"say I don't know if missing"* rule, or upgrade model).
2. **CI Golden Eval Dataset (50–200 real edge cases):**
   - **Retrieval:** `Recall@K`, `MRR` (Mean Reciprocal Rank).
   - **Generation:** **Faithfulness / Groundedness** (claims supported by retrieved chunks), **Answer Relevance**, **Citation Accuracy**.
   - **Safety:** `0` cross-tenant leaks, `0` PII leaks, `100%` Zod schema pass!

<details>
<summary>Q: What does a Cross-Encoder Reranker do, and why don’t we run it on all 100,000 chunks?</summary>

**Answer:** Bi-encoders (embeddings) encode query and document *separately* so search is super fast (~10ms over millions of chunks) but slightly rough. A **Cross-Encoder Reranker** reads *(query + chunk) together* with full attention — dramatically sharper relevance! Because it’s slower, run fast Hybrid RRF to narrow 100,000 → top **20**, then rerank those 20 → top **5** for the LLM!
</details>

<details>
<summary>Q: Why is `FULL OUTER JOIN` used in the Hybrid RRF SQL query instead of `INNER JOIN`?</summary>

**Answer:** `INNER JOIN` would throw away chunks found by ONLY vector search (semantic match with zero exact keyword overlap) OR ONLY keyword search (exact error code `40P01` missed by vector search). `FULL OUTER JOIN` keeps hits from *either* retriever and boosts chunks found by *both*!
</details>

---
title: "LLM Fundamentals & Backend Integration"
category: "AI & GenAI"
priority: "CRITICAL"
readTime: "14 min"
labLink: "/labs/ai-rag"
tags: ["LLM", "Tokens", "Context Window", "Prompt Caching", "Structured Outputs", "SSE", "Model Routing", "Fine-Tuning vs RAG"]
---

# LLM Fundamentals & Production Backend Integration

> **Core Mental Model:** Treat every Large Language Model (LLM) as a **slow (1–15s), probabilistic, token-priced, rate-limited external microservice** — not a deterministic function call!

## 1. How LLMs Work From a Backend Engineer's View

```mermaid
flowchart LR
    T["Text Prompt\n(System + Context + User)"] --> TOK["Tokenizer\n(~4 chars ≈ 1 token)"]
    TOK --> M["Transformer Model\n(Predicts next token)"]
    M --> S["Sampling\n(temperature / top_p)"]
    S --> OUT["Streamed Output\nTokens (SSE)"]
```

| Concept | Plain-English Meaning | Backend Impact |
| :--- | :--- | :--- |
| **Token** | Sub-word chunk (~0.75 English words, ~4 chars). Numbers & code split into *more* tokens! | Pricing, rate limits (`TPM`), and context window are ALL measured in tokens — not characters. |
| **Context Window** | Max tokens the model can see in **one call** (input + output combined). | Larger context ≠ free! Bigger prompts raise latency, cost, and **"lost in the middle"** accuracy drops. |
| **Temperature / `top_p`** | Controls randomness. `0` = deterministic/focused; `0.8+` = creative. | Use `temperature: 0` (or low `0.1`) for extraction, classification, SQL, JSON, and grounded RAG! |
| **TTFT vs TPOT** | **TTFT** = Time To First Token (snappy feel); **TPOT** = Time Per Output Token (stream speed). | Streaming SSE cuts perceived wait from 8s down to ~0.4s TTFT! |
| **Statelessness** | LLMs have **zero memory** between HTTP requests. | Your backend MUST store chat history in Postgres/Redis and re-send summarized/recent turns each call! |

## 2. RAG vs Fine-Tuning vs Long Context (Classic Interview Question!)

| Approach | Best For | Avoid When | Cost / Freshness |
| :--- | :--- | :--- | :--- |
| **Prompt Engineering + Caching** | Small static rules, tone, <50KB reference docs | Dynamic large knowledge bases | Lowest cost; instant update |
| **Long Context Window** | Analyzing 1 entire contract/book/repo once | Multi-tenant apps with 10,000+ docs or repeated queries | High per-call token cost! |
| **RAG (Retrieval-Augmented Gen)** | **90% of enterprise apps:** private docs, live data, citations, permissions/ACLs | Teaching a brand-new formatting style or domain jargon alone | Moderate; **instant updates & deletes!** |
| **Fine-Tuning** | Consistent tone/output format, classification speed, smaller/cheaper model distillation | **Adding frequently changing facts** (docs change tomorrow!) | High training/eval cost; stale facts! |

> **Best Senior Answer:** *"Start with prompting + evals → add RAG for private/fresh facts → consider fine-tuning ONLY after you have thousands of golden examples to shrink cost/latency or lock in specialized format/style — never as a database replacement!"*

## 3. Production Structured Outputs (Never `JSON.parse()` Blindly!)
LLMs occasionally wrap JSON in markdown fences (`` ```json ``), drop required fields, or invent enum values. Always combine **native Structured Outputs / tool-choice JSON Schema** with runtime **Zod validation**:

```ts
import { z } from 'zod';

const SupportTicketSchema = z.object({
  category: z.enum(['BILLING', 'BUG', 'ACCESS', 'OTHER']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  summary: z.string().min(10).max(240),
  suggestedAction: z.string().min(5),
  confidence: z.number().min(0).max(1),
});

export async function classifyWithRetry(llm, text: string, maxAttempts = 2) {
  let feedback = '';
  for (let i = 1; i <= maxAttempts; i++) {
    const raw = await llm.generateJson({
      schema: SupportTicketSchema,
      prompt: `${text}\n${feedback}`,
      temperature: 0,
    });
    const parsed = SupportTicketSchema.safeParse(raw);
    if (parsed.success) return parsed.data;
    // Feed exact Zod error back once for self-correction
    feedback = `Previous JSON failed validation: ${parsed.error.message}. Return ONLY valid JSON.`;
  }
  throw new Error('LLM failed structured schema validation after retries');
}
```

## 4. Cutting LLM Costs 60–85% & Latency in Half (FinOps!)
1. **Model Tiering / Routing:** Use a cheap fast model (e.g., Haiku / Mini / Flash) for intent routing, summaries, guardrails, and simple Q&A — escalate to a frontier model (Sonnet / Pro) only for hard reasoning or low-confidence answers!
2. **Prompt Caching (Prefix Caching):** Put static system instructions, tool schemas, and shared reference docs at the **exact start** of every prompt (never put `Date.now()` or `userId` before the static block!). Cuts repeated input token cost up to **90%** and lowers TTFT!
3. **Semantic Caching:** Store tenant-scoped normalized prompt embeddings in Redis; on cosine similarity ≥ `0.94`, return the cached grounded answer in ~15ms for **\$0**.
4. **History Compaction:** Don’t re-send 80 raw chat turns on every message — keep the last 6–8 turns + a rolling summary!
5. **Streaming Abort Propagation:** Always wire `req.on('close', () => abortController.abort())` so closed browser tabs stop burning paid output tokens immediately!

## 5. Multi-Provider Resilience & Fallbacks
- Always configure **timeouts** (`AbortSignal.timeout(30_000)`), **exponential backoff + full jitter** on `429` / `500` / `503` / `529`, and honor **`Retry-After`**.
- Circuit-break primary provider/region and fail over cleanly (e.g., AWS Bedrock `ap-south-1` → `us-east-1` or fallback model tier) — never tie checkout/critical app uptime to an LLM API!
- Enforce **per-tenant rate limits & daily token budgets** (`TPM` / `$/day`) in Redis before calling any paid LLM!

<details>
<summary>Q: Why did putting `Current time: ${new Date().toISOString()}` at line 1 of the system prompt triple our LLM bill?</summary>

**Answer:** Prompt caching matches an **exact prefix** from token 0. Changing a timestamp at line 1 invalidates the cached prefix on every single request — turning 90%-discounted cache hits into 100%-priced cold reads! Move dynamic values (date, user ID, retrieved chunks) to the **end** of the prompt.
</details>

<details>
<summary>Q: Why does a 200k-token context window NOT make RAG obsolete?</summary>

**Answer:** Three reasons: (1) **Cost** — sending 150k tokens on every single user query is 20–50× pricier than retrieving 5 relevant chunks (~2k tokens). (2) **Latency** — TTFT grows dramatically with prompt length. (3) **Accuracy ("lost in the middle")** — precision degrades when critical facts hide inside huge noisy contexts, and you still need tenant/ACL filtering!
</details>

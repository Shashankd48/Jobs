[← 09 Cloud & DevOps](09-cloud-devops-and-observability.md) | [🏠 Master README](../README.md) | [Next: 11 Project Defense & Cheat Sheet →](11-project-defense-and-cheat-sheet.md)

# 10 — Testing, AI/LLM Engineering & Team Leadership

> **Day 7 (Morning) • ~2.5 hrs • Priority: HIGH (Closes Senior/Lead & Modern Product Rounds!)**  
> **CV Tie-In:** `Jest`, `Vitest`, `Playwright`, `Anthropic Claude SDK`, `Google Gemini SDK`, `MCP SDK`, `Azure AI Services`, `MCA in AI & ML`, `Team Lead (4–6 Engineers)` — *MockHero, Matchcare, Edviro*

---

## 1. Testing Strategy: The Backend Testing Pyramid

```mermaid
flowchart TB
    E2E["E2E / Critical User Journeys (10%)\nPlaywright, Supertest full stack\nSlow, highest confidence"]
    INT["Integration Tests (30%)\nReal DB/Redis via Docker Compose\nTests SQL queries, migrations, Outbox"]
    UNIT["Unit Tests (60%)\nJest / Vitest — pure domain entities & use-cases\nFastest (milliseconds), mocked repositories"]
    UNIT --> INT --> E2E
```

### Key Testing Practices (`Matchcare`, `Edviro`, `MockHero`)
- **Unit (`Jest` / `Vitest`):** Test pure business logic, edge cases (expired JWT, invalid CASL role, decimal rounding in `Cordly.io`), and DDD use-cases with in-memory repository stubs!
  - *Why Vitest (`Edviro`)?* Native ESM/TypeScript speed (Vite/esbuild transform), watch mode instant HMR, Jest-compatible API (`describe`/`it`/`expect`/`vi.fn()`).
- **Integration (`test:integration` + Docker Compose):** Real MySQL/MSSQL/MongoDB/Redis containers! Always verify real SQL indexes, TypeORM migrations (`up` & `down`), transaction rollback behavior, and **cross-tenant isolation** (e.g., assert Tenant A token CANNOT read Tenant B record!).
- **E2E (`Playwright` / `Supertest`):** Verify top critical paths (login → 2FA → create order/dossier → logout). Run against disposable test DB (`edviro_test` — fail fast if env points to prod!).
- **Mocking vs Stubbing vs Spying:**
  - *Stub:* Returns canned response.
  - *Mock:* Verifies expected interactions (`expect(sqs.send).toHaveBeenCalledTimes(1)`).
  - *Spy:* Wraps real implementation to observe calls without breaking behavior.
- **Anti-Patterns to Avoid:** Testing private methods instead of public behavior, mocking TypeORM QueryBuilder (brittle — use real integration DB instead!), non-deterministic `Date.now()` / `setTimeout` flakiness (use fake timers!).

---

## 2. AI & LLM Engineering for Full-Stack/Backend Engineers (`MockHero` + `MCA AI/ML`)

Even on non-AI backend interviews in 2026, hiring managers love engineers who know how to integrate LLMs **reliably in production** (not just toy ChatGPT demos!):

### Core Concepts You Already Own & Should Articulate Sharply
1. **Structured Outputs (`Zod` + `Claude` / `Gemini` / `OpenAI`):**
   - Never trust raw LLM markdown strings! Pass a strict JSON schema / Zod definition, validate with `schema.safeParse()`, and run bounded retry-with-error-feedback if validation fails.
2. **RAG (Retrieval-Augmented Generation) Pipeline:**

```mermaid
flowchart LR
    PDF["Docs / PDFs"] --> Parse["Extract & Chunk\n(500–800 tokens + overlap)"]
    Parse --> Emb["Generate Embeddings"]
    Emb --> Vec[("PostgreSQL + pgvector\n(tenant_id scoped!)")]
    Q["User Question"] --> QEmb["Embed Query"]
    QEmb --> Sim["Cosine Similarity\nTop-K Search"]
    Vec --> Sim
    Sim --> Prompt["System Rules + Context\n+ Citations"]
    Prompt --> LLM["Claude / Gemini\n(SSE Stream)"]
```

   - **Key Multi-Tenant Rule:** **ALWAYS filter `WHERE tenant_id = $2`** inside vector similarity search so Tenant A never retrieves Tenant B's embedded documents!
3. **Model Context Protocol (`MCP` — `@modelcontextprotocol/sdk` in `MockHero`):**
   - Standardized open protocol connecting LLMs to external **Tools** (actions with JSON schemas), **Resources** (read-only data), and **Prompts**.
   - **Security Golden Rule:** An LLM **never** gets direct DB/shell access — the backend authenticates the user, validates tool arguments strictly with Zod, checks CASL/RBAC permissions, and executes approved allowlisted operations (human-in-the-loop for destructive actions!).
4. **Production LLM Hardening Checklist:**
   - **Streaming:** Stream tokens over **SSE** (low perceived TTFB).
   - **Cost Control:** Track `input_tokens`, `output_tokens`, model tiering (cheap/fast model for routing/classification, frontier model for complex reasoning), prompt caching, and response caching in Redis.
   - **Prompt Injection Defense:** Treat retrieved docs and user text as **untrusted data**; separate system policies from user/doc delimiters; never expose secrets in system prompts.
   - **Hallucination Guardrails:** Instruct model to return *"insufficient context"* when similarity score < threshold; attach source citations.
   - **Resilience:** Timeouts (`AbortController`), exponential backoff on `429` rate limits, provider fallback (e.g., Claude ↔ Gemini ↔ Azure AI Services!).

---

## 3. Team Leadership & Behavioral STAR Stories (4–6 Engineers!)

Use **S-T-A-R** (Situation → Task → **Action [what *YOU* did!]** → Result) — keep every answer **90–120 seconds**.

### Story 1: Technical Task Allocation, Mentoring & Code Review Ownership
- **S/T:** Leading 4–6 engineers at Bytescrum across concurrent SaaS (`Matchcare`), EdTech (`MockHero`/`Edviro`), and fintech (`Cordly.io`) deliveries.
- **A:** Broke epics into bounded tasks matched to developer strengths (assigning complex tenant-isolation/migration pieces to stronger mids while pairing juniors on well-scoped CRUD/tests). Standardized PR review checklists (tenant scoping, N+1 queries, indexes, Zod/DTO validation, error handling, tests) and ran brief architecture reviews *before* coding began so rework stopped before PRs opened.
- **R:** Cleaner PR turnaround, zero cross-tenant regressions shipped, and junior devs leveled up into independently owning full NestJS bounded contexts.

### Story 2: Sprint Planning, Direct Client Communication & Scope Changes
- **S/T:** International/enterprise clients (e.g., Dutch Matchcare stakeholders) requesting urgent mid-sprint features with fixed milestone dates.
- **A:** Owned technical estimation directly on client calls—translated business requests into concrete engineering trade-offs (*"We can deliver X in this sprint by deferring Y, or take 1 extra sprint without skipping security/tests"*), documented acceptance criteria in Jira, and protected developers from constant context-switching.
- **R:** Predictable sprint commitments, strong stakeholder trust, and clean delivery without sacrificing code quality or accumulating silent tech debt.

### Story 3: Architecture Decision & Legacy Modernization (`Edviro` / `Matchcare`)
- **S/T:** Migrating legacy backend trees to modern modular NestJS without halting feature delivery or risking production downtime.
- **A:** Rejected a risky "big-bang rewrite." Introduced **domain-by-domain migration** behind clean DDD bounded contexts, separated background worker execution (`start:worker`), added `/live` & `/ready` probes, and enforced automated lint/typecheck/tests/audit-ci gates in CI pipelines.
- **R:** Gradual, safe modernization while keeping live production releases moving.

### Story 4: Explaining Your Notice Period & Transition Cleanly *(MUST PRACTICE!)*
> **Q: "Why are you leaving Bytescrum after 6 years, and you're serving notice without an offer yet?"**  
> **Crisp, Positive 40-Second Answer:**  
> *"I had a great 6-year journey at Bytescrum—I grew from Node.js Developer to Team Lead mentoring 4–6 engineers and shipping complex platforms like Matchcare, Cordly.io, MockHero, and Edviro. Over the past year I felt ready for the next step: deeper distributed-systems scale in a product-focused engineering team. My notice period ends December 31, and I chose to commit fully to finding the right Senior Backend / Lead role rather than juggling half-hearted interviews—so I'm available to start cleanly from **January 1, 2027**."*  
> *(Never badmouth your previous employer or sound desperate!)*

### Smart Questions to Ask *Them* (Pick 2–3!)
1. *"What is the biggest backend scalability or architecture bottleneck your team expects to solve in the next 6 months?"*
2. *"How are deploys, database migrations, and on-call incident triage handled today?"*
3. *"What would make you look back 90 days from now and say hiring me was a clear win?"*
4. *"How do remote backend engineers collaborate asynchronously across time zones here?"*

---

## 4. Interactive Self-Check Flashcards

<details>
<summary>❓ Q1: How do you test a multi-tenant backend to guarantee zero data leakage?</summary>

**Answer:** Write automated **integration tests** against real DB instances seeding Tenant A (`orgA`) and Tenant B (`orgB`). Issue Tenant A's JWT and explicitly hit every critical endpoint (`GET`, `PATCH`, `DELETE`, list/search, export, file presign, and RAG/AI endpoints) passing Tenant B's resource IDs — asserting strictly `403` or `404` and empty filtered sets!
</details>

<details>
<summary>❓ Q2: Why shouldn't an LLM be allowed to generate raw SQL and execute it directly against PostgreSQL?</summary>

**Answer:** Catastrophic prompt-injection, SQL injection, cross-tenant data leakage, and expensive `Seq Scan` DoS risks! Always expose **typed, allowlisted backend tools** (e.g., via MCP / function calling) validated with Zod, executing parameterized queries scoped strictly by authenticated `tenantId` and CASL permissions.
</details>

<details>
<summary>❓ Q3: How do you answer "Tell me about a time you disagreed with a teammate or manager on architecture"?</summary>

**Answer:** Frame it as **disagree objectively with data, never ego**: describe the technical options (e.g., big-bang rewrite vs gradual NestJS domain migration, or Redis L1/L2 invalidation strategy), run a small PoC/trade-off matrix (latency, risk, delivery time), align on the best path for the business, and once decided, commit fully to executing cleanly.
</details>

<details>
<summary>❓ Q4: What are the top 8 things you check first when reviewing a backend PR?</summary>

**Answer:**
1. Correctness & edge cases (nulls, empty lists, concurrency races)
2. Auth, CASL permissions & **tenant scoping** (no IDOR!)
3. Input validation (Zod/DTO whitelist, mass assignment)
4. DB impact (N+1 queries, missing indexes, safe migrations, transactions/locks)
5. Async/error handling (timeouts, retries, idempotency, no swallowed errors)
6. Security (secrets, raw SQL, command injection, sensitive log fields)
7. Performance / memory (unbounded loops/caches, streaming large payloads)
8. Test coverage & maintainability (clear naming, minimal diff)
</details>

---

## ✅ Day 7 AM Checklist
- [ ] Can draw the Testing Pyramid & explain Unit (`Jest`/`Vitest`) vs Integration vs E2E (`Playwright`)
- [ ] Can explain RAG + `pgvector` tenant filtering, Zod structured outputs, MCP security, & prompt-injection defense
- [ ] Practiced all 4 STAR leadership stories + your crisp Dec 31 transition pitch out loud
- [ ] Picked 3 smart questions to ask CTO / Engineering Manager

[← 09 Cloud & DevOps](09-cloud-devops-and-observability.md) | [Next: 11 Project Defense & Cheat Sheet →](11-project-defense-and-cheat-sheet.md)

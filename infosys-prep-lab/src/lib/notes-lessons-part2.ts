import type { SimpleLesson } from './notes-lessons-part1';

export const LESSONS_PART_2: Record<string, SimpleLesson[]> = {
  '07-security-protocols-and-auth': [
    {
      title: 'Sessions vs JWT + Refresh Rotation',
      question: 'Why use a short Access JWT plus a long Refresh Token?',
      explain:
        'An **Access JWT** (5–15 min) is fast and stateless — APIs verify it with a public key without hitting the DB. A **Refresh Token** (7–30 days) lives hashed in DB/Redis so you can revoke access anytime. Every refresh swaps in a new token; if a stolen old token is reused, revoke the whole `family_id`!',
      exampleLabel: 'Where to Store It',
      example: 'Put tokens in **`HttpOnly; Secure; SameSite=Lax`** cookies so JavaScript XSS attacks can’t read them.',
      remember: 'JWT is **signed, NOT encrypted** — anyone can Base64-decode it, so never put passwords or secrets inside!',
    },
    {
      title: 'OAuth 2.0 + PKCE Simply',
      question: 'What does PKCE protect against in "Sign in with Google"?',
      explain:
        'When Google redirects back with a temporary `code`, a sneaky app/attacker on mobile could intercept that code. With **PKCE**, your app sends a secret hash (`code_challenge`) at login start and must prove the original `code_verifier` to exchange the code — making stolen codes useless!',
      exampleLabel: 'Don’t Forget `state`',
      example: 'Always validate the random `state` param on callback to block CSRF login attacks.',
      remember: 'OIDC = *who you are* (`id_token`); OAuth 2.0 = *what you can access* (`access_token`).',
    },
    {
      title: 'RBAC vs ABAC (CASL)',
      question: 'Why isn’t checking `user.role === "ADMIN"` enough in real apps?',
      explain:
        'Roles answer coarse questions (“are you a doctor?”). Real SaaS rules are conditional (“doctors can edit ONLY patients assigned to their clinic while on shift”). **ABAC / CASL** evaluates `(user, action, resource, conditions)` cleanly in one place — AND you still scope DB queries by `tenant_id`!',
      exampleLabel: 'OWASP API #1 Bug',
      example: 'Changing `/api/orders/101` to `/api/orders/102` and seeing someone else’s order (IDOR/BOLA)!',
      remember: 'UUIDs make guessing harder, but ONLY ownership/tenant checks inside your query stop IDOR.',
    },
    {
      title: 'Top Everyday Attack Defenses',
      question: 'What 4 security checks prevent 90% of backend breaches?',
      explain:
        '1. **SQL/NoSQL injection:** always use parameterized queries (`$1`) + Zod types. 2. **Passwords:** hash with `Argon2id` or `bcrypt` (never SHA-256!). 3. **SSRF:** block `169.254.169.254` / private IPs on user-supplied webhook URLs + enable IMDSv2. 4. **Webhooks:** verify HMAC over raw body `Buffer` using `crypto.timingSafeEqual`.',
      exampleLabel: 'File Uploads',
      example: 'Upload directly via S3 presigned URL, check magic bytes (not `.pdf` name), scan with ClamAV in a worker!',
      remember: 'Always pin JWT `algorithms: ["RS256"]` so attackers can’t trick verification with `alg: "none"`.',
    },
  ],

  '08-linux-networking-and-servers': [
    {
      title: 'First 5 Minutes of Any Linux Outage',
      question: 'CPU is slow or server is down — what do you run first?',
      explain:
        'Don’t guess or reboot! Check 4 things quickly: **Process** (`systemctl status`, `journalctl`), **Resources** (`free -m`, `dmesg` for OOM killer, `uptime`/top), **Disk + Inodes** (`df -h` AND `df -i`), and **Ports** (`ss -tulpn | grep :80|:443`).',
      exampleLabel: 'Sneaky Bug',
      example: '`df -h` says 40% free, yet Nginx says “No space left on device” → check `df -i` (100% tiny files used every inode!).',
      remember: 'Use `truncate -s 0 access.log` instead of `rm` on open logs so space frees immediately!',
    },
    {
      title: 'What Happens When You Open a URL',
      question: 'Explain DNS → TCP → TLS → HTTP in 4 plain steps.',
      explain:
        '1. **DNS** turns `app.com` into an IP address. 2. **TCP 3-way handshake** (`SYN → SYN-ACK → ACK`) opens a reliable pipe. 3. **TLS 1.3** agrees on encryption keys and checks the server certificate. 4. **HTTP request** hits Nginx/ALB, which forwards it to Node.js and streams the response back.',
      exampleLabel: 'Why HTTPS Is Fast Now',
      example: 'TLS 1.3 finishes encryption setup in just **1 round-trip** (down from 2 in TLS 1.2)!',
      remember: 'HTTP/2 fixes head-of-line blocking at HTTP layer via multiplexing; HTTP/3 (QUIC/UDP) fixes it at TCP layer too!',
    },
    {
      title: 'Decode `REFUSED` vs `502` vs `504`',
      question: 'How do you tell immediately whether Nginx or Node.js is broken?',
      explain:
        '**`ERR_CONNECTION_REFUSED`:** Nothing listening on `:80/:443` (Nginx is dead or firewall blocked it). **`502 Bad Gateway`:** Nginx IS alive, but Node crashed, refused, or dropped the socket. **`504 Gateway Timeout`:** Nginx IS alive, and Node accepted the request but hung too long (slow SQL / blocked event loop).',
      exampleLabel: 'Zero-Downtime Fix',
      example: 'Always run `sudo nginx -t && sudo systemctl reload nginx` — `reload` drains active users cleanly; `restart` drops them!',
      remember: 'Never edit `/etc/nginx` blindly without checking `nginx -t` first.',
    },
    {
      title: 'The Famous Node + Nginx `502` Bug',
      question: 'Why do random `502` errors appear even when CPU is only 15%?',
      explain:
        'Node.js closes idle keepalive sockets after **5 seconds** by default, while AWS ALB/Nginx keeps reusing them for **60 seconds**. Right as Node hangs up, Nginx sends a fresh request down that socket → random `502`!',
      exampleLabel: '2-Line Permanent Fix',
      example: 'Set `server.keepAliveTimeout = 65_000;` and `server.headersTimeout = 66_000;` in Node!',
      code: {
        lang: 'javascript',
        snippet: `server.keepAliveTimeout = 65_000;\nserver.headersTimeout = 66_000;`,
      },
      remember: 'And move Nginx off a single EC2 box onto multi-AZ **AWS ALB** so it’s never a single point of failure!',
    },
  ],

  '09-cloud-devops-and-observability': [
    {
      title: 'AWS VPC Network in Plain Words',
      question: 'Where do ALB, ECS/Node, and RDS live inside a VPC?',
      explain:
        'Picture a gated office across 2 buildings (AZ-a & AZ-b). **Public Subnets** = front lobby (ALB + NAT Gateway). **Private App Subnets** = employee floor (ECS Fargate / EKS Node APIs — no public IPs!). **Private Data Subnets** = locked basement vault (RDS Postgres + ElastiCache Redis).',
      exampleLabel: 'Firewall Chaining',
      example: 'Chain Security Groups: `alb_sg → ecs_sg → rds_sg`. Only ECS tasks can talk to port `5432` — never `0.0.0.0/0`!',
      remember: 'Attach a **free S3 Gateway VPC Endpoint** so private servers don’t pay NAT Gateway data transfer fees!',
    },
    {
      title: 'RDS Multi-AZ vs Read Replica',
      question: 'Stop mixing these two up in interviews!',
      explain:
        '**Multi-AZ** is for **staying online** (synchronous backup standby in another AZ; takes over in ~60–120s if primary dies — *cannot serve reads!*). **Read Replica** is for **handling more reads** (asynchronous copy — watch out for slight replication lag right after a write!).',
      exampleLabel: 'Read-Your-Own-Writes Fix',
      example: 'After a user updates their profile, read from Primary for 5–10s (or return the updated row right in the `PUT` response).',
      remember: 'Multi-AZ = High Availability; Read Replica = Read Scaling.',
    },
    {
      title: 'Docker & Kubernetes Essentials',
      question: 'What makes a Node.js container actually production-ready?',
      explain:
        'Use **multi-stage builds** (tiny ~150MB runtime image), run as a **non-root `USER`**, wrap with **`tini`** so `SIGTERM` shuts Node down gracefully, and separate K8s probes: **`liveness`** checks only the Node loop (never Redis/DB!), **`readiness`** checks DB + draining state.',
      exampleLabel: 'Zero-Downtime Deploys',
      example: 'Add `preStop: sleep 10` so ALB/kube-proxy stops routing to a terminating pod *before* Node closes port 3000.',
      remember: 'If Redis blips and `livenessProbe` checks Redis, Kubernetes restarts ALL pods at once!',
    },
    {
      title: 'Observability (The Cockpit)',
      question: 'Logs vs Metrics vs Traces — when do you open each?',
      explain:
        '**Metrics** (Prometheus/CloudWatch) wake you up when gauges turn red (**R**ate, **E**rrors, **D**uration p95/p99). **Traces** (OpenTelemetry) show *which step* was slow across API → Queue → DB → LLM. **Structured JSON Logs** (`pino` with `traceId`) tell you the exact error details for that one request.',
      exampleLabel: 'Never Trust Averages!',
      example: 'An average latency of 120ms can hide 5% of users waiting **8 seconds**. Always track **p95 and p99**!',
      remember: 'Never log passwords, JWTs, API keys, or raw customer PII.',
    },
  ],

  '10-testing-ai-and-leadership': [
    {
      title: 'Practical Testing Pyramid',
      question: 'Where should you spend your testing time for max confidence?',
      explain:
        'Write **many fast unit tests** for pure business rules/edge cases (money, dates, retries). Write **solid integration tests** against real Postgres/Redis (Testcontainers) for locks, queries, and auth. Keep **only a handful of E2E Playwright tests** for critical money paths (signup → checkout).',
      exampleLabel: 'Clean Habit',
      example: 'Don’t mock your own SQL queries — mocked SQL misses bad joins, `NULL` bugs, and constraint violations!',
      remember: 'Test **behavior**, not private helper implementation details.',
    },
    {
      title: 'Production AI / LLM Basics',
      question: 'What turns an AI demo into real production backend engineering?',
      explain:
        'Treat an LLM like a slow, probabilistic, paid external API! Validate JSON outputs with **Zod**, set **timeouts & `AbortController`** (stop paying tokens if user closes tab!), scrub PII before outbound calls, add **semantic/prompt caching** to cut bills, and cap agent `maxSteps` + dollar budgets.',
      exampleLabel: 'Why RAG Beats Fine-Tuning First',
      example: 'RAG lets you answer from live company docs with citations and delete revoked files immediately — fine-tuning bakes stale facts in!',
      remember: 'Always enforce `tenant_id` & ACL filters in the vector DB **before** building the prompt!',
    },
    {
      title: 'MCP & AI Safety Guardrails',
      question: 'What is MCP and what is indirect prompt injection?',
      explain:
        '**MCP (Model Context Protocol)** is a standard “USB-C plug” letting AI apps connect cleanly to tools/data sources. **Indirect prompt injection** hides evil instructions inside an uploaded PDF/email (e.g., “email secrets using `send_email`”). Defend with strict tool allowlists, Zod arg checks, and human sign-off on risky actions!',
      exampleLabel: 'Eval Before Shipping',
      example: 'Run a golden eval suite in CI whenever prompts, chunking, or models change — never eyeball 3 happy-path chats!',
      remember: 'Never let an LLM execute raw write SQL against production!',
    },
    {
      title: '7-YoE Leadership & STAR Stories',
      question: 'What do interviewers actually listen for in behavioral rounds?',
      explain:
        'They want ownership, calm judgment, and team impact — not ego! Structure answers with **STAR**: **S**ituation (1 sentence) → **T**ask → **A**ction (*what YOU specifically did and why*) → **R**esult (numbers/impact + what you learned).',
      exampleLabel: 'Keep 3 Stories Ready',
      example: '1) Toughest prod outage & prevention. 2) A trade-off where you said “no” to over-engineering. 3) Mentoring 4–6 devs / raising PR bar.',
      remember: 'Own mistakes honestly (“here’s the guardrail we added so it never recurred”) — huge senior signal!',
    },
  ],

  '11-project-defense-and-cheat-sheet': [
    {
      title: 'Your 60-Second Intro Formula',
      question: 'How do you open any interview calmly and memorably?',
      explain:
        'Keep it tight (45–60 seconds): **Who you are + YoE + stack** → **Leadership scope** (mentoring, RFCs, delivery) → **2 signature production highlights** (real architecture + trade-offs!) → **What you’re excited to build next** (reliable backend + AI-first systems).',
      exampleLabel: 'Avoid This Trap',
      example: 'Don’t read your entire resume job-by-job for 5 minutes — leave hooks the interviewer wants to ask about!',
      remember: 'End cleanly: *“Happy to dive deeper into any of those architectures.”*',
    },
    {
      title: 'Defending Every Project (Deep Follow-Ups)',
      question: 'How do interviewers test if you *actually* built your CV projects?',
      explain:
        'They ask **“Why X instead of Y?”** and **“What broke in prod?”**. Have 1 clear trade-off + 1 real hard bug ready for each project: **Matchcare** (DB-per-tenant pools + Outbox + L1/L2 invalidation), **Cordly.io** (PG + Mongo split + deterministic `clientOrderId` + rate limits), **MockHero** (DDD + S3 presigned + AI/MCP), **Edviro** (strangler migration + worker isolation + HMAC webhooks).',
      exampleLabel: 'Power Phrase',
      example: '*“We considered X, chose Y because of [constraint], and the trade-off we accepted was Z — mitigated by...”*',
      remember: 'Honest trade-offs prove real ownership way more than claiming everything was flawless.',
    },
    {
      title: 'Top 4 Live-Coding Drills',
      question: 'Which 4 Node/TS snippets show up again and again in interviews?',
      explain:
        'Practice typing these cold without peeking: **1. `runWithConcurrency(tasks, limit)`** (bounded async worker pool), **2. `LRUCache` with TTL** (JS `Map` preserves insertion order — O(1) get/set!), **3. `withRetry`** (exponential backoff + full jitter), and **4. Debounce / Throttle**.',
      exampleLabel: 'Why JS `Map` Makes LRU Easy',
      example: 'On `get(k)`: `map.delete(k); map.set(k, val)` moves `k` to newest! To evict oldest: `map.keys().next().value`.',
      remember: 'Always narrate edge cases (`limit <= 0`, empty array, TTL expiry, non-retryable 400 errors)!',
    },
    {
      title: 'Pre-Interview 5-Minute Checklist',
      question: 'How do you maximize calm clarity right before joining the call?',
      explain:
        'Scan only your **weakest flashcards**, remember **C-A-E-O** (Classify → Fix → Edge Cases → Observability), keep pen & paper beside you for quick diagrams, and prepare **2 sharp questions** for the interviewer about upcoming scaling bottlenecks and AI-first priorities.',
      exampleLabel: 'Mindset Reset',
      example: 'Treat the interview like a **peer design review with a teammate**, not an exam — clarify assumptions before solving!',
      remember: 'Clear, structured thinking + honest trade-offs win senior offers every single time.',
    },
  ],
};

export interface SimpleGuide {
  title: string;
  layer: 'Foundations' | 'Backend Core' | 'Distributed & System Design' | 'Cloud & Ops' | 'Quality, AI & Defense';
  plainEnglish: string;
  analogyTitle: string;
  analogy: string;
  takeaways: string[];
  oneLiner: string;
}

export const SIMPLE_GUIDES: Record<string, SimpleGuide> = {
  '01-frontend-basics': {
    title: 'Frontend Basics (HTML, CSS, JS, React 19, Next.js 16)',
    layer: 'Foundations',
    plainEnglish:
      'Think of the browser as a smart painter: HTML builds the skeleton, CSS paints & arranges boxes, JavaScript adds brains & reactions, React updates only the changed parts on screen, and Next.js decides what work happens on the server vs in the browser.',
    analogyTitle: 'Restaurant Menu & Waiter',
    analogy:
      'SSR is a chef cooking each meal fresh per order; SSG is pre-packed lunch boxes ready instantly; CSR is handing the guest raw ingredients and a recipe card to cook at the table; RSC lets heavy recipe logic stay in the kitchen so the guest receives only the finished dish!',
    takeaways: [
      'Use `const` by default; `const` stops reassigning the variable, NOT mutating inside an object.',
      'React re-renders when state/props change — `useMemo` & `useCallback` only help when skipping genuinely expensive work or keeping memoized child props stable.',
      'Prefer Server Components in Next.js for DB fetches & secrets; add `"use client"` only for hooks/clicks.',
      'Always understand CORS, HttpOnly cookies, HTTP caching (`ETag`, `Cache-Control`), and Core Web Vitals (LCP, INP, CLS).',
    ],
    oneLiner:
      'I pick SSR/RSC for SEO and fresh server-side data, SSG/ISR for fast static pages, and keep client JavaScript bundles small by pushing state and interactivity down to leaf components.',
  },
  '02-typescript-and-nodejs': {
    title: 'TypeScript Mastery & Node.js Internals',
    layer: 'Foundations',
    plainEnglish:
      'TypeScript catches shape mistakes *before* your code ever runs (then vanishes into plain JS). Node.js runs your JS on one super-fast chef (event loop) who hands slow I/O errands (DB, network, disk) to assistants and moves on immediately without waiting.',
    analogyTitle: 'One Fast Waiter Taking 1,000 Orders',
    analogy:
      'A single waiter doesn’t stand staring at the oven while pizza bakes! They drop the ticket with the kitchen (`libuv`/OS), take 20 more tables’ orders, and deliver pizzas as soon as the bell rings (`Poll`/`Timers` callbacks). If a guest asks the waiter to solve a 10-minute math problem right there (sync CPU block), EVERY table waits!',
    takeaways: [
      'Order: Sync code → `process.nextTick` → `Promise.then` → `Timers` → `Poll` → `Check (setImmediate)`.',
      'Network I/O uses OS async (`epoll`/`kqueue`); `fs`, `dns.lookup`, `zlib`, `crypto.pbkdf2` share the 4-thread `libuv` pool.',
      'Always use `stream.pipeline()` for large files so backpressure prevents RAM spikes and `.pipe()` leaks.',
      'Cap container Node memory with `--max-old-space-size` (~75% of RAM limit) and move heavy CPU work to Worker Threads or queues.',
    ],
    oneLiner:
      'Node excels at high-concurrency I/O on one event-loop thread, so my job is keeping handlers non-blocking, streaming large payloads with backpressure, and offloading CPU work cleanly.',
  },
  '03-nestjs-and-backend-apis': {
    title: 'NestJS, Express & Backend API Engineering',
    layer: 'Backend Core',
    plainEnglish:
      'Express is a tiny toolbox where you wire middleware manually; NestJS puts guardrails and structure on top using Modules, Controllers, Services, and Dependency Injection — making big teams stay organized like clean rooms in an office building.',
    analogyTitle: 'Airport Security Checkpoint',
    analogy:
      'Every incoming HTTP request walks the same airport path: Middleware (building entrance) → Guards (passport & boarding pass check) → Interceptors (timer/camera before & after) → Pipes (baggage X-ray / Zod validation) → Controller/Service (your flight gate) → Exception Filter (customer-service desk if anything goes wrong).',
    takeaways: [
      'Never mark one provider `Scope.REQUEST` unless necessary — it bubbles up and recreates the entire controller chain per request! Use `nestjs-cls` (`AsyncLocalStorage`) instead.',
      'Validate ALL external inputs at the boundary using Zod or `class-validator` with `whitelist: true`.',
      'In Express 4, wrap `async` handlers so thrown errors reach your 4-arg error middleware (Express 5 handles this automatically).',
      'Separate business domain rules from Mongoose/TypeORM schemas (clean architecture / DDD) so rules stay easy to test.',
    ],
    oneLiner:
      'I keep NestJS providers singleton for low GC overhead, pass tenant context through `AsyncLocalStorage`, validate strictly at boundaries, and isolate domain logic from ORM schemas.',
  },
  '04-databases-and-caching': {
    title: 'Databases (SQL & MongoDB) & Hybrid Caching',
    layer: 'Backend Core',
    plainEnglish:
      'Databases are your permanent vault (must never lose or corrupt data). Caching (Redis + in-memory L1) is your super-fast desk notepad holding hot answers so you don’t walk to the vault on every single question.',
    analogyTitle: 'Library Desk, Book Cart & Basement Archive',
    analogy:
      'An index is the library card catalog (jump straight to page 412 instead of reading all 10,000 books!). L1 cache is the sticky note on your desk, Redis L2 is the quick cart next to you, and PostgreSQL is the basement vault. When Redis is full, a good library evicts old notes safely without locking the front door!',
    takeaways: [
      'Follow **ESR** (Equality → Sort → Range) for composite indexes in both SQL and MongoDB.',
      'PostgreSQL MVCC never overwrites rows in place — dead tuples need `VACUUM`, and long open transactions freeze cleanup.',
      'Always check `EXPLAIN (ANALYZE, BUFFERS)` for `Seq Scan`, huge `Rows Removed by Filter`, or disk sorts.',
      'Pair L1 in-memory LRU (short TTL + Pub/Sub invalidation) with L2 Redis (`allkeys-lfu` for pure caches, `noeviction` for queues/locks).',
    ],
    oneLiner:
      'I pick SQL for transactional correctness and joins, MongoDB for flexible polymorphic documents, always verify query plans with `EXPLAIN ANALYZE`, and shield databases with resilient L1/L2 caching.',
  },
  '05-realtime-async-and-integrations': {
    title: 'Real-Time (Socket.IO), Queues & Third-Party APIs',
    layer: 'Distributed & System Design',
    plainEnglish:
      'HTTP is walkie-talkie style (ask → wait → answer). SSE is a live radio broadcast (server pushes updates one way). WebSockets are a phone call (both sides talk anytime). Queues (SQS/Kafka) are a ticket rail so slow work finishes safely in the background without making the user stare at a spinner.',
    analogyTitle: 'Busy Kitchen Ticket Rail',
    analogy:
      'Instead of cooking a 5-minute biryani while the customer stands blocking the register, the cashier prints an order ticket onto the SQS rail and says “Got it — 200 OK!”. Cooks grab tickets at their own pace. If one ticket is unreadable (poison pill), it goes to the manager’s Dead Letter Queue box after 3–5 tries.',
    takeaways: [
      'To scale Socket.IO across multiple pods: enable **ALB sticky sessions** (for polling handshake) + **`@socket.io/redis-adapter`** (for cross-pod broadcasts).',
      'SQS = pull queue (decouple jobs); SNS = fan-out pub/sub; Kafka = replayable event log ordered per partition.',
      'Set SQS `VisibilityTimeout >= 6× p99 job time`, attach a DLQ, and make EVERY consumer **idempotent**.',
      'Never blindly retry timed-out payment/trade `POST`s — pass deterministic `Idempotency-Key` / `clientOrderId` and reconcile via `GET`.',
    ],
    oneLiner:
      'I keep HTTP requests fast by pushing slow or retryable work onto SQS/Kafka with DLQs, scaling WebSockets via Redis Adapter, and making every webhook and consumer idempotent.',
  },
  '06-system-design-and-architecture': {
    title: 'System Design, Multi-Tenancy & Enterprise Architecture',
    layer: 'Distributed & System Design',
    plainEnglish:
      'System design isn’t memorizing fancy box diagrams — it’s picking the simplest reliable structure for your traffic, data isolation, failure budget, and team size, and explaining *why* you chose each trade-off.',
    analogyTitle: 'Apartment Building vs Separate Houses',
    analogy:
      'Shared DB with `tenant_id` is apartments in one building (cheap, careful locks on every door!). Schema-per-tenant is townhouses sharing a street. DB-per-tenant (like GDPR healthcare SaaS) is separate detached houses — highest privacy and per-house backup, just more plumbing to manage (`DataSource` pools!).',
    takeaways: [
      'Always follow the 5-step flow: Clarify Scale → API/Data Model → High-Level Boxes → Deep-Dive Bottlenecks → Failure Modes & Monitoring.',
      'Use **Transactional Outbox** (`order` + `outbox_events` in 1 DB tx) to kill the dual-write bug forever.',
      'Start with a **Modular Monolith** + separate async workers unless team size or scaling profiles truly force microservices.',
      'Always explain trade-offs explicitly (CAP/PACELC, latency vs consistency, cost vs HA).',
    ],
    oneLiner:
      'I design for clear failure isolation and simple operations first — combining DB-level invariants, Outbox reliability, async queues, and horizontal scaling only where bottlenecks demand it.',
  },
  '07-security-protocols-and-auth': {
    title: 'Security, Auth (JWT, OAuth2, 2FA) & Authorization (CASL)',
    layer: 'Distributed & System Design',
    plainEnglish:
      'Authentication proves **who you are** (showing your passport). Authorization decides **what you can touch** (your keycard opening only your hotel room). Everything in security follows two rules: never trust client input, and limit the blast radius if something leaks.',
    analogyTitle: 'Hotel Keycard vs Master Passport',
    analogy:
      'Access JWT is a temporary hotel keycard that expires in 10 minutes (fast, no need to call front desk). Refresh token is your stored reservation at the desk: when swapped for a new card, the old card dies immediately — if a thief tries to reuse an old card, the desk cancels ALL cards for that room (`family_id` revocation)!',
    takeaways: [
      'Pin JWT algorithm (`algorithms: ["RS256"]`), store tokens in `HttpOnly; Secure; SameSite=Lax` cookies, and rotate refresh tokens with reuse detection.',
      'OAuth 2.0 on SPAs/mobile MUST use Authorization Code + **PKCE** + `state` check.',
      'RBAC checks role (`ADMIN`); ABAC/CASL checks *rules + context* (`can update Invoice if tenantId matches & status === DRAFT`). Always scope DB queries too!',
      'Verify webhooks over the **raw body Buffer** using `crypto.timingSafeEqual`, hash passwords with `Argon2id`/`bcrypt`, and block SSRF private IP ranges.',
    ],
    oneLiner:
      'I treat auth as defense-in-depth: short-lived RS256 JWTs with refresh rotation, policy-based CASL checks enforced at the query layer, timing-safe webhook HMACs, and least-privilege IAM.',
  },
  '08-linux-networking-and-servers': {
    title: 'Linux, Networking, HTTP/TLS & Nginx',
    layer: 'Cloud & Ops',
    plainEnglish:
      'Your Node.js app doesn’t float in thin air — it lives on Linux talking TCP/TLS through Nginx and DNS. When production slows down or goes dark, knowing the exact 5 Linux commands turns panic into a calm 3-minute fix.',
    analogyTitle: 'Apartment Reception Desk (Nginx)',
    analogy:
      'Nginx is the front-desk receptionist standing outside your apartment block: handles ID badges (TLS/HTTPS), stops spammers (`limit_req`), hands out cached flyers, and walks legitimate guests to whichever back-office desk (Node pod) is free. If the front desk falls asleep, nobody gets in even when the offices are totally fine!',
    takeaways: [
      'Always diagnose layer-by-layer: `ERR_CONNECTION_REFUSED` (dead/blocked) vs `502` (upstream refused/keepalive race) vs `504` (upstream hung/slow).',
      'Check silent OS killers every outage: `df -h` AND `df -i` (inodes!), `free -m`, `dmesg` (OOM killer), `ss -tulpn`, `nginx -t`.',
      'Use `systemctl reload nginx` (zero downtime) instead of `restart`, and `truncate -s 0` instead of `rm` on open log files!',
      'Set Node `keepAliveTimeout = 65_000` and `headersTimeout = 66_000` so Node never closes idle sockets before ALB/Nginx (60s).',
    ],
    oneLiner:
      'I start outages by classifying exact HTTP/TCP symptoms, checking processes/logs/inodes/OOM, restoring safely with zero-downtime reload, and eliminating single-host reverse-proxy SPOFs.',
  },
  '09-cloud-devops-and-observability': {
    title: 'Cloud (AWS & Azure), Docker, CI/CD & Observability',
    layer: 'Cloud & Ops',
    plainEnglish:
      'Cloud gives you safe, automated building blocks (private networks, auto-healing servers, managed DBs). Docker packs your app identically for laptop & prod. Observability (logs, metrics, traces) turns “I think it’s slow” into “this exact SQL query took 4.2s on pod 3.”',
    analogyTitle: 'Shipping Container & Airplane Black Box',
    analogy:
      'Docker is a standardized shipping container — your app runs the exact same way on any crane (laptop, AWS, Azure). Observability is the airplane cockpit: Logs are the radio transcript, Metrics are the speed/fuel gauges, and Traces follow one single passenger’s entire trip across every airport gate!',
    takeaways: [
      'Always place ECS/EKS & RDS in **private subnets**; chain Security Groups (`alb_sg → ecs_sg → rds_sg`); add a free **S3 Gateway VPC Endpoint** to slash NAT bills!',
      'RDS **Multi-AZ** = HA failover (standby can’t serve reads); **Read Replica** = async read scaling (watch lag!).',
      'Docker: multi-stage builds, non-root `USER`, `tini` PID 1 for clean `SIGTERM`, no `:latest` tags in prod.',
      'Track **RED** (Rate, Errors, Duration p95/p99), event loop lag, and distribute OTel `traceId` across API → Queue → Worker → DB.',
    ],
    oneLiner:
      'I run minimal non-root containers inside private multi-AZ VPC subnets with least-privilege IAM, automated CI/CD gates, zero-downtime rollouts, and OpenTelemetry RED metrics.',
  },
  '10-testing-ai-and-leadership': {
    title: 'Testing, AI/LLM Engineering & Team Leadership',
    layer: 'Quality, AI & Defense',
    plainEnglish:
      'Good tests let you deploy on Friday without sweating. Good AI engineering treats LLMs like smart-but-unpredictable interns (check their work, restrict their keys, measure accuracy!). Good leadership means multiplying your whole team, not being the lone hero.',
    analogyTitle: 'Smart Intern With Strict Guardrails',
    analogy:
      'Would you hand a brand-new intern the company credit card and live DELETE access to the customer database? No! You give them the right reference binder (RAG with ACL filter), a checklist template (Zod JSON schema), a budget limit, and human sign-off before sending anything risky!',
    takeaways: [
      'Testing pyramid: lots of fast unit tests, targeted DB/Redis integration tests, tiny set of critical E2E Playwright flows.',
      'Wrap every LLM call with structured output validation (Zod), timeouts, abort signals, PII redaction, token caps, and eval suites.',
      'Use **MCP** as a standardized tool connector with strict least-privilege allowlists and audit logs.',
      'Have 3 crisp STAR stories ready: hardest outage, technical trade-off/pushback, and mentoring 4–6 devs / raising engineering bar.',
    ],
    oneLiner:
      'I ship safely using pragmatic testing pyramids, wrap AI features in deterministic backend guardrails and evals, and lead teams through clear RFCs, PR standards, and calm incident ownership.',
  },
  '11-project-defense-and-cheat-sheet': {
    title: 'Project Defense Scripts, Live Coding & Final Cheat Sheet',
    layer: 'Quality, AI & Defense',
    plainEnglish:
      'This is your “30 minutes before any interview” confidence deck: crisp 60-second pitch, deep defense answers for your signature projects, 4 must-code TypeScript drills from memory, and last-minute traps interviewers love.',
    analogyTitle: 'Pre-Flight Pilot Checklist',
    analogy:
      'Even airline captains with 15,000 flight hours read the laminated checklist before every takeoff. You already know the engineering — scanning these scripts aligns your storytelling so answers stay crisp, calm, and senior-level under pressure!',
    takeaways: [
      'Lead every project pitch with **Problem → Architecture Choice → Hardest Trade-Off → Measurable Result**.',
      'Practice coding 4 drills cold: `runWithConcurrency`, `O(1) LRU Cache with TTL`, `withRetry (Exponential Backoff + Full Jitter)`, and Debounce/Throttle.',
      'When stuck on a question, think out loud in layers: clarify → simplest safe fix → 2 edge cases → metric/alert.',
      'Prepare 2 sharp questions to ask the interviewer about reliability bottlenecks and AI-first roadmap.',
    ],
    oneLiner:
      'Calm clarity beats rushing — state the trade-off, show you think in failure modes, and tie concepts back to systems you actually built and operated.',
  },
};

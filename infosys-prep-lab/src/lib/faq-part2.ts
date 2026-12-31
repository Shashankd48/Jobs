import { DIAGRAMS } from './diagrams';
import type { FaqItem } from './faq-part1';

export const FAQ_PART_2: FaqItem[] = [
  {
    num: 16,
    id: 'q16-nginx-down',
    topic: 'Nginx & Networking',
    question: 'Nginx is down and users cannot access their dashboard. Walk through your exact troubleshooting and permanent fix.',
    shortAnswer:
      'Classify the exact error first (`CONN REFUSED` vs `502` vs `504` vs `503`), inspect `systemctl status`, `nginx -t`, `error.log`, `df -h` + `df -i`, and `dmesg` OOM logs, test the upstream directly, restore via safe `start`/`reload`, and eliminate the single-host SPOF with Multi-AZ ALB.',
    explanation:
      'Never blindly run `systemctl restart nginx` first — if the config or TLS cert is broken it fails again and hides clues. Test syntax (`nginx -t`), check silent killers (100% disk OR 100% inodes, file descriptor limits, Linux OOM killer), restore last-known-good config, verify end-to-end with `curl --resolve`, and ship postmortem improvements (GitOps `nginx -t` CI gate + Multi-AZ AWS ALB).',
    diagram: DIAGRAMS.nginx,
    code: {
      filename: 'nginx-triage.sh',
      lang: 'bash',
      snippet: `systemctl status nginx --no-pager -l
ss -tulpn | grep -E ':80|:443'
nginx -t                                  # Always validate BEFORE restarting!
tail -n 100 /var/log/nginx/error.log
df -h && df -i && free -m                 # Check disk AND inode exhaustion!
dmesg -T | grep -iE 'oom|killed' | tail
curl -i --max-time 3 http://127.0.0.1:3000/health/ready
sudo nginx -t && sudo systemctl reload nginx`,
    },
    edgeCases: [
      '`df -h` shows 40% free yet ENOSPC? Check `df -i` (100% inodes) or deleted-but-open log files (`lsof +L1`)!',
      'Use `truncate -s 0 access.log` (NOT `rm`), or Nginx keeps holding the deleted file descriptor!',
      'Always prefer `reload` (SIGHUP graceful drain — zero dropped connections) over `restart`.',
    ],
    guideHref: '/docs/03-nginx-outage-and-networking',
  },
  {
    num: 17,
    id: 'q17-url-to-response',
    topic: 'Nginx & Networking',
    question: 'What happens step-by-step when you type `https://api.example.com` into a browser?',
    shortAnswer:
      'DNS lookup → TCP 3-way handshake → TLS 1.3 handshake (1 RTT) → HTTP request hits CDN/ALB/Nginx → forwarded to Node.js → DB/Redis lookup → streamed back to browser.',
    explanation:
      'Each hop can fail differently: DNS returns `NXDOMAIN`; firewall/SG causes TCP timeout; expired certs cause TLS errors; Nginx/ALB returns `502` or `504` depending on whether Node refused or hung. Knowing this full pipeline is the single fastest superpower for debugging production latency and outages.',
    mermaid: `sequenceDiagram
    participant B as Browser
    participant D as DNS (Route 53)
    participant N as ALB / Nginx
    participant A as Node.js API
    B->>D: 1. Resolve api.example.com -> IP
    B->>N: 2. TCP 3-way (SYN, SYN-ACK, ACK)
    B->>N: 3. TLS 1.3 Handshake (1 RTT)
    B->>N: 4. GET /api/dashboard
    N->>A: 5. Proxy over keepalive HTTP/1.1
    A-->>N: 6. 200 OK JSON
    N-->>B: 7. Encrypted response`,
    mermaidCaption: 'Every step adds latency and maps to a distinct production error class.',
    edgeCases: [
      'HTTP/2 multiplexes requests over 1 TCP connection; HTTP/3 (QUIC/UDP) removes TCP head-of-line blocking on flaky mobile networks.',
      'Open-source Nginx resolves upstream DNS once at startup — dynamic ECS/K8s IPs go stale unless using `resolver` + variable or ALB!',
    ],
    guideHref: '/notes/08-linux-networking-and-servers',
  },
  {
    num: 18,
    id: 'q18-keepalive-502',
    topic: 'Nginx & Networking',
    question: 'Why do sporadic `502 Bad Gateway` errors happen behind AWS ALB or Nginx even when Node.js CPU is only 15%?',
    shortAnswer:
      'Classic `keepAliveTimeout` mismatch! Node.js defaults to closing idle sockets at **5 seconds**, while ALB/Nginx reuses idle pooled connections for **60 seconds**. Set `server.keepAliveTimeout = 65_000` and `server.headersTimeout = 66_000`.',
    explanation:
      'At second 5.0, Node sends a TCP `FIN` to close an idle connection. At the exact same millisecond, ALB sends a new user request down that same connection — boom, instant `502 Bad Gateway`! Bumping Node’s idle timeout strictly above ALB’s 60s guarantees ALB always closes the socket cleanly first.',
    mermaid: `sequenceDiagram
    participant ALB as ALB / Nginx (idle=60s)
    participant N as Node.js (default=5s!)
    Note over ALB,N: Socket sits idle for 5.0s...
    N->>ALB: FIN (closing idle socket)
    ALB->>N: New GET /dashboard (race!)
    N-->>ALB: RST -> Instant 502 Bad Gateway!`,
    mermaidCaption: 'The 5s vs 60s race disappears immediately once Node keeps connections open 65s.',
    code: {
      filename: 'server-timeouts.mjs',
      lang: 'javascript',
      snippet: `const server = app.listen(3000);
server.keepAliveTimeout = 65_000; // > ALB/Nginx 60s idle timeout!
server.headersTimeout = 66_000;   // Must ALWAYS be > keepAliveTimeout!
server.requestTimeout = 30_000;`,
    },
    edgeCases: [
      'Always keep `headersTimeout` strictly greater than `keepAliveTimeout` or Node may reset valid connections.',
      'Also watch Kubernetes rolling deploy shutdown races — add `preStop: sleep 10` so ALB stops routing before `server.close()`.',
    ],
    guideHref: '/docs/03-nginx-outage-and-networking',
  },
  {
    num: 19,
    id: 'q19-transactional-outbox',
    topic: 'Distributed Systems',
    question: 'You save an order in PostgreSQL and publish `OrderCreated` to SQS/Kafka — pod crashes in between! How does the Transactional Outbox solve this?',
    shortAnswer:
      'Write the order AND an `outbox_events` row inside the **same local DB transaction**. A background relay polls pending rows with `FOR UPDATE SKIP LOCKED` (or Debezium CDC) and publishes to SQS/Kafka.',
    explanation:
      'Writing to two separate systems (Postgres + Kafka) without a coordinator is the **Dual-Write Bug**: crash after DB commit = event lost forever; publish before commit then rollback = ghost event! Outbox turns both writes into one atomic Postgres commit. Because delivery becomes *at-least-once*, consumers must safely ignore duplicate `event_id`s.',
    mermaid: `flowchart LR
    API["Express API"] -->|"1 Single DB Tx"| TX["orders + outbox_events\n(PENDING)"]
    TX -->|"FOR UPDATE\nSKIP LOCKED"| RELAY["Outbox Relay\nWorker"]
    RELAY --> Q["SQS / Kafka"]
    Q --> CONS["Idempotent Consumer\nUNIQUE(event_id)"]`,
    mermaidCaption: 'One atomic local transaction eliminates lost and ghost events completely.',
    edgeCases: [
      'Use `FOR UPDATE SKIP LOCKED` so 10 horizontal relay pods claim disjoint rows without blocking one another.',
      'Partition/archive `PUBLISHED` outbox rows regularly so the table doesn’t bloat forever.',
    ],
    guideHref: '/docs/06-distributed-systems-and-reliability',
  },
  {
    num: 20,
    id: 'q20-saga-pattern',
    topic: 'Distributed Systems',
    question: 'How do you handle a failed multi-service transaction (e.g. card charged, then inventory fails) without 2PC?',
    shortAnswer:
      'Use the **Saga pattern**: break the workflow into local transactions with explicit **compensating actions** (e.g., `RefundPayment`, `CancelOrder`). Prefer Orchestration (Step Functions / Temporal) over Choreography once flows exceed 3–4 steps.',
    explanation:
      'Two-Phase Commit (2PC) holds distributed locks across services and collapses on any slow network hop. Sagas commit each step locally and run semantic undo steps on failure — e.g., a refund creates a new ledger credit row (never `DELETE` the original payment!).',
    mermaid: `flowchart LR
    O["1. Create Order"] --> P["2. Charge Card"]
    P --> I["3. Reserve Stock"]
    I -->|Failed!| R["Compensate:\nRefund Card"]
    R --> C["Compensate:\nCancel Order"]`,
    mermaidCaption: 'Every forward step needs an idempotent compensating undo step.',
    edgeCases: [
      'Compensating actions can fail too — retry indefinitely with backoff, alert humans, and route to DLQ.',
      'In Choreography (pure events), 8+ services quickly turn into hard-to-debug event spaghetti.',
    ],
    guideHref: '/docs/06-distributed-systems-and-reliability',
  },
  {
    num: 21,
    id: 'q21-sqs-sns-kafka',
    topic: 'Distributed Systems',
    question: 'AWS SQS vs SNS vs Kafka — how do you choose between them?',
    shortAnswer:
      'SQS = pull work queue (1 job → 1 worker). SNS = push fan-out megaphone (1 event → many queues/subscribers). Kafka = durable replayable log ordered per partition for streaming & multi-team analytics.',
    explanation:
      'Most Node.js microservices start cleanly with **`SNS → SQS` fan-out**: zero broker ops, automatic scaling, independent DLQs per consumer. Reach for **Kafka** when you need high-throughput event streams, strict partition ordering, or consumers replaying 7–30 days of historical events.',
    mermaid: `flowchart LR
    PUB["Order Service"] --> SNS["SNS Topic\n(Fan-Out)"]
    SNS --> Q1["Email SQS\n(+ DLQ)"]
    SNS --> Q2["Invoice PDF SQS\n(+ DLQ)"]
    SNS --> Q3["Analytics SQS\n(+ DLQ)"]`,
    mermaidCaption: 'The SNS → SQS fan-out pattern isolates slow/failing consumers from one another.',
    edgeCases: [
      'SQS `VisibilityTimeout` MUST be ≥ 6× consumer p99 processing time — otherwise slow messages get processed twice!',
      'SQS Standard is *at-least-once* & best-effort order; use FIFO if strict order per `MessageGroupId` is mandatory.',
      'Always enable long polling (`WaitTimeSeconds=20`) and alarm on DLQ depth > 0.',
    ],
    guideHref: '/docs/06-distributed-systems-and-reliability',
  },
  {
    num: 22,
    id: 'q22-rate-limiting',
    topic: 'Distributed Systems',
    question: 'Compare Fixed Window, Sliding Window Log, and Token Bucket rate limiting algorithms.',
    shortAnswer:
      'Fixed Window is simplest but lets attackers burst **2×** across window edges. Sliding Window Log (Redis `ZSET`) is exact with higher RAM. Token Bucket (AWS/Stripe favorite) allows controlled bursts while enforcing smooth sustained throughput.',
    explanation:
      'Say your limit is `5 req/s`. A user sends 5 requests at `t=990ms` (bucket 0) and 5 more at `t=1010ms` (bucket 1). Fixed Window allows **10 requests in 20ms**! Sliding Window tracks exact trailing timestamps; Token Bucket refills tokens continuously at a steady rate up to bucket capacity.',
    mermaid: `flowchart LR
    FW["Fixed Window\n(0–1s | 1–2s)\n❌ 2x edge burst!"]
    SW["Sliding Window Log\nRedis ZSET Lua\n✅ Exact (more RAM)"]
    TB["Token Bucket\ncap=5, refill=5/s\n🏆 Smooth + controlled burst"]`,
    mermaidCaption: 'Run the Rate Limiter Lab at /labs/distributed to watch the 2× boundary burst happen.',
    edgeCases: [
      'Rate-limit writes & auth by BOTH `userId` (post-auth) and `ip` (pre-auth) — offices share 1 corporate NAT IP!',
      'On Redis outage: fail **open** on general read APIs (stay online), fail **closed** on login/OTP/expensive AI endpoints!',
    ],
    guideHref: '/labs/distributed',
  },
  {
    num: 23,
    id: 'q23-resilience-patterns',
    topic: 'Distributed Systems',
    question: 'Explain Circuit Breaker, Retries with Exponential Backoff + Jitter, and Bulkheads.',
    shortAnswer:
      'Timeouts stop hung sockets. Backoff + jitter stops synchronized retry storms. Circuit Breakers fail fast when a dependency is down so it can recover. Bulkheads isolate pools so one noisy feature never sinks checkout.',
    explanation:
      'Without random jitter, 1,000 clients retry a recovering database in identical synchronized waves (at 1s, 2s, 4s) and knock it right back down! A Circuit Breaker tracks failures (`Closed → Open → Half-Open`): once tripped, it serves cached fallback immediately and sends 1 tiny probe after cooldown.',
    mermaid: `stateDiagram-v2
    [*] --> Closed
    Closed --> Open: Error rate / OOM threshold hit
    Open --> HalfOpen: After cooldown (e.g. 15s)
    HalfOpen --> Closed: Probe succeeds
    HalfOpen --> Open: Probe fails`,
    mermaidCaption: 'Circuit Breaker state machine protects both callers and struggling downstream services.',
    edgeCases: [
      'Only retry transient errors (`429`, `502`, `503`, `504`, `ECONNRESET`) — NEVER retry `400`, `401`, `403`, or `404`!',
      'Always honor the upstream `Retry-After` header and cap total retry traffic (retry budget ~10%).',
    ],
    guideHref: '/docs/06-distributed-systems-and-reliability',
  },
  {
    num: 24,
    id: 'q24-jwt-oauth-pkce',
    topic: 'Security',
    question: 'How do JWT Access + Refresh Token Rotation (with theft detection) and OAuth 2.0 + PKCE work?',
    shortAnswer:
      'Keep Access JWTs short-lived (5–15 min, RS256) and Refresh Tokens opaque & hashed in DB grouped by `family_id`, rotating on every refresh. If a used refresh token replays, revoke the entire family! OAuth on SPAs/mobile must use Auth Code + PKCE + `state`.',
    explanation:
      'Stateless JWTs are hard to revoke instantly — short TTL limits exposure. Rotating refresh tokens detects stolen tokens automatically: when the thief or victim next tries the old token, reuse detection trips and forces re-login on both devices. Store tokens in `HttpOnly; Secure; SameSite=Lax` cookies, never `localStorage` if XSS-sensitive.',
    mermaid: `sequenceDiagram
    participant U as Client
    participant S as Auth Server
    U->>S: /refresh (RT1, family=F1)
    S-->>U: New AT2 + RT2 (RT1 marked used!)
    Note over U,S: Thief replays stolen RT1!
    U->>S: /refresh (RT1, family=F1)
    S->>S: REUSE DETECTED -> Revoke ALL tokens in F1!
    S-->>U: 401 Force Re-login`,
    mermaidCaption: 'Refresh token family revocation catches token theft automatically.',
    edgeCases: [
      'Allow a small ~10s grace window on reuse so two simultaneous browser tabs refreshing don’t log the real user out!',
      'Always pin `algorithms: ["RS256"]` to block `alg: "none"` and RS/HS key-confusion attacks.',
    ],
    guideHref: '/docs/09-security-auth-and-api-hardening',
  },
  {
    num: 25,
    id: 'q25-webhooks-ssrf-idor',
    topic: 'Security',
    question: 'How do you secure incoming webhooks (HMAC), block SSRF, and stop BOLA/IDOR?',
    shortAnswer:
      'Verify HMAC-SHA256 over the **raw body Buffer** using `crypto.timingSafeEqual` + 5-min timestamp check. Block SSRF private/metadata IPs + enforce IMDSv2. Stop IDOR by scoping every DB query by `tenantId`/`userId` from the verified JWT.',
    explanation:
      'Three classic real-world breaches: (1) Calling `JSON.stringify(req.body)` changes whitespace/key order and breaks HMAC; comparing with `===` leaks timing info. (2) Letting users supply webhook URLs like `http://169.254.169.254/latest/meta-data/` steals AWS IAM credentials (SSRF). (3) Fetching `WHERE id = $1` without `AND tenant_id = $2` leaks other customers’ records (IDOR, OWASP API #1!).',
    mermaid: `flowchart LR
    WH["Incoming Webhook"] --> RAW["express.raw()\nBuffer"]
    RAW --> TS["Check timestamp\n< 5 min (anti-replay)"]
    TS --> HMAC["HMAC-SHA256 +\ntimingSafeEqual"]
    HMAC --> Q["Enqueue async &\nreturn 200 OK fast"]`,
    mermaidCaption: 'Mount express.raw() BEFORE express.json() or HMAC verification breaks.',
    edgeCases: [
      'Decimal/hex IPs (`http://2852039166/`) and DNS rebinding bypass naive regex SSRF checks — validate resolved IP right before connect!',
      'UUIDs obscure IDs but are NEVER a substitute for authorization checks.',
    ],
    guideHref: '/docs/09-security-auth-and-api-hardening',
  },
  {
    num: 26,
    id: 'q26-aws-vpc',
    topic: 'AWS & DevOps',
    question: 'Design a secure production AWS VPC for a Node.js API — explain Security Groups vs NACLs and NAT cost.',
    shortAnswer:
      'Use 3-tier subnets across 2+ AZs: Public (ALB, NAT), Private App (ECS Fargate), Private Data (RDS Multi-AZ, ElastiCache). Chain Security Groups (`alb_sg → ecs_sg → db_sg`) and attach a **free S3 Gateway VPC Endpoint** to eliminate NAT transfer bills.',
    explanation:
      'Security Groups are **stateful** (return traffic auto-allowed, allow-only, attached to ENIs/tasks). NACLs are **stateless** (must allow ephemeral return ports `1024–65535`, allow + deny rules, subnet boundary). Only the ALB needs a public IP — ECS, RDS, and Redis never touch the public internet directly!',
    diagram: DIAGRAMS.aws,
    edgeCases: [
      'Missing S3 Gateway Endpoint causes ECR image pulls & S3 uploads to travel over NAT Gateway ($0.045/GB) — #1 surprise AWS bill spike!',
      'Put one NAT Gateway per AZ so an AZ failure doesn’t cut outbound traffic for the surviving AZ.',
      'Use ECS Task Roles / EKS IRSA + Secrets Manager — never bake static AWS keys into `.env` or Docker images.',
    ],
    guideHref: '/docs/07-aws-cloud-architecture',
  },
  {
    num: 27,
    id: 'q27-rds-multiaz-replica',
    topic: 'AWS & DevOps',
    question: 'What is the difference between RDS Multi-AZ and a Read Replica — and how do you handle replication lag?',
    shortAnswer:
      '**Multi-AZ** is for **High Availability** (synchronous standby, automatic failover ~60–120s, cannot serve reads). **Read Replicas** are for **read scaling** (asynchronous copy — watch out for stale reads right after writes!).',
    explanation:
      'Classic bug: user updates their profile name → browser redirects → `GET /profile` hits a Read Replica lagging 300ms behind Primary → user sees their OLD name and thinks save failed! Fix by routing that user’s reads to Primary for ~5–10s after a write ("sticky write window") or returning the updated row directly from `PUT/PATCH`.',
    mermaid: `flowchart LR
    API["Node.js API"] -->|Writes + post-write reads| P["RDS Primary\n(AZ-a)"]
    P ==>|"Synchronous\n(HA Standby — NO reads)"| S["Multi-AZ Standby\n(AZ-b)"]
    P -.->|"Async (lag!)\nRead scaling"| R1["Read Replica 1"]
    API -.->|"Heavy reads / analytics"| R1`,
    mermaidCaption: 'Multi-AZ protects uptime with zero data loss; Read Replicas scale SELECT throughput.',
    edgeCases: [
      '500 concurrent AWS Lambdas connecting directly to RDS exhaust `max_connections` — put **RDS Proxy** (or PgBouncer) in front!',
      'Aurora PostgreSQL uses shared 3-AZ storage (6 copies) for <30s failover and much lower replica lag (~10–20ms).',
    ],
    guideHref: '/docs/07-aws-cloud-architecture',
  },
  {
    num: 28,
    id: 'q28-zero-downtime-deploy',
    topic: 'AWS & DevOps',
    question: 'How do you perform zero-downtime deployments AND zero-downtime database migrations?',
    shortAnswer:
      'App: separate `liveness` (no DB/Redis!) vs `readiness`, `tini` PID 1, `preStop: sleep 10`, and `SIGTERM` drain. Database: **Expand & Contract** (never rename/drop in use; backfill in small batches; `NOT VALID` → `VALIDATE CONSTRAINT`).',
    explanation:
      'Two classic deploy outages: (1) Kubernetes sends `SIGTERM` while ALB still sends traffic to the dying pod → 2% `502`s during every deploy. (2) Running `ALTER TABLE ... NOT NULL` with a heavy backfill locks the whole table and freezes production writes! Keeping schema changes backward-compatible also makes instant rollbacks safe.',
    mermaid: `flowchart LR
    E1["1. EXPAND\nAdd nullable col"] --> E2["2. DUAL-WRITE\nDeploy app writing\nold + new"]
    E2 --> E3["3. BACKFILL\nSmall batches\n(no WAL spike)"]
    E3 --> E4["4. VALIDATE\nNOT VALID ->\nSET NOT NULL"]
    E4 --> E5["5. CONTRACT\nDrop old col\nin later deploy"]`,
    mermaidCaption: 'Expand & Contract keeps every deploy rollback-safe with zero table locks.',
    edgeCases: [
      'NEVER check Redis/DB inside Kubernetes `livenessProbe` — a 15s Redis blip restarts ALL pods simultaneously!',
      'Never use `CMD ["npm", "start"]` in Docker — `npm` swallows `SIGTERM` instead of forwarding it to Node.',
    ],
    guideHref: '/docs/08-devops-docker-cicd-observability',
  },
  {
    num: 29,
    id: 'q29-scale-websockets',
    topic: 'Distributed Systems',
    question: 'How do you scale WebSockets / Socket.IO horizontally across multiple backend pods?',
    shortAnswer:
      'Enable **ALB Sticky Sessions** (for Socket.IO’s initial HTTP long-polling handshake) AND attach **`@socket.io/redis-adapter`** so room broadcasts fan out across every Node.js pod via Redis Pub/Sub.',
    explanation:
      'On 1 pod, everything sits in local RAM. On 3 pods behind a load balancer, two bugs hit instantly: (1) handshake requests split across Pod A and Pod B fail with `400 Session ID unknown`; (2) `io.to("room").emit()` on Pod A never reaches users connected to Pod B. The Redis Adapter solves cross-pod fan-out cleanly.',
    mermaid: `flowchart TB
    U1["User 1"] --> ALB["AWS ALB\n(Sticky Sessions + WSS)"]
    U2["User 2"] --> ALB
    ALB --> PA["Node Pod A"]
    ALB --> PB["Node Pod B"]
    PA <--> R[("Redis Pub/Sub\n@socket.io/redis-adapter")]
    PB <--> R`,
    mermaidCaption: 'Sticky sessions keep handshakes intact; Redis Adapter broadcasts across all pods.',
    edgeCases: [
      'Set Nginx `proxy_read_timeout 86400s` + `Upgrade` / `Connection "upgrade"` headers so WebSockets don’t disconnect every 60s!',
      'Set `server.close()` drain strategy carefully during deploys so clients reconnect smoothly with jitter (no reconnect storm!).',
    ],
    guideHref: '/notes/05-realtime-async-and-integrations',
  },
  {
    num: 30,
    id: 'q30-production-rag',
    topic: 'AI-First',
    question: 'How do you design a production AI-First RAG backend that doesn’t hallucinate, leak data, or explode in cost?',
    shortAnswer:
      'Treat the LLM as a slow, probabilistic external service: ingest docs async (S3 → SQS → chunk + PII scrub → `pgvector` HNSW + BM25). Online: input guardrails → **ACL `WHERE` pre-filter** → semantic cache → Hybrid Search (RRF) + rerank → SSE stream (with `abort`) → Zod validation + CI evals.',
    explanation:
      'Pure vector search misses exact SKUs and error codes (`40P01`), so fuse BM25 + dense vectors via Reciprocal Rank Fusion (RRF). Never rely on a system prompt for permissions — filter `tenant_id` and `acl_role` in the vector DB BEFORE building the prompt! Cut cost 50–80% with prompt caching, semantic caching, model tiering, and `maxSteps`/token budgets.',
    diagram: DIAGRAMS.rag,
    edgeCases: [
      'Indirect prompt injection inside uploaded PDFs/emails: delimit retrieved text as untrusted data, allowlist tools, require human sign-off for destructive actions!',
      'Nginx buffers SSE streams by default — set `proxy_buffering off` / `X-Accel-Buffering: no`, and call `abortController.abort()` on `req.on("close")` to stop paying for dead streams!',
      'Always bisect Retrieval vs Generation when debugging hallucinations — inspect the top-K chunks first.',
    ],
    guideHref: '/docs/10-ai-first-backend-engineering',
  },
];

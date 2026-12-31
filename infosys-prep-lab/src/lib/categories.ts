import { DIAGRAMS, type DiagramMeta } from './diagrams';

export interface CategoryTopicLink {
  title: string;
  description: string;
  href: string;
  type: 'Study Note' | 'Production Guide' | 'Simulator' | 'Code Vault' | 'Q&A';
  readTime?: string;
}

export interface SiteCategory {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  color: string;
  diagram?: DiagramMeta;
  topics: CategoryTopicLink[];
}

export const SITE_CATEGORIES: SiteCategory[] = [
  {
    slug: 'backend-architecture',
    title: 'Backend Architecture & Node.js',
    shortTitle: 'Backend Architecture',
    description:
      'Node.js event loop, TypeScript, Express.js, NestJS, API design, streaming, real-time Socket.IO, and frontend basics.',
    color: 'border-sky-500/30 hover:border-sky-400/60',
    diagram: DIAGRAMS.eventloop,
    topics: [
      {
        title: 'TypeScript Mastery & Node.js Internals',
        description: 'Event loop phases, microtasks, libuv thread pool, streams, backpressure, memory leaks, and graceful shutdown.',
        href: '/notes/02-typescript-and-nodejs',
        type: 'Study Note',
        readTime: '18 min',
      },
      {
        title: 'Node.js Internals, Memory Leaks & Performance',
        description: 'Production debugging guide for event loop lag, heap snapshots, Exit 137 OOMKilled, and zero-downtime SIGTERM drains.',
        href: '/docs/04-nodejs-internals-and-performance',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: 'NestJS, Express & Backend API Engineering',
        description: 'Request lifecycle, dependency injection, Scope.REQUEST trap, Zod vs class-validator, DDD, and clean architecture.',
        href: '/notes/03-nestjs-and-backend-apis',
        type: 'Study Note',
        readTime: '15 min',
      },
      {
        title: 'Express.js, NestJS & API Architecture Mastery',
        description: 'Express 4 vs 5 async errors, middleware order, trust proxy spoofing, REST vs GraphQL vs gRPC vs SSE vs WebSockets.',
        href: '/docs/13-express-nestjs-and-api-patterns',
        type: 'Production Guide',
        readTime: '13 min',
      },
      {
        title: 'Real-Time Systems, Async Queues & External APIs',
        description: 'Scaling Socket.IO with Redis Adapter + sticky sessions, webhooks, Razorpay/Binance/Telegram integration patterns.',
        href: '/notes/05-realtime-async-and-integrations',
        type: 'Study Note',
        readTime: '9 min',
      },
      {
        title: 'Frontend Basics (HTML, CSS, JS, React 19, Next.js 16)',
        description: 'Browser rendering, HTTP caching, CORS, JavaScript internals, React hooks/rendering, and Next.js SSR/SSG/RSC.',
        href: '/notes/01-frontend-basics',
        type: 'Study Note',
        readTime: '22 min',
      },
      {
        title: 'Popular Backend Design Patterns (Node.js & Express)',
        description: 'Factory, Builder, Singleton traps, DI, Adapter, Decorator, Facade, Strategy, Chain of Responsibility, State Machine, CQRS & Unit of Work.',
        href: '/docs/18-design-patterns-for-backend-engineers',
        type: 'Production Guide',
        readTime: '16 min',
      },
      {
        title: '6 Production Express.js Code Samples (VS Code View)',
        description: 'Graceful bootstrap, race-safe checkout route, Redis cache middleware, webhook HMAC/JWT, SSE AI stream, CSV export & workers.',
        href: '/code-vault',
        type: 'Code Vault',
      },
    ],
  },
  {
    slug: 'databases',
    title: 'Database & Schemas',
    shortTitle: 'Database & Schemas',
    description:
      'PostgreSQL internals, schemas, indexing (ESR/Partial/GIN), MVCC, race conditions, MongoDB, and Redis caching & OOM recovery.',
    color: 'border-emerald-500/30 hover:border-emerald-400/60',
    diagram: DIAGRAMS.redis,
    topics: [
      {
        title: 'Databases & Hybrid Caching (SQL, MongoDB, Redis)',
        description: 'Normalization, joins, window functions, ACID/MVCC, MongoDB aggregations, ORM N+1 pitfalls, and L1/L2 caching.',
        href: '/notes/04-databases-and-caching',
        type: 'Study Note',
        readTime: '16 min',
      },
      {
        title: 'Race Conditions, DB Locking & Double-Booking',
        description: 'Prevent overselling on stock = 1 and duplicate seat bookings using atomic UPDATE, FOR UPDATE, optimistic CAS & idempotency.',
        href: '/docs/01-concurrency-and-race-conditions',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: 'Databases, MVCC, Indexing & Scaling',
        description: 'Isolation anomalies, write skew, EXPLAIN ANALYZE, partitioning, sharding, replication lag, and Expand & Contract migrations.',
        href: '/docs/05-databases-transactions-and-scaling',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: 'Caching Failures & Redis OOM in Production',
        description: 'Eviction policies (noeviction vs LRU/LFU), cache stampede, penetration, avalanche, big keys, Singleflight & circuit breaker.',
        href: '/docs/02-caching-and-redis-oom',
        type: 'Production Guide',
        readTime: '13 min',
      },
      {
        title: 'Interactive Race Condition Simulator (Stock = 1)',
        description: 'Fire up to 60 concurrent buyers + retries and compare Express + SQL solutions side-by-side.',
        href: '/labs/race-condition',
        type: 'Simulator',
      },
      {
        title: 'Interactive Redis OOM & Stampede Simulator',
        description: 'Fill Redis to 100% RAM and toggle Singleflight, L1 fallback, and Circuit Breaker defenses.',
        href: '/labs/redis-oom',
        type: 'Simulator',
      },
    ],
  },
  {
    slug: 'system-design',
    title: 'System Design, Security & Edge Cases',
    shortTitle: 'System Design',
    description:
      'Distributed reliability, Outbox, Saga, queues, multi-tenancy, rate limiters, security, 30 subtle edge cases, and whiteboard designs.',
    color: 'border-indigo-500/30 hover:border-indigo-400/60',
    diagram: DIAGRAMS.race,
    topics: [
      {
        title: 'System Design & Enterprise Architecture',
        description: '5-step interview framework, multi-tenancy (DB-per-tenant), Outbox, modular monolith vs microservices, and whiteboard blueprints.',
        href: '/notes/06-system-design-and-architecture',
        type: 'Study Note',
        readTime: '10 min',
      },
      {
        title: 'Distributed Systems, Reliability & Messaging',
        description: 'Transactional Outbox, Saga pattern, SQS vs SNS vs Kafka, DLQ, retries with jitter, circuit breaker, bulkheads & CAP/PACELC.',
        href: '/docs/06-distributed-systems-and-reliability',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: '30 Subtle Production Edge Cases Compendium',
        description: 'Money floats, DST & month-end billing, SQL NOT IN NULL, soft-delete UNIQUE, cursor drift, zip bombs, CSV injection & GDPR.',
        href: '/docs/12-production-edge-cases-compendium',
        type: 'Production Guide',
        readTime: '18 min',
      },
      {
        title: '4 Whiteboard Designs & Rapid-Fire Scenarios',
        description: 'BookMyShow ticket booking, flash sale e-commerce, multi-tenant webhook platform, enterprise RAG + 10 outage checks.',
        href: '/docs/11-scenario-rapid-fire-and-system-design',
        type: 'Production Guide',
        readTime: '15 min',
      },
      {
        title: 'Security Risks & Exact Fixes Handbook (Vulnerable vs Fixed)',
        description: '16 real breaches: BOLA/IDOR, BFLA, Mass Assignment, SQLi/NoSQLi, SSRF, XSS/CSRF, Prototype Pollution, ReDoS, Zip Bombs & Supply Chain.',
        href: '/docs/19-security-risks-and-fixes-handbook',
        type: 'Production Guide',
        readTime: '18 min',
      },
      {
        title: '7-YoE Gap Analysis, Missing Topics & Capacity Math',
        description: 'Honest coverage audit, P0/P1/P2 focus matrix, Consistent Hashing, Bloom Filters, OpenSearch, OLTP vs OLAP, Little’s Law & k6 testing.',
        href: '/docs/21-gap-analysis-and-missing-topics',
        type: 'Production Guide',
        readTime: '15 min',
      },
      {
        title: 'Security Protocols, Auth & Authorization',
        description: 'JWT refresh rotation, OAuth 2.0 + PKCE, 2FA/TOTP, RBAC vs ABAC (CASL), OWASP Top 10, SSRF, and timing-safe HMAC webhooks.',
        href: '/notes/07-security-protocols-and-auth',
        type: 'Study Note',
        readTime: '10 min',
      },
      {
        title: 'Security, Auth & API Hardening Guide',
        description: 'Deep production checklist for token theft detection, BOLA/IDOR, file upload safety, CORS/CSRF, and multi-tenant isolation.',
        href: '/docs/09-security-auth-and-api-hardening',
        type: 'Production Guide',
        readTime: '11 min',
      },
      {
        title: 'Rate Limiter Boundary-Burst Simulator',
        description: 'Visualize the 2× boundary-burst bug in Fixed Window vs Sliding Window Log and Token Bucket.',
        href: '/labs/distributed',
        type: 'Simulator',
      },
    ],
  },
  {
    slug: 'devops',
    title: 'DevOps, AWS & Infrastructure',
    shortTitle: 'DevOps & AWS',
    description:
      'Nginx down runbooks, Linux debugging, networking/TLS, AWS VPC/ALB/ECS/RDS/S3, Docker, Kubernetes, CI/CD, and observability.',
    color: 'border-amber-500/30 hover:border-amber-400/60',
    diagram: DIAGRAMS.aws,
    topics: [
      {
        title: 'Managing Production Environments Handbook (7 YoE)',
        description: 'Dev/Staging/Prod isolation, Zod env boot checks, dual-key secret rotation, Canary & Feature Flags, rollback matrix, PITR drills, SLOs & FinOps.',
        href: '/docs/20-managing-production-environments',
        type: 'Production Guide',
        readTime: '18 min',
      },
      {
        title: 'Nginx Down Outage & Production Triage',
        description: 'Step-by-step runbook for ERR_CONNECTION_REFUSED, 502, 504, inode exhaustion, keepAliveTimeout mismatch & removing SPOF.',
        href: '/docs/03-nginx-outage-and-networking',
        type: 'Production Guide',
        readTime: '12 min',
      },
      {
        title: 'Linux, Networking, HTTP/TLS & Web Servers',
        description: 'First 5-minute Linux triage commands, DNS → TCP → TLS 1.3 flow, HTTP/2 & HTTP/3, systemd, PM2, and Nginx proxy configs.',
        href: '/notes/08-linux-networking-and-servers',
        type: 'Study Note',
        readTime: '10 min',
      },
      {
        title: 'AWS Cloud Architecture & Production Traps',
        description: 'Multi-AZ 3-tier VPC, SG vs NACL, ALB vs NLB, ECS vs EKS vs Lambda, RDS Multi-AZ vs Replica, S3 presigned URLs & FinOps.',
        href: '/docs/07-aws-cloud-architecture',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: 'Cloud (AWS & Azure), Docker, CI/CD & Observability',
        description: 'Multi-stage Docker, Azure/GitHub pipelines, OpenTelemetry, Prometheus/Grafana RED metrics, and alerting strategy.',
        href: '/notes/09-cloud-devops-and-observability',
        type: 'Study Note',
        readTime: '10 min',
      },
      {
        title: 'DevOps, Docker, K8s, CI/CD & Observability',
        description: 'Kubernetes probes, CrashLoopBackOff, OOMKilled, Blue-Green vs Canary, Expand & Contract migrations, and postmortems.',
        href: '/docs/08-devops-docker-cicd-observability',
        type: 'Production Guide',
        readTime: '12 min',
      },
      {
        title: 'Interactive Nginx Outage War Room',
        description: 'Diagnose 3 real dashboard outages using Linux commands and review the Express permanent fixes.',
        href: '/labs/nginx-incident',
        type: 'Simulator',
      },
    ],
  },
  {
    slug: 'ai-and-code',
    title: 'AI, GenAI, RAG, Agents & MCP',
    shortTitle: 'AI & GenAI',
    description:
      'LLM fundamentals, RAG with pgvector/HNSW & hybrid RRF, AI Agents & tool calling, MCP servers, AWS Bedrock, guardrails, evals & leadership.',
    color: 'border-fuchsia-500/30 hover:border-fuchsia-400/60',
    diagram: DIAGRAMS.mcp,
    topics: [
      {
        title: 'LLM Fundamentals & Backend Integration',
        description: 'Tokens, context windows, temperature, RAG vs Fine-Tuning, Zod structured outputs, prompt caching, model routing & cost FinOps.',
        href: '/docs/14-llm-fundamentals-and-integration',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: 'RAG Deep Dive: Chunking, pgvector, Hybrid RRF & Evals',
        description: 'Chunking strategies, pgvector HNSW vs IVFFlat, hybrid BM25 + vector RRF SQL, reranking, stale deletions, hallucination bisect & CI evals.',
        href: '/docs/15-rag-deep-dive-pgvector-and-evals',
        type: 'Production Guide',
        readTime: '16 min',
      },
      {
        title: 'AI Agents, Tool Calling, Memory & Safety',
        description: 'Workflows vs autonomous agents, ReAct loop, short/long-term memory, HITL approvals, indirect prompt injection, maxSteps & $ budgets.',
        href: '/docs/16-ai-agents-tool-calling-and-memory',
        type: 'Production Guide',
        readTime: '14 min',
      },
      {
        title: 'MCP Servers, AWS Bedrock & Production GenAI Ops',
        description: 'Model Context Protocol (Tools/Resources/Prompts), stdio vs Streamable HTTP, tool poisoning defense, Bedrock Guardrails & 10 edge cases.',
        href: '/docs/17-mcp-servers-and-production-genai',
        type: 'Production Guide',
        readTime: '15 min',
      },
      {
        title: 'AI-First Backend Engineering (End-to-End Overview)',
        description: 'Complete blueprint tying S3, SQS, Aurora pgvector, Node.js SSE streaming, Redis semantic caching, and OTel observability together.',
        href: '/docs/10-ai-first-backend-engineering',
        type: 'Production Guide',
        readTime: '16 min',
      },
      {
        title: 'MCP Server & AI Agent Loop Code (VS Code View)',
        description: 'Inspect 07-mcp-server-example.mjs (JSON-RPC 2.0) and 08-ai-agent-tool-loop.mjs (guardrails + HITL) side-by-side.',
        href: '/code-vault',
        type: 'Code Vault',
      },
      {
        title: 'Interactive Hybrid RAG & Guardrail Lab',
        description: 'Compare BM25 vs Vector vs Hybrid RRF, test ACL pre-filtering, PII redaction, and prompt-injection blocking.',
        href: '/labs/ai-rag',
        type: 'Simulator',
      },
      {
        title: 'Testing, AI/LLM Engineering & Team Leadership',
        description: 'Backend testing pyramid (Jest/Vitest/Playwright), Claude/Gemini/MCP basics, and STAR leadership stories.',
        href: '/notes/10-testing-ai-and-leadership',
        type: 'Study Note',
        readTime: '8 min',
      },
      {
        title: 'Project Defense Scripts & Final Cheat Sheet',
        description: '60-second intro pitch, deep CV project defense, top 4 live-coding drills, and pre-interview checklist.',
        href: '/notes/11-project-defense-and-cheat-sheet',
        type: 'Study Note',
        readTime: '9 min',
      },
      {
        title: '7-YoE Senior Backend Interview Roadmap',
        description: 'What hiring bars expect at 7 YoE vs 3–4 YoE, the C-A-E-O answering structure, and behavioral leadership guide.',
        href: '/docs/00-senior-backend-7yoe-roadmap',
        type: 'Production Guide',
        readTime: '7 min',
      },
    ],
  },
  {
    slug: 'dsa-and-coding',
    title: 'DSA & Backend Machine-Coding',
    shortTitle: 'DSA & Coding',
    description:
      'Practical interview DSA (Sliding Window, Heap, Trie, Graphs, Trees, DP), Big-O cheatsheet, and 6 runnable Node.js machine-coding drills.',
    color: 'border-teal-500/30 hover:border-teal-400/60',
    diagram: DIAGRAMS.dsa,
    topics: [
      {
        title: 'Real-World Data Structures: Which to Pick & System Impact',
        description: 'Skip List (ZSET), LRU/LFU, Min-Heap, Radix Trie, Bloom Filter, HyperLogLog, B-Tree vs LSM-Tree & DAG — with real systems & measured wins.',
        href: '/docs/25-real-world-data-structures-in-systems',
        type: 'Production Guide',
        readTime: '18 min',
      },
      {
        title: 'Practical Backend DSA Patterns (Node.js & JS)',
        description: 'Sliding Window, Min-Heap Top-K, Merge Intervals & sweep line, Kahn’s Topo Sort, Binary Search on Answer & Trie autocomplete.',
        href: '/docs/22-backend-dsa-patterns',
        type: 'Production Guide',
        readTime: '16 min',
      },
      {
        title: 'Core DSA Foundations: Trees, Graphs, Backtracking & DP',
        description: 'Complete Big-O table, BST bounds trap, BFS/DFS/Dijkstra, Prefix Sum + HashMap, Backtracking & 5 essential DP patterns.',
        href: '/docs/24-dsa-trees-graphs-dp-cheatsheet',
        type: 'Production Guide',
        readTime: '16 min',
      },
      {
        title: '6 Classic Backend Machine-Coding Drills',
        description: 'O(1) LRU TTL Cache, Bounded Async Concurrency Pool, Retry w/ Full Jitter, EventBus, Nested Transactional KV Store & Throttle.',
        href: '/docs/23-machine-coding-drills',
        type: 'Production Guide',
        readTime: '15 min',
      },
      {
        title: 'Runnable DSA, Coding & Benchmark Labs (VS Code View)',
        description: 'Open 08-dsa-patterns.mjs, 09-machine-coding.mjs & 10-real-world-ds-benchmarks.mjs (run with `npm run lab:bench`).',
        href: '/code-vault',
        type: 'Code Vault',
      },
      {
        title: 'DSA & Coding Interview Q&A Bank',
        description: 'Filter the 84-question reference bank down to DSA & Coding questions with edge cases and follow-ups.',
        href: '/scenarios',
        type: 'Q&A',
      },
    ],
  },
];

export function getCategoryBySlug(slug: string): SiteCategory | undefined {
  return SITE_CATEGORIES.find((c) => c.slug === slug);
}

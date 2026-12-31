export interface DiagramMeta {
  src: string;
  title: string;
  alt: string;
  caption: string;
  href: string;
}

export const DIAGRAMS: Record<string, DiagramMeta> = {
  race: {
    src: '/images/race-condition-flow.jpg',
    title: 'Race Condition: Broken Naive vs Safe Atomic UPDATE',
    alt: 'Comparison of naive read-then-write overselling versus atomic conditional UPDATE with idempotency key and PostgreSQL CHECK constraint',
    caption:
      'Left: Both concurrent requests read stock = 1 before either writes, causing 2 confirmed orders for 1 unit (oversell). Right: PostgreSQL evaluates UPDATE ... WHERE stock >= 1 atomically; the first writer gets 201 Confirmed, the second gets 409 Sold Out, and UNIQUE(idempotency_key) prevents double-charges on retries.',
    href: '/docs/01-concurrency-and-race-conditions',
  },
  redis: {
    src: '/images/redis-oom-architecture.jpg',
    title: 'Redis Out-of-Memory (OOM) Resilient Caching Stack',
    alt: 'Multi-layer cache flow: Node.js API to L1 LRU cache, circuit breaker, L2 Redis allkeys-lfu, Singleflight coalescing, PostgreSQL, and Pub/Sub invalidation',
    caption:
      'When Redis reaches maxmemory or fails, the circuit breaker trips and fails open so requests never crash with HTTP 500s. L1 local LRU serves hot or slightly stale reads, Singleflight merges 50 identical cache misses into 1 PostgreSQL query, and Redis Pub/Sub invalidates L1 entries across all pods on writes.',
    href: '/docs/02-caching-and-redis-oom',
  },
  nginx: {
    src: '/images/nginx-request-path.jpg',
    title: 'End-to-End Request Path & Nginx Failure Layers',
    alt: 'Request path from Browser through Route 53, CloudFront/WAF, AWS ALB, Nginx, Node.js/Express to PostgreSQL and Redis with failure symptoms mapped',
    caption:
      'Always diagnose by layer before restarting anything. ERR_CONNECTION_REFUSED means nothing is accepting on :80/:443 (Nginx stopped or firewall blocked). 502 means Nginx is up but Node crashed or closed an idle keepalive socket (fix: keepAliveTimeout = 65s > ALB 60s). 504 means Node accepted the request but hung on slow SQL or a blocked event loop.',
    href: '/docs/03-nginx-outage-and-networking',
  },
  eventloop: {
    src: '/images/nodejs-event-loop.jpg',
    title: 'Node.js Event Loop, Microtasks & libuv Thread Pool',
    alt: 'Node.js runtime architecture showing V8 call stack, microtask queue (nextTick then Promise), event loop phases, OS async kernel, and 4-thread libuv pool',
    caption:
      'Synchronous JS runs first, then microtasks drain completely (process.nextTick before Promise.then) between every event loop phase. Network sockets (HTTP, Postgres, Redis) use OS kernel async I/O (epoll/kqueue) with zero thread-pool cost, while fs, dns.lookup, zlib, and crypto.pbkdf2 share the 4-thread libuv pool.',
    href: '/notes/02-typescript-and-nodejs',
  },
  aws: {
    src: '/images/aws-vpc-3tier.svg',
    title: 'Production AWS Multi-AZ 3-Tier VPC Architecture',
    alt: 'AWS VPC spanning AZ-a and AZ-b with public subnets (ALB, NAT), private app subnets (ECS Fargate), private data subnets (RDS Multi-AZ, ElastiCache), and free S3 Gateway Endpoint',
    caption:
      'Only the ALB sits in public subnets to terminate TLS and absorb internet traffic. Node.js ECS tasks run in private app subnets accepting traffic strictly from the ALB security group. RDS Multi-AZ and Redis stay isolated in private data subnets, while a free S3 Gateway Endpoint avoids expensive NAT Gateway data transfer charges.',
    href: '/docs/07-aws-cloud-architecture',
  },
  rag: {
    src: '/images/rag-pipeline-architecture.jpg',
    title: 'Production AI-First RAG Ingestion & Query Pipeline',
    alt: 'Two-row RAG architecture: offline ingestion (S3 to SQS to chunk/PII scrub to embeddings to pgvector HNSW + BM25) and online query path (guardrail, ACL filter, semantic cache, hybrid RRF, LLM SSE stream, Zod validation)',
    caption:
      'Top: Heavy document parsing, PII scrubbing, chunking, and embedding happen asynchronously in SQS workers. Bottom: Live queries pass input guardrails first, enforce tenant/role ACL filters in the vector DB BEFORE building the prompt, check the semantic cache, fuse BM25 + vector results with RRF, stream via SSE, and validate structured output with Zod.',
    href: '/docs/10-ai-first-backend-engineering',
  },
  mcp: {
    src: '/images/mcp-and-agents.svg',
    title: 'AI Agent ReAct Loop & MCP Server Architecture',
    alt: 'AI Agent orchestrator in Node.js connecting through guardrails, HITL approval, and MCP Client (JSON-RPC 2.0) to three scoped MCP Servers for Orders DB, Knowledge RAG, and Tickets/Email',
    caption:
      'The Agent Orchestrator runs a bounded loop (maxSteps, dollar budget, timeout). Every tool call passes Zod argument validation and injects tenantId strictly from the verified JWT server-side. High-risk writes pause at HITL approval, while read-only lookups talk over JSON-RPC 2.0 to isolated, scoped MCP servers with 8KB output caps and audit logging.',
    href: '/docs/17-mcp-servers-and-production-genai',
  },
  patterns: {
    src: '/images/design-patterns-map.svg',
    title: 'Popular Backend Design Patterns Map',
    alt: 'Four-column backend design patterns map covering Creational, Structural, Behavioral, and Enterprise/Cloud architecture patterns mapped to Node.js and Express',
    caption:
      'Patterns grouped by the problem they solve: Creational (setup & DI), Structural (wrapping 3rd-party SDKs, retries, repositories), Behavioral (middleware chains, strategies, state machines, pub-sub), and Enterprise/Cloud (Outbox, CQRS, BFF, Strangler Fig).',
    href: '/docs/18-design-patterns-for-backend-engineers',
  },
  security: {
    src: '/images/security-defense-layers.svg',
    title: 'Defense-in-Depth Security Architecture (6 Layers)',
    alt: 'Six-layer defense-in-depth security diagram covering Edge/WAF/TLS, Identity/JWT, Input Validation, Authorization/SSRF, Data/KMS/RLS, and AI/Supply Chain',
    caption:
      'Assumes any single check can fail: Edge drops DDoS/bots, Auth verifies pinned RS256 JWTs + rotation, Input blocks mass assignment & bombs, App enforces CASL/IMDSv2, Data protects via parameterized SQL & KMS encryption, and CI secures AI tools & npm dependencies.',
    href: '/docs/19-security-risks-and-fixes-handbook',
  },
  prodops: {
    src: '/images/production-ops-lifecycle.svg',
    title: 'Production Environment Management & Release Lifecycle',
    alt: 'End-to-end production operations lifecycle diagram showing Dev, CI Gates, Staging, Production canary/auto-rollback, and 4 Day-2 ops pillars',
    caption:
      'Separate AWS accounts for Dev, Staging, and Production with zero shared databases or secrets. Build one immutable git-sha image, promote through CI security gates and anonymized Staging, roll out via Canary + Feature Flags with auto-rollback, and run PITR restore drills, burn-rate SLO alerts, and k6 load tests.',
    href: '/docs/20-managing-production-environments',
  },
  dsa: {
    src: '/images/dsa-patterns-cheatsheet.svg',
    title: 'Practical Backend DSA Patterns Map (9 Patterns)',
    alt: 'Three-by-three grid mapping 9 practical DSA patterns (HashMap, Sliding Window, LRU, Heap, Intervals, Binary Search, Trie, Graphs/Topo Sort, Monotonic Queue) to backend system uses and traps',
    caption:
      'Every pattern shown powers real backend infrastructure: sliding windows for rate limiters, HashMap+DLL for LRU caches, Min-Heaps for Top-K slow queries and schedulers, Intervals for bookings, Tries for HTTP routers, and Topo Sort for dependency DAGs and cycle detection.',
    href: '/docs/22-backend-dsa-patterns',
  },
};

export const DOC_DIAGRAM_MAP: Record<string, DiagramMeta> = {
  '01-concurrency-and-race-conditions': DIAGRAMS.race,
  '02-caching-and-redis-oom': DIAGRAMS.redis,
  '03-nginx-outage-and-networking': DIAGRAMS.nginx,
  '04-nodejs-internals-and-performance': DIAGRAMS.eventloop,
  '07-aws-cloud-architecture': DIAGRAMS.aws,
  '08-devops-docker-cicd-observability': DIAGRAMS.prodops,
  '09-security-auth-and-api-hardening': DIAGRAMS.security,
  '10-ai-first-backend-engineering': DIAGRAMS.rag,
  '14-llm-fundamentals-and-integration': DIAGRAMS.rag,
  '15-rag-deep-dive-pgvector-and-evals': DIAGRAMS.rag,
  '16-ai-agents-tool-calling-and-memory': DIAGRAMS.mcp,
  '17-mcp-servers-and-production-genai': DIAGRAMS.mcp,
  '18-design-patterns-for-backend-engineers': DIAGRAMS.patterns,
  '19-security-risks-and-fixes-handbook': DIAGRAMS.security,
  '20-managing-production-environments': DIAGRAMS.prodops,
  '22-backend-dsa-patterns': DIAGRAMS.dsa,
  '23-machine-coding-drills': DIAGRAMS.dsa,
  '24-dsa-trees-graphs-dp-cheatsheet': DIAGRAMS.dsa,
  '25-real-world-data-structures-in-systems': DIAGRAMS.dsa,
};

export const NOTE_DIAGRAM_MAP: Record<string, DiagramMeta> = {
  '02-typescript-and-nodejs': DIAGRAMS.eventloop,
  '04-databases-and-caching': DIAGRAMS.redis,
  '06-system-design-and-architecture': DIAGRAMS.race,
  '08-linux-networking-and-servers': DIAGRAMS.nginx,
  '09-cloud-devops-and-observability': DIAGRAMS.aws,
  '10-testing-ai-and-leadership': DIAGRAMS.rag,
};

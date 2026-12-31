import fs from 'node:fs';
import path from 'node:path';

export interface VaultFile {
  id: string;
  relPath: string;
  name: string;
  group: 'Node.js & Express' | 'Node.js Labs' | 'SQL & Locking' | 'Redis & Lua' | 'Nginx & Outage' | 'AWS & Terraform' | 'Docker & K8s';
  language: string;
  runHint?: string;
  summary: string;
  content: string;
}

const DESCRIPTIONS: Record<string, { group: VaultFile['group']; language: string; summary: string; runHint?: string }> = {
  'backend-lab/express/01-server-bootstrap-graceful.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'Production Express bootstrap: trust proxy, correlation IDs, raw webhook body, /health/live vs /health/ready, central error handler, keepAliveTimeout=65s (ALB 502 fix!), and SIGTERM graceful shutdown.',
    runHint: 'node --check backend-lab/express/01-server-bootstrap-graceful.mjs',
  },
  'backend-lab/express/02-checkout-race-condition-route.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'Race-condition-safe Express POST /orders & POST /seats/:id/hold router: atomic conditional UPDATE, idempotency keys, deadlock retry (40P01), Transactional Outbox & lazy seat expiry.',
    runHint: 'node --check backend-lab/express/02-checkout-race-condition-route.mjs',
  },
  'backend-lab/express/03-redis-cache-middleware.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'OOM-resilient L1+L2 Redis cache middleware: bounded LRU, circuit breaker (fail open!), Singleflight coalescing, TTL jitter, __NULL__ negative caching & Pub/Sub invalidation.',
    runHint: 'node --check backend-lab/express/03-redis-cache-middleware.mjs',
  },
  'backend-lab/express/04-webhook-auth-ratelimit.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'Express security middleware: raw-body HMAC-SHA256 webhook verifier (timingSafeEqual + replay window), RS256 JWT auth + Redis revocation, and atomic Lua sliding-window rate limiter.',
    runHint: 'node --check backend-lab/express/04-webhook-auth-ratelimit.mjs',
  },
  'backend-lab/express/05-ai-sse-streaming-route.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'AI-First Express SSE streaming endpoint: PII scrubbing, injection check, per-tenant token budget, X-Accel-Buffering: no (Nginx fix!), ACL RAG pre-filter & req.on("close") abort.',
    runHint: 'node --check backend-lab/express/05-ai-sse-streaming-route.mjs',
  },
  'backend-lab/express/06-streaming-export-worker.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'Memory-safe 2GB CSV download using stream.pipeline() + gzip backpressure, plus Worker Threads CPU offload with termination timeout.',
    runHint: 'node --check backend-lab/express/06-streaming-export-worker.mjs',
  },
  'backend-lab/express/07-mcp-server-example.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'Production remote MCP Server (Streamable HTTP + JSON-RPC 2.0): initialize, tools/list, tools/call, resources/list, JWT scope check, Zod validation, 8KB cap & audit logs.',
    runHint: 'node --check backend-lab/express/07-mcp-server-example.mjs',
  },
  'backend-lab/express/08-ai-agent-tool-loop.mjs': {
    group: 'Node.js & Express',
    language: 'javascript',
    summary: 'Bounded AI Agent ReAct tool-calling loop with maxSteps, $ budget cap, AbortController timeout, Zod arg checks, HITL approval gate, idempotency keys & untrusted-data delimiters.',
    runHint: 'node --check backend-lab/express/08-ai-agent-tool-loop.mjs',
  },
  'backend-lab/01-race-condition-sim.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: '50 concurrent buyers competing for stock=1 across Naive, Pessimistic, Optimistic CAS, and Atomic UPDATE + Idempotency Key.',
    runHint: 'npm run lab:race',
  },
  'backend-lab/02-redis-oom-sim.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Simulates Redis hitting maxmemory under noeviction vs allkeys-lru, stampede coalescing, L1 fallback, and circuit breaker.',
    runHint: 'npm run lab:redis',
  },
  'backend-lab/03-rate-limiter-sim.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Proves the 2x boundary burst bug in Fixed Window vs Sliding Window Log vs Token Bucket.',
    runHint: 'npm run lab:ratelimit',
  },
  'backend-lab/04-outbox-idempotency-sim.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Transactional Outbox, idempotent consumer dedupe, poison-pill DLQ routing, and timingSafeEqual HMAC webhook check.',
    runHint: 'npm run lab:outbox',
  },
  'backend-lab/05-event-loop-backpressure.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Event loop phase ordering trace, event loop lag measurement, and stream.pipeline backpressure control.',
    runHint: 'npm run lab:eventloop',
  },
  'backend-lab/06-ai-rag-agent-lab.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Mini hybrid RAG (BM25 + Cosine + RRF), PII redaction, prompt-injection firewall, semantic cache & structured JSON check.',
    runHint: 'npm run lab:ai',
  },
  'backend-lab/07-edge-cases-proof.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Proves 8 subtle backend bugs live: float money, remainder split, numeric sort, Jan 31 DST/month-end clamp, CSV injection, allSettled, CSPRNG OTP & O(1) LRU TTL.',
    runHint: 'npm run lab:edges',
  },
  'backend-lab/08-dsa-patterns.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: '6 runnable backend DSA proofs with assertions: Sliding Window, Min-Heap Top-K, Merge Intervals + Peak Overlap, Topo Sort + cycle detection, Binary Search on Answer & Trie.',
    runHint: 'npm run lab:dsa',
  },
  'backend-lab/09-machine-coding.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: '6 classic machine-coding drills with assertions: O(1) LRU TTL, Bounded Async Concurrency Pool, Retry w/ Full Jitter, Error-Isolated EventBus, Nested Transactional KV Store & Throttle.',
    runHint: 'npm run lab:coding',
  },
  'backend-lab/10-real-world-ds-benchmarks.mjs': {
    group: 'Node.js Labs',
    language: 'javascript',
    summary: 'Live before-vs-after system benchmarks: Array vs Set dedupe, Full Sort vs Min-Heap Top-K, Regex vs Trie route matching & Set vs Bloom Filter RAM/DB protection.',
    runHint: 'npm run lab:bench',
  },
  'infra/sql/01-race-condition-postgres.sql': {
    group: 'SQL & Locking',
    language: 'sql',
    summary: 'Production Postgres schema + CHECK(stock>=0), UNIQUE idempotency, atomic UPDATE, FOR UPDATE ORDER BY, seat hold reclaim, and SKIP LOCKED.',
    runHint: 'docker compose -f docker-compose.lab.yml up -d postgres',
  },
  'infra/sql/02-indexes-mvcc-explain.sql': {
    group: 'SQL & Locking',
    language: 'sql',
    summary: 'Composite ESR, partial, covering, GIN, pgvector HNSW indexes, lock-blocking diagnostic query & safety timeouts.',
  },
  'infra/redis/redis.conf.prod': {
    group: 'Redis & Lua',
    language: 'ini',
    summary: 'Production maxmemory headroom, eviction policy guide, lazyfree, slowlog, disabled KEYS/FLUSHALL & output buffer limits.',
  },
  'infra/redis/atomic-stock.lua': {
    group: 'Redis & Lua',
    language: 'lua',
    summary: 'Atomic flash-sale stock decrement with idempotency + sliding window log rate limiter executed atomically on Redis main thread.',
  },
  'infra/nginx/dashboard.conf': {
    group: 'Nginx & Outage',
    language: 'nginx',
    summary: 'Hardened Nginx reverse proxy: rate limits, upstream keepalive, JSON logs, TLS 1.3, SSE proxy_buffering off, WebSockets & safe retries.',
  },
  'infra/nginx/TROUBLESHOOTING.md': {
    group: 'Nginx & Outage',
    language: 'markdown',
    summary: 'Exact first-5-minutes Nginx outage runbook mapping user symptoms to commands and root causes.',
  },
  'infra/aws/vpc-ecs-rds.tf': {
    group: 'AWS & Terraform',
    language: 'hcl',
    summary: '2-AZ 3-tier VPC, SG-to-SG chaining, free S3 Gateway Endpoint, RDS Multi-AZ with Secrets Manager & SQS + DLQ.',
  },
  'infra/aws/architecture.md': {
    group: 'AWS & Terraform',
    language: 'markdown',
    summary: 'Concise AWS architecture cheat sheet (ALB vs NLB, Multi-AZ vs Read Replica, SQS, IAM, Bedrock AI-First).',
  },
  'infra/docker/Dockerfile.prod': {
    group: 'Docker & K8s',
    language: 'dockerfile',
    summary: 'Multi-stage non-root Alpine Node.js image with tini PID 1, max-old-space-size cap & healthcheck.',
  },
  'infra/k8s/deployment.yaml': {
    group: 'Docker & K8s',
    language: 'yaml',
    summary: 'Production K8s Deployment with startup/liveness/readiness separation, preStop drain, PDB, zone spread & HPA.',
  },
  'docker-compose.lab.yml': {
    group: 'Docker & K8s',
    language: 'yaml',
    summary: 'Hands-on local Postgres 16 + Redis 7 (16MB noeviction OOM!) + Nginx lab stack.',
    runHint: 'docker compose -f docker-compose.lab.yml up -d',
  },
};

export function getAllVaultFiles(): VaultFile[] {
  const root = process.cwd();
  const items: VaultFile[] = [];
  for (const [relPath, info] of Object.entries(DESCRIPTIONS)) {
    const abs = path.join(root, relPath);
    if (!fs.existsSync(abs)) continue;
    items.push({
      id: relPath.replace(/[^a-zA-Z0-9]+/g, '-'),
      relPath,
      name: path.basename(relPath),
      ...info,
      content: fs.readFileSync(abs, 'utf8'),
    });
  }
  return items;
}

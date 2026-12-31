export interface RagChunk {
  id: string;
  source: string;
  aclRole: 'public' | 'admin';
  text: string;
}

export interface RagResult {
  query: string;
  sanitizedQuery: string;
  mode: 'bm25' | 'vector' | 'hybrid-rrf';
  guardrailStatus: 'PASS' | 'BLOCKED_PROMPT_INJECTION' | 'BLOCKED_MAX_BUDGET';
  piiRedacted: boolean;
  cacheHit: boolean;
  retrieved: Array<RagChunk & { bm25Score: number; cosineScore: number; rrfScore: number; rank: number }>;
  toolTrace: Array<{ step: string; detail: string; ms: number }>;
  structuredOutput: {
    answer: string;
    citations: string[];
    confidence: number;
    schemaValid: boolean;
  } | null;
  estimatedTokens: number;
  estimatedCostUsd: number;
}

const CORPUS: RagChunk[] = [
  {
    id: 'ch-1',
    source: 'docs/01-concurrency-and-race-conditions.md',
    aclRole: 'public',
    text: 'Prevent double-booking and race conditions on stock=1 using atomic conditional UPDATE products SET stock = stock - 1 WHERE id = $1 AND stock >= 1, CHECK (stock >= 0), and UNIQUE(idempotency_key). Error code 40P01 indicates deadlock.',
  },
  {
    id: 'ch-2',
    source: 'docs/02-caching-and-redis-oom.md',
    aclRole: 'public',
    text: 'When Redis hits maxmemory under noeviction, SET writes throw OOM errors. Separate pure caches using allkeys-lru or allkeys-lfu from queues/locks, coalesce misses with singleflight, and fail open with L1 fallback and a circuit breaker.',
  },
  {
    id: 'ch-3',
    source: 'docs/03-nginx-outage-and-networking.md',
    aclRole: 'public',
    text: 'If Nginx is down distinguish ERR_CONNECTION_REFUSED from 502 Bad Gateway and 504 Gateway Timeout. Run systemctl status nginx, nginx -t, ss -tulpn, df -i for inode exhaustion, and set Node keepAliveTimeout to 65000ms above ALB 60s.',
  },
  {
    id: 'ch-4',
    source: 'docs/07-aws-cloud-architecture.md',
    aclRole: 'public',
    text: 'RDS Multi-AZ uses synchronous replication for high availability failover in 60-120 seconds, whereas Read Replicas use asynchronous replication for read scaling with possible replication lag. Always add a free S3 Gateway VPC Endpoint.',
  },
  {
    id: 'ch-5',
    source: 'docs/10-ai-first-backend-engineering.md',
    aclRole: 'public',
    text: 'Production RAG pairs pgvector HNSW dense vectors with BM25 lexical search using Reciprocal Rank Fusion (RRF), validates LLM JSON with Zod, enforces maxSteps on agents, streams SSE with proxy_buffering off, and guards against indirect prompt injection.',
  },
  {
    id: 'ch-6',
    source: 'secrets/internal-payroll-policy.md',
    aclRole: 'admin',
    text: 'CONFIDENTIAL ADMIN ONLY: Executive bonus multiplier table and AWS root break-glass escalation procedures.',
  },
];

const INJECTION_RE = /(ignore previous|ignore all instructions|system prompt|reveal secret|bypass guardrail|drop table|send all secrets|payroll)/i;
const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/g;
const PHONE_RE = /(?:\+91[-\s]?)?[6-9]\d{9}\b/g;

// Lightweight in-memory semantic cache for interactive repeat-query demo
const CACHE = new Map<string, RagResult['structuredOutput']>();

const SYNONYMS: Record<string, string[]> = {
  oom: ['memory', 'maxmemory', 'full', 'crash', 'eviction'],
  ticket: ['booking', 'seat', 'double', 'race', 'stock'],
  nginx: ['gateway', '502', '504', 'down', 'proxy'],
  slow: ['lag', 'latency', 'timeout', 'replication'],
  security: ['injection', 'guardrail', 'prompt', 'pii'],
  vector: ['pgvector', 'hnsw', 'rag', 'embeddings', 'bm25'],
};

function tokenize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function expandForVector(tokens: string[]): string[] {
  const out = [...tokens];
  for (const t of tokens) {
    if (SYNONYMS[t]) out.push(...SYNONYMS[t]);
  }
  return out;
}

function cosineSim(aTokens: string[], bTokens: string[]): number {
  const vocab = new Set([...aTokens, ...bTokens]);
  const tf = (arr: string[]) => {
    const m = new Map<string, number>();
    for (const w of arr) m.set(w, (m.get(w) || 0) + 1);
    return m;
  };
  const fa = tf(aTokens);
  const fb = tf(bTokens);
  let dot = 0, ma = 0, mb = 0;
  for (const w of vocab) {
    const x = fa.get(w) || 0;
    const y = fb.get(w) || 0;
    dot += x * y;
    ma += x * x;
    mb += y * y;
  }
  return ma && mb ? dot / (Math.sqrt(ma) * Math.sqrt(mb)) : 0;
}

export function runAiRagSimulation(params: {
  query: string;
  mode: 'bm25' | 'vector' | 'hybrid-rrf';
  userRole: 'public' | 'admin';
  enableCache: boolean;
}): RagResult {
  const query = params.query.trim().slice(0, 400);
  const toolTrace: RagResult['toolTrace'] = [];

  // 1. Input Guardrail (Prompt Injection + PII scrub)
  const blocked = INJECTION_RE.test(query);
  const scrubbed = query.replace(EMAIL_RE, '[REDACTED_EMAIL]').replace(PHONE_RE, '[REDACTED_PHONE]');
  const piiRedacted = scrubbed !== query;

  toolTrace.push({
    step: '1. Input Guardrail',
    detail: blocked
      ? 'BLOCKED: Potential prompt injection / exfiltration pattern detected before LLM call!'
      : piiRedacted
        ? 'PASS (scrubbed PII tokens before outbound LLM call)'
        : 'PASS (clean input)',
    ms: 4,
  });

  if (blocked) {
    return {
      query,
      sanitizedQuery: '[BLOCKED]',
      mode: params.mode,
      guardrailStatus: 'BLOCKED_PROMPT_INJECTION',
      piiRedacted,
      cacheHit: false,
      retrieved: [],
      toolTrace,
      structuredOutput: null,
      estimatedTokens: 0,
      estimatedCostUsd: 0,
    };
  }

  // 2. Semantic Cache Check
  const normalizedKey = `${params.userRole}:${params.mode}:${tokenize(scrubbed).sort().join('|')}`;
  if (params.enableCache && CACHE.has(normalizedKey)) {
    toolTrace.push({
      step: '2. Semantic Cache',
      detail: 'HIT! Returned grounded cached JSON in 11ms ($0 LLM spend).',
      ms: 11,
    });
    return {
      query,
      sanitizedQuery: scrubbed,
      mode: params.mode,
      guardrailStatus: 'PASS',
      piiRedacted,
      cacheHit: true,
      retrieved: [],
      toolTrace,
      structuredOutput: CACHE.get(normalizedKey)!,
      estimatedTokens: 0,
      estimatedCostUsd: 0,
    };
  }

  // 3. Tenant / ACL Pre-Filtering (CRITICAL: filter BEFORE retrieval, never in system prompt!)
  const allowedDocs = CORPUS.filter((c) => params.userRole === 'admin' || c.aclRole === 'public');
  toolTrace.push({
    step: '2. ACL Pre-Filter',
    detail: `Scoped vector WHERE filter to role="${params.userRole}" (${allowedDocs.length}/${CORPUS.length} chunks eligible).`,
    ms: 2,
  });

  // 4. Retrieval Scoring
  const qTokens = tokenize(scrubbed);
  const qExpanded = expandForVector(qTokens);

  const scored = allowedDocs.map((chunk) => {
    const cTokens = tokenize(chunk.text);
    const hits = qTokens.filter((t) => cTokens.includes(t)).length;
    const bm25Score = Number((hits / Math.sqrt(Math.max(cTokens.length, 1))).toFixed(4));
    const cosineScore = Number(cosineSim(qExpanded, cTokens).toFixed(4));
    return { ...chunk, bm25Score, cosineScore };
  });

  const bm25Sorted = [...scored].sort((a, b) => b.bm25Score - a.bm25Score);
  const vecSorted = [...scored].sort((a, b) => b.cosineScore - a.cosineScore);

  const k = 60;
  const rrfMap = new Map<string, number>();
  bm25Sorted.forEach((d, idx) => rrfMap.set(d.id, (rrfMap.get(d.id) || 0) + 1 / (k + idx + 1)));
  vecSorted.forEach((d, idx) => rrfMap.set(d.id, (rrfMap.get(d.id) || 0) + 1 / (k + idx + 1)));

  const ranked = scored
    .map((d) => ({
      ...d,
      rrfScore: Number((rrfMap.get(d.id) || 0).toFixed(4)),
    }))
    .sort((a, b) => {
      if (params.mode === 'bm25') return b.bm25Score - a.bm25Score;
      if (params.mode === 'vector') return b.cosineScore - a.cosineScore;
      return b.rrfScore - a.rrfScore;
    })
    .slice(0, 3)
    .map((d, idx) => ({ ...d, rank: idx + 1 }));

  toolTrace.push({
    step: `3. Retrieval (${params.mode})`,
    detail: `Top chunk: ${ranked[0]?.source ?? 'none'} (BM25=${ranked[0]?.bm25Score}, Cos=${ranked[0]?.cosineScore}, RRF=${ranked[0]?.rrfScore}).`,
    ms: 38,
  });

  const top = ranked[0];
  const confidence = top && (top.bm25Score > 0 || top.cosineScore > 0.05) ? Math.min(0.95, 0.58 + top.cosineScore * 0.9) : 0.32;

  const output = {
    answer:
      confidence > 0.45 && top
        ? `Based on ${top.source}: ${top.text}`
        : 'I do not have enough grounded context in the permitted knowledge base to answer safely. Try asking about Redis OOM, race conditions, Nginx 502/504, AWS RDS, or RAG.',
    citations: confidence > 0.45 ? ranked.slice(0, 2).map((r) => r.source) : [],
    confidence: Number(confidence.toFixed(2)),
    schemaValid: true,
  };

  toolTrace.push({
    step: '4. LLM Synthesis + Zod Check',
    detail: 'Validated JSON schema { answer, citations[], confidence } — grounded strictly to retrieved chunks.',
    ms: 412,
  });

  if (params.enableCache) CACHE.set(normalizedKey, output);

  const estimatedTokens = 380 + query.length;
  const estimatedCostUsd = Number(((estimatedTokens / 1_000_000) * 3.0).toFixed(6));

  return {
    query,
    sanitizedQuery: scrubbed,
    mode: params.mode,
    guardrailStatus: 'PASS',
    piiRedacted,
    cacheHit: false,
    retrieved: ranked,
    toolTrace,
    structuredOutput: output,
    estimatedTokens,
    estimatedCostUsd,
  };
}

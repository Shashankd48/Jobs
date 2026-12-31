'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BookOpen, CheckCircle2, Flame, Loader2, Play, ShieldCheck } from 'lucide-react';
import type { EvictionPolicy, RedisOomResult } from '@/lib/simulations/redis-oom';
import { CodeBlock } from '@/components/CodeBlock';

function getRedisExpressCode(policy: EvictionPolicy, sf: boolean, cb: boolean, l1: boolean) {
  return `// Node.js / Express — Resilient Redis Read-Through Cache
// Policy: ${policy} | Singleflight: ${sf ? 'ON' : 'OFF'} | CircuitBreaker: ${cb ? 'ON' : 'OFF'} | L1 Fallback: ${l1 ? 'ON' : 'OFF'}
const inFlight = new Map();

app.get('/api/dashboard/config', async (req, res, next) => {
  const key = \`dashboard:config:\${req.user.tenantId}\`;
  ${l1 ? `const l1Hit = l1Cache.get(key);
  if (l1Hit && !l1Hit.isExpired) return res.set('x-cache', 'L1').json(l1Hit.value);` : '// L1 cache disabled — every miss hits Redis / DB'}

  ${cb ? `if (!redisBreaker.isOpen()) {` : 'if (true) {'}
    try {
      // Short 50ms timeout so hanging Redis never freezes Node requests!
      const raw = await withTimeout(redis.get(key), 50);
      if (raw !== null) {
        const data = raw === '__NULL__' ? null : JSON.parse(raw);
        ${l1 ? 'l1Cache.set(key, data, 10_000);' : ''}
        ${cb ? 'redisBreaker.success();' : ''}
        return res.set('x-cache', 'L2_REDIS').json(data);
      }
    } catch (err) {
      ${cb ? 'redisBreaker.fail(); // Fail OPEN on OOM/timeout — never 500 users!' : '// ⚠️ Without a circuit breaker, every request waits on failing Redis!'}
      logger.warn({ err: err.message, key }, 'Redis GET failed');
    }
  }

  ${cb && l1 ? `// Serve slightly stale L1 backup while Redis circuit breaker is OPEN!
  if (redisBreaker.isOpen() && l1Hit) {
    return res.set('x-cache', 'L1_STALE_FALLBACK').json(l1Hit.value);
  }` : ''}

  const loadFromDbAndPopulate = async () => {
    const fresh = await db.config.findByTenant(req.user.tenantId);
    ${l1 ? 'l1Cache.set(key, fresh, 10_000);' : ''}
    ${cb ? 'if (!redisBreaker.isOpen()) {' : ''}
      // +20% TTL jitter avoids Cache Avalanche; handle OOM SET errors gracefully!
      const ttl = 120 + Math.floor(Math.random() * 24);
      redis.set(key, JSON.stringify(fresh), 'EX', ttl).catch((err) => {
        ${cb ? 'redisBreaker.fail();' : ''}
        logger.warn({ err: err.message }, 'Redis SET OOM — serving DB response anyway');
      });
    ${cb ? '}' : ''}
    return fresh;
  };

  try {
    ${sf ? `// Singleflight coalescing: 50 identical misses -> ONLY 1 Postgres query!
    if (!inFlight.has(key)) {
      const p = loadFromDbAndPopulate().finally(() => inFlight.delete(key));
      inFlight.set(key, p);
    }
    return res.set('x-cache', 'SINGLEFLIGHT_DB').json(await inFlight.get(key));` : `// ⚠️ Without Singleflight, all 50 misses hit PostgreSQL simultaneously!
    return res.set('x-cache', 'DB_STAMPEDE').json(await loadFromDbAndPopulate());`}
  } catch (err) {
    next(err);
  }
});`;
}

function getRedisConfCode(policy: EvictionPolicy) {
  return `# /etc/redis/redis.conf — Policy matched to your simulation
maxmemory 3gb                      # Set ~70-75% of RAM (leave fork() COW headroom!)
maxmemory-policy ${policy}         # ${policy === 'noeviction' ? 'Writes throw OOM! Use ONLY for queues/locks/streams.' : 'Evicts cold keys cleanly — ideal for pure caches!'}
lazyfree-lazy-eviction yes         # Free evicted big keys async (no main-thread freeze)
lazyfree-lazy-server-del yes
rename-command KEYS ""             # Block O(N) KEYS * in production! Use SCAN / --bigkeys
slowlog-log-slower-than 10000`;
}

export default function RedisOomLabPage() {
  const [policy, setPolicy] = useState<EvictionPolicy>('noeviction');
  const [memoryFillPercent, setMemoryFillPercent] = useState(100);
  const [concurrentRequests, setConcurrentRequests] = useState(50);
  const [enableSingleflight, setEnableSingleflight] = useState(false);
  const [enableL1Fallback, setEnableL1Fallback] = useState(false);
  const [enableCircuitBreaker, setEnableCircuitBreaker] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RedisOomResult | null>(null);
  const [codeTab, setCodeTab] = useState<'express' | 'redis' | 'both'>('both');

  const runSim = async (overrides?: Partial<{
    policy: EvictionPolicy;
    enableSingleflight: boolean;
    enableL1Fallback: boolean;
    enableCircuitBreaker: boolean;
  }>) => {
    setLoading(true);
    try {
      const payload = {
        policy: overrides?.policy ?? policy,
        memoryFillPercent,
        concurrentRequests,
        enableSingleflight: overrides?.enableSingleflight ?? enableSingleflight,
        enableL1Fallback: overrides?.enableL1Fallback ?? enableL1Fallback,
        enableCircuitBreaker: overrides?.enableCircuitBreaker ?? enableCircuitBreaker,
      };
      const res = await fetch('/api/lab/redis-oom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      setResult((await res.json()) as RedisOomResult);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-amber-300">
            Recent Interview Q2 • Cache Failure Simulation
          </span>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold text-white sm:text-3xl">
            <Flame className="h-6 w-6 text-amber-400" />
            Redis Out-of-Memory (OOM) & Stampede Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Simulate Redis hitting `maxmemory` during peak traffic. Watch PostgreSQL collapse without resilience — then flip on your production defenses!
          </p>
        </div>
        <Link
          href="/docs/02-caching-and-redis-oom"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
        >
          <BookOpen className="h-3.5 w-3.5" /> Read Full Case Study
        </Link>
      </div>

      {/* Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5 space-y-5">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Redis `maxmemory-policy`
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                { id: 'noeviction', desc: 'Default! Throws OOM on SET writes (safe for BullMQ/locks, deadly if uncaught on cache!)' },
                { id: 'allkeys-lru', desc: 'Evicts least recently used keys — ideal for pure caches.' },
                { id: 'allkeys-lfu', desc: 'Evicts least frequently used — shields hot keys from batch scans.' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPolicy(p.id)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  policy === p.id ? 'border-amber-500 bg-amber-500/10' : 'border-slate-800 bg-slate-950/50 hover:border-slate-600'
                }`}
              >
                <div className="font-mono text-xs font-bold text-white">{p.id}</div>
                <p className="mt-1 text-[11px] text-slate-400">{p.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Redis Memory Utilization</span>
              <span className={`font-mono ${memoryFillPercent >= 95 ? 'text-rose-400 font-bold' : 'text-cyan-300'}`}>
                {memoryFillPercent}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              step={10}
              value={memoryFillPercent}
              onChange={(e) => setMemoryFillPercent(Number(e.target.value))}
              className="mt-2 w-full accent-amber-400"
            />
          </label>
          <label className="text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Concurrent Hot-Key Requests</span>
              <span className="font-mono text-cyan-300">{concurrentRequests} reqs</span>
            </div>
            <input
              type="range"
              min={20}
              max={80}
              step={10}
              value={concurrentRequests}
              onChange={(e) => setConcurrentRequests(Number(e.target.value))}
              className="mt-2 w-full accent-amber-400"
            />
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: 'Singleflight Coalescing', desc: 'Deduplicate identical in-flight DB misses', val: enableSingleflight, set: setEnableSingleflight },
            { label: 'Circuit Breaker (Fail Open)', desc: 'Trip after 3 OOM errors, never 500 users', val: enableCircuitBreaker, set: setEnableCircuitBreaker },
            { label: 'L1 Stale Fallback', desc: 'Serve local LRU backup while Redis is down', val: enableL1Fallback, set: setEnableL1Fallback },
          ].map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => t.set(!t.val)}
              className={`rounded-xl border p-3.5 text-left transition ${
                t.val ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-slate-800 bg-slate-950/50 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">{t.label}</span>
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${t.val ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-800 text-slate-500'}`}>
                  {t.val ? 'ON' : 'OFF'}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{t.desc}</p>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => runSim()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-amber-500 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Trigger Traffic Burst
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setPolicy('allkeys-lfu');
              setEnableSingleflight(true);
              setEnableCircuitBreaker(true);
              setEnableL1Fallback(true);
              runSim({ policy: 'allkeys-lfu', enableSingleflight: true, enableCircuitBreaker: true, enableL1Fallback: true });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
          >
            <ShieldCheck className="h-4 w-4" /> Enable Full Production Defense
          </button>
        </div>
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-5">
          <div
            className={`flex items-center gap-3 rounded-2xl border p-4 ${
              result.verdict === 'SURVIVED'
                ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                : result.verdict === 'DEGRADED_SAFE'
                  ? 'border-amber-500/40 bg-amber-950/25 text-amber-200'
                  : 'border-rose-500/50 bg-rose-950/30 text-rose-200'
            }`}
          >
            {result.verdict === 'SURVIVED' ? (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-6 w-6 shrink-0 text-rose-400" />
            )}
            <div>
              <div className="text-sm font-bold">Verdict: {result.verdict.replace('_', ' ')}</div>
              <div className="text-xs opacity-90">
                Circuit Breaker: {result.breakerState} • p99 Latency: {result.p99LatencyMs}ms • API 500s: {result.api500Errors}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
              <div className="text-[11px] text-slate-400">PostgreSQL Queries (Pool Max = {result.dbPoolMax})</div>
              <div className={`mt-1 font-mono text-2xl font-bold ${result.dbOverloaded ? 'text-rose-400' : 'text-emerald-400'}`}>
                {result.dbQueries}
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${result.dbOverloaded ? 'bg-rose-500' : 'bg-emerald-500'}`}
                  style={{ width: `${Math.min(100, (result.dbQueries / result.dbPoolMax) * 100)}%` }}
                />
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
              <div className="text-[11px] text-slate-400">Redis OOM Errors</div>
              <div className={`mt-1 font-mono text-2xl font-bold ${result.redisOomErrors > 0 ? 'text-rose-400' : 'text-white'}`}>
                {result.redisOomErrors}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Evicted keys: {result.evictedKeys}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
              <div className="text-[11px] text-slate-400">Coalesced + L1 Rescued</div>
              <div className="mt-1 font-mono text-2xl font-bold text-cyan-300">
                {result.coalescedRequests + result.l1StaleRescues}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Singleflight: {result.coalescedRequests} • L1: {result.l1StaleRescues}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
              <div className="text-[11px] text-slate-400">API HTTP 500 Errors</div>
              <div className={`mt-1 font-mono text-2xl font-bold ${result.api500Errors > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {result.api500Errors}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Redis hits: {result.redisHits}</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Production Solution Code (Matches Your Toggles!)
              </span>
              <div className="flex gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCodeTab('express')}
                  className={`rounded-md px-3 py-1 font-medium ${codeTab === 'express' ? 'bg-[#007acc] text-white' : 'text-slate-400 hover:text-white'}`}
                >
                  Node.js / Express
                </button>
                <button
                  type="button"
                  onClick={() => setCodeTab('redis')}
                  className={`rounded-md px-3 py-1 font-medium ${codeTab === 'redis' ? 'bg-[#007acc] text-white' : 'text-slate-400 hover:text-white'}`}
                >
                  redis.conf
                </button>
                <button
                  type="button"
                  onClick={() => setCodeTab('both')}
                  className={`rounded-md px-3 py-1 font-medium ${codeTab === 'both' ? 'bg-[#007acc] text-white' : 'text-slate-400 hover:text-white'}`}
                >
                  Show Both
                </button>
              </div>
            </div>
            {codeTab === 'express' && (
              <CodeBlock
                code={getRedisExpressCode(result.policy, enableSingleflight, enableCircuitBreaker, enableL1Fallback)}
                language="javascript"
                filename="middleware/resilient-cache.mjs"
              />
            )}
            {codeTab === 'redis' && (
              <CodeBlock
                code={getRedisConfCode(result.policy)}
                language="ini"
                filename="redis.conf.prod"
              />
            )}
            {codeTab === 'both' && (
              <div className="grid gap-4 xl:grid-cols-2">
                <CodeBlock
                  code={getRedisExpressCode(result.policy, enableSingleflight, enableCircuitBreaker, enableL1Fallback)}
                  language="javascript"
                  filename="middleware/resilient-cache.mjs"
                  maxHeight="460px"
                />
                <CodeBlock
                  code={getRedisConfCode(result.policy)}
                  language="ini"
                  filename="redis.conf.prod"
                  maxHeight="460px"
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">Incident Execution Timeline</h3>
            <div className="space-y-2.5">
              {result.timeline.map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-3 text-xs ${
                    item.status === 'error'
                      ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                      : item.status === 'warn'
                        ? 'border-amber-500/40 bg-amber-950/20 text-amber-200'
                        : 'border-emerald-500/30 bg-emerald-950/15 text-emerald-200'
                  }`}
                >
                  <div className="font-semibold">{item.step}</div>
                  <div className="mt-0.5 opacity-90">{item.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BookOpen, CheckCircle2, Gauge, Loader2, Play } from 'lucide-react';
import type { LimiterAlgorithm, RateLimiterResult } from '@/lib/simulations/rate-limiter';
import { CodeBlock } from '@/components/CodeBlock';

const EXPRESS_RATE_LIMITER_CODE: Record<LimiterAlgorithm, string> = {
  'fixed-window': `// ⚠️ Express Fixed Window Middleware — simple, BUT allows 2x burst across boundaries!
export function fixedWindowLimiter({ redis, limit = 5, windowSec = 1 }) {
  return async (req, res, next) => {
    const bucket = Math.floor(Date.now() / (windowSec * 1000));
    const key = \`rl:fw:\${req.user?.id || req.ip}:\${bucket}\`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, windowSec + 1);
    res.set('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
    if (count > limit) {
      res.set('Retry-After', String(windowSec));
      return res.status(429).json({ error: 'Too many requests' });
    }
    next();
  };
}`,
  'sliding-log': `// ✅ Express Sliding Window Log (Atomic Redis Lua — zero boundary burst!)
const LUA = \`
  redis.call('ZREMRANGEBYSCORE', KEYS[1], 0, ARGV[1] - ARGV[2])
  local count = redis.call('ZCARD', KEYS[1])
  if count >= tonumber(ARGV[3]) then
    local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
    return { 0, count, math.max(0, ARGV[2] - (ARGV[1] - tonumber(oldest[2]))) }
  end
  redis.call('ZADD', KEYS[1], ARGV[1], ARGV[4])
  redis.call('PEXPIRE', KEYS[1], ARGV[2])
  return { 1, count + 1, 0 }
\`;

export function slidingWindowLimiter({ redis, limit = 5, windowMs = 1000 }) {
  return async (req, res, next) => {
    const key = \`rl:sw:\${req.user?.id || req.ip}\`;
    const now = Date.now();
    const [allowed, count, retryAfterMs] = await redis.eval(
      LUA, 1, key, now, windowMs, limit, \`\${now}:\${Math.random()}\`,
    );
    res.set('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
    if (Number(allowed) === 0) {
      res.set('Retry-After', String(Math.ceil(retryAfterMs / 1000)));
      return res.status(429).json({ error: 'Too many requests' });
    }
    next();
  };
}`,
  'token-bucket': `// 🏆 Express Token Bucket Middleware (Industry Standard — smooth controlled bursts)
const TOKEN_BUCKET_LUA = \`
  local state = redis.call('HMGET', KEYS[1], 'tokens', 'last')
  local cap, refill = tonumber(ARGV[1]), tonumber(ARGV[2])
  local now = tonumber(ARGV[3])
  local tokens = tonumber(state[1]) or cap
  local last = tonumber(state[2]) or now
  tokens = math.min(cap, tokens + math.max(0, now - last) * (refill / 1000))
  if tokens < 1 then return { 0, tokens } end
  tokens = tokens - 1
  redis.call('HMSET', KEYS[1], 'tokens', tokens, 'last', now)
  redis.call('PEXPIRE', KEYS[1], math.ceil((cap / refill) * 2000))
  return { 1, tokens }
\`;

export function tokenBucketLimiter({ redis, capacity = 5, refillPerSec = 5 }) {
  return async (req, res, next) => {
    const key = \`rl:tb:\${req.user?.id || req.ip}\`;
    try {
      const [allowed] = await redis.eval(TOKEN_BUCKET_LUA, 1, key, capacity, refillPerSec, Date.now());
      if (Number(allowed) === 0) return res.status(429).json({ error: 'Rate limit exceeded' });
      next();
    } catch {
      next(); // Fail open on Redis OOM for general API (fail CLOSED for auth/OTP!)
    }
  };
}`,
};

export default function DistributedLabPage() {
  const [algorithm, setAlgorithm] = useState<LimiterAlgorithm>('fixed-window');
  const [limit, setLimit] = useState(5);
  const [burstPattern, setBurstPattern] = useState<'boundary' | 'steady' | 'spike'>('boundary');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RateLimiterResult | null>(null);

  const runSim = async (overrideAlg?: LimiterAlgorithm) => {
    setLoading(true);
    try {
      const res = await fetch('/api/lab/rate-limiter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          algorithm: overrideAlg ?? algorithm,
          limit,
          windowMs: 1000,
          burstPattern,
        }),
      });
      setResult((await res.json()) as RateLimiterResult);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-indigo-300">
            Distributed Systems Lab
          </span>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold text-white sm:text-3xl">
            <Gauge className="h-6 w-6 text-indigo-400" />
            Rate Limiter Boundary-Burst Visualizer
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Proves why Fixed Window silently allows 2× the configured rate across minute/second boundaries vs Sliding Log & Token Bucket.
          </p>
        </div>
        <Link
          href="/docs/06-distributed-systems-and-reliability"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
        >
          <BookOpen className="h-3.5 w-3.5" /> Read Distributed Guide
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5 space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              { id: 'fixed-window', label: 'Fixed Window', desc: 'Simple INCR+EXPIRE — vulnerable to 2× edge burst!' },
              { id: 'sliding-log', label: 'Sliding Window Log', desc: 'Exact trailing window (Redis ZSET) — higher RAM' },
              { id: 'token-bucket', label: 'Token Bucket', desc: 'Industry standard (Stripe/AWS) — smooth controlled bursts' },
            ] as const
          ).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAlgorithm(a.id)}
              className={`rounded-xl border p-3.5 text-left transition ${
                algorithm === a.id ? 'border-indigo-500 bg-indigo-500/10' : 'border-slate-800 bg-slate-950/50 hover:border-slate-600'
              }`}
            >
              <div className="text-xs font-bold text-white">{a.label}</div>
              <p className="mt-1 text-[11px] text-slate-400">{a.desc}</p>
            </button>
          ))}
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Limit per 1000ms Window</span>
              <span className="font-mono text-cyan-300">{limit} req/s</span>
            </div>
            <input
              type="range"
              min={3}
              max={10}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-400"
            />
          </label>
          <div className="flex items-end gap-2">
            {(['boundary', 'steady', 'spike'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setBurstPattern(p)}
                className={`flex-1 rounded-lg border px-2 py-2 text-xs font-medium capitalize transition ${
                  burstPattern === p ? 'border-cyan-500 bg-cyan-500/15 text-cyan-200' : 'border-slate-800 bg-slate-950/60 text-slate-400'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => runSim()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Run Traffic Pattern
          </button>
          <button
            type="button"
            onClick={() => {
              setAlgorithm('sliding-log');
              runSim('sliding-log');
            }}
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
          >
            Compare with Sliding Window Log
          </button>
        </div>
      </div>

      {result && (
        <div className="space-y-4">
          <div
            className={`flex items-center gap-3 rounded-2xl border p-4 ${
              result.boundaryBurstBug
                ? 'border-rose-500/50 bg-rose-950/30 text-rose-200'
                : 'border-emerald-500/40 bg-emerald-950/20 text-emerald-200'
            }`}
          >
            {result.boundaryBurstBug ? (
              <AlertTriangle className="h-6 w-6 shrink-0 text-rose-400" />
            ) : (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
            )}
            <div className="text-xs sm:text-sm">
              {result.boundaryBurstBug ? (
                <strong>
                  2× BOUNDARY BURST BUG! Allowed {result.allowed} requests inside ~200ms despite a {result.limit} req/s limit!
                </strong>
              ) : (
                <strong>
                  Enforced cleanly: {result.allowed} allowed, {result.blocked} blocked (limit = {result.limit} req/s).
                </strong>
              )}
            </div>
          </div>

          <CodeBlock
            code={EXPRESS_RATE_LIMITER_CODE[result.algorithm]}
            language="javascript"
            filename={`middleware/rate-limit-${result.algorithm}.mjs`}
          />

          <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">Request Decision Timeline</h3>
            <div className="space-y-1.5">
              {result.timeline.map((item, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 font-mono text-xs ${
                    item.allowed
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  <span>t = {item.tMs}ms</span>
                  <span className="truncate px-3 text-[11px] opacity-90">{item.reason}</span>
                  <span className="font-bold">{item.allowed ? '200 OK' : '429 LIMIT'}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

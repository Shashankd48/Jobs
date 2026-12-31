'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertOctagon, BookOpen, CheckCircle2, DatabaseZap, Loader2, Play } from 'lucide-react';
import type { RaceSimulationResult, RaceStrategy } from '@/lib/simulations/race-condition';
import { CodeBlock } from '@/components/CodeBlock';

type CodeTab = 'express' | 'sql' | 'both';

const STRATEGIES: Array<{ id: RaceStrategy; label: string; badge: string; desc: string }> = [
  { id: 'naive', label: 'Naive Read-Then-Write', badge: 'BROKEN', desc: 'Classic TOCTOU check-then-act bug' },
  { id: 'pessimistic', label: 'Pessimistic (FOR UPDATE)', badge: 'SAFE', desc: 'Serializes access via row lock' },
  { id: 'optimistic', label: 'Optimistic Lock (CAS)', badge: 'CONFLICTS', desc: 'Version check + retry w/ jitter' },
  { id: 'atomic-idempotent', label: 'Atomic UPDATE + IdemKey', badge: 'BEST', desc: 'Single statement + UNIQUE key' },
];

export default function RaceConditionLabPage() {
  const [strategy, setStrategy] = useState<RaceStrategy>('naive');
  const [initialStock, setInitialStock] = useState(1);
  const [concurrentBuyers, setConcurrentBuyers] = useState(30);
  const [duplicateRetries, setDuplicateRetries] = useState(4);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RaceSimulationResult | null>(null);
  const [history, setHistory] = useState<RaceSimulationResult[]>([]);
  const [codeTab, setCodeTab] = useState<CodeTab>('both');

  const runSim = async (overrideStrategy?: RaceStrategy) => {
    const active = overrideStrategy ?? strategy;
    setLoading(true);
    try {
      const res = await fetch('/api/lab/race-condition', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategy: active,
          initialStock,
          concurrentBuyers,
          duplicateRetries,
        }),
      });
      const data = (await res.json()) as RaceSimulationResult;
      setResult(data);
      setHistory((prev) => [data, ...prev].slice(0, 6));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-rose-300">
            Recent Interview Q1 • Live Concurrency Lab
          </span>
          <h1 className="mt-2 flex items-center gap-2.5 text-2xl font-bold text-white sm:text-3xl">
            <DatabaseZap className="h-6 w-6 text-rose-400" />
            Race Condition Simulator (Stock = {initialStock})
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Fires real concurrent async requests inside Node.js to prove why naive checks oversell and how DB guarantees prevent double-booking.
          </p>
        </div>
        <Link
          href="/docs/01-concurrency-and-race-conditions"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
        >
          <BookOpen className="h-3.5 w-3.5" /> Read Full Case Study
        </Link>
      </div>

      {/* Controls */}
      <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STRATEGIES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStrategy(s.id)}
              className={`rounded-xl border p-3.5 text-left transition ${
                strategy === s.id
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-slate-800 bg-slate-950/50 hover:border-slate-600'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white">{s.label}</span>
                <span
                  className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                    s.badge === 'BROKEN'
                      ? 'bg-rose-500/20 text-rose-300'
                      : s.badge === 'BEST'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/20 text-amber-300'
                  }`}
                >
                  {s.badge}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-400">{s.desc}</p>
            </button>
          ))}
        </div>

        <div className="mt-5 grid gap-5 md:grid-cols-3">
          <label className="text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Initial Stock</span>
              <span className="font-mono text-cyan-300">{initialStock}</span>
            </div>
            <input
              type="range"
              min={1}
              max={5}
              value={initialStock}
              onChange={(e) => setInitialStock(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400"
            />
          </label>
          <label className="text-xs text-slate-300">
            <div className="flex justify-between">
              <span>Concurrent Buyers</span>
              <span className="font-mono text-cyan-300">{concurrentBuyers}</span>
            </div>
            <input
              type="range"
              min={5}
              max={60}
              step={5}
              value={concurrentBuyers}
              onChange={(e) => setConcurrentBuyers(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400"
            />
          </label>
          <label className="text-xs text-slate-300">
            <div className="flex justify-between">
              <span>User #1 Duplicate Retries (4G)</span>
              <span className="font-mono text-cyan-300">{duplicateRetries}x</span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              value={duplicateRetries}
              onChange={(e) => setDuplicateRetries(Number(e.target.value))}
              className="mt-2 w-full accent-cyan-400"
            />
          </label>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={() => runSim()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Fire {concurrentBuyers + duplicateRetries} Concurrent Requests
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setStrategy('atomic-idempotent');
              runSim('atomic-idempotent');
            }}
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
          >
            Quick Compare: Production Gold Standard
          </button>
        </div>
      </div>

      {/* Results */}
      {result && (
        <div className="space-y-5">
          <div
            className={`flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${
              result.verdict === 'SAFE'
                ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                : 'border-rose-500/50 bg-rose-950/30 text-rose-200'
            }`}
          >
            {result.verdict === 'SAFE' ? (
              <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-400" />
            ) : (
              <AlertOctagon className="h-6 w-6 shrink-0 text-rose-400" />
            )}
            <div className="flex-1">
              <div className="text-sm font-bold">
                {result.verdict === 'SAFE'
                  ? `SAFE — Sold ${result.ordersCreated}/${result.initialStock} (Zero Overselling!)`
                  : `CRITICAL OVERSELL BUG — Sold ${result.ordersCreated} orders for only ${result.initialStock} item(s)!`}
              </div>
              <p className="mt-0.5 text-xs opacity-90">{result.explanation}</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { label: 'Orders Created', val: `${result.ordersCreated} / ${result.initialStock}`, bad: result.oversoldCount > 0 },
              { label: 'Oversold Units', val: String(result.oversoldCount), bad: result.oversoldCount > 0 },
              { label: 'Final Stock', val: String(result.finalStock), bad: result.finalStock < 0 },
              { label: 'Lock/CAS Conflicts', val: String(result.lockConflicts), bad: false },
              { label: 'Deduped Retries', val: String(result.dedupedCount), bad: false },
            ].map((m) => (
              <div key={m.label} className="rounded-xl border border-slate-800 bg-[#0f1623] p-3.5">
                <div className="text-[11px] text-slate-400">{m.label}</div>
                <div className={`mt-1 font-mono text-xl font-bold ${m.bad ? 'text-rose-400' : 'text-white'}`}>
                  {m.val}
                </div>
              </div>
            ))}
          </div>

          {/* Solution Code Switcher: Node.js/Express + PostgreSQL SQL */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Solution Code — {result.strategy}
              </span>
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
                {(
                  [
                    { id: 'express', label: 'Node.js / Express' },
                    { id: 'sql', label: 'PostgreSQL SQL' },
                    { id: 'both', label: 'Show Both' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCodeTab(t.id)}
                    className={`rounded-md px-3 py-1 font-medium transition ${
                      codeTab === t.id
                        ? 'bg-[#007acc] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {codeTab === 'express' && (
              <CodeBlock
                code={result.expressSnippet}
                language="javascript"
                filename={`routes/buy-${result.strategy}.mjs`}
              />
            )}
            {codeTab === 'sql' && (
              <CodeBlock
                code={result.sqlSnippet}
                language="sql"
                filename={`sql/${result.strategy}.sql`}
              />
            )}
            {codeTab === 'both' && (
              <div className="grid gap-4 xl:grid-cols-2">
                <CodeBlock
                  code={result.expressSnippet}
                  language="javascript"
                  filename={`routes/buy-${result.strategy}.mjs`}
                  maxHeight="460px"
                />
                <CodeBlock
                  code={result.sqlSnippet}
                  language="sql"
                  filename={`sql/${result.strategy}.sql`}
                  maxHeight="460px"
                />
              </div>
            )}
          </div>

          {/* Per-Request Grid */}
          <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5">
            <h3 className="mb-3 text-sm font-semibold text-white">
              Individual Request Outcomes ({result.totalRequests} requests in {result.elapsedMs}ms)
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-6">
              {result.events.map((ev) => {
                const cls =
                  ev.outcome === 'PURCHASED'
                    ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
                    : ev.outcome === 'OVERSELL'
                      ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                      : ev.outcome === 'DEDUPED'
                        ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200'
                        : ev.outcome === 'CONFLICT_RETRY_EXHAUSTED'
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400';
                return (
                  <div
                    key={ev.seq}
                    title={ev.note}
                    className={`rounded-lg border p-2 text-[10.5px] ${cls}`}
                  >
                    <div className="flex justify-between font-mono font-semibold">
                      <span>{ev.userId}</span>
                      <span>{ev.latencyMs}ms</span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] opacity-90">{ev.outcome}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Run History Comparison */}
      {history.length > 0 && (
        <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Recent Run Comparison</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="py-2 pr-4">Strategy</th>
                  <th className="py-2 pr-4">Sold / Stock</th>
                  <th className="py-2 pr-4">Oversold</th>
                  <th className="py-2 pr-4">Conflicts</th>
                  <th className="py-2 pr-4">Deduped</th>
                  <th className="py-2">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-slate-200">
                {history.map((h, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-4">{h.strategy}</td>
                    <td className="py-2 pr-4">{h.ordersCreated}/{h.initialStock}</td>
                    <td className={`py-2 pr-4 ${h.oversoldCount > 0 ? 'text-rose-400 font-bold' : ''}`}>
                      {h.oversoldCount}
                    </td>
                    <td className="py-2 pr-4">{h.lockConflicts}</td>
                    <td className="py-2 pr-4 text-cyan-300">{h.dedupedCount}</td>
                    <td className={`py-2 font-sans font-semibold ${h.verdict === 'SAFE' ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {h.verdict}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

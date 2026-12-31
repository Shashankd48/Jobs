'use client';

import React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Circle,
  Code2,
  DatabaseZap,
  Flame,
  RotateCcw,
  ServerCrash,
  Sparkles,
} from 'lucide-react';
import type { DocMeta } from '@/lib/docs';
import { SPRINT_TASKS } from '@/lib/study-plan';
import { SCENARIO_CARDS } from '@/lib/scenarios-data';
import { useProgress } from '@/components/ProgressContext';

const PHASES = [
  'Phase 1: Outages & Runtime',
  'Phase 2: Data, Distributed & AWS',
  'Phase 3: DevOps, Security & AI-First',
  'Phase 4: Architecture & Mock Defense',
] as const;

export function DashboardClient({ docs, vaultCount }: { docs: DocMeta[]; vaultCount: number }) {
  const { masteredDocs, completedTasks, scenarioGrades, toggleTaskCompleted, resetAllProgress, hydrated } =
    useProgress();

  const nailedCount = Object.values(scenarioGrades).filter((g) => g === 'nailed').length;
  const shakyCount = Object.values(scenarioGrades).filter((g) => g === 'shaky' || g === 'again').length;

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-indigo-500/25 bg-gradient-to-br from-indigo-950/60 via-slate-900/90 to-cyan-950/40 p-6 sm:p-8">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            7 Years Experience • Senior / Lead Backend • Node.js + AWS + AI-First
          </div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Senior Backend & AI-First Command Center
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
            Company-agnostic prep workbench calibrated for 7-YoE interviews — covering real production
            outages (stock=1 race conditions, Redis OOM, Nginx down), distributed trade-offs, AWS
            resilience, DevOps, system design, and production RAG/Agents with runnable code and infra.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              href="/labs/race-condition"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
            >
              Launch Live Labs <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/scenarios"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-white"
            >
              Practice {SCENARIO_CARDS.length} Scenario Cards
            </Link>
            <Link
              href="/notes"
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
            >
              Interactive Notes (11 Chapters • 110+ Q&As)
            </Link>
            <Link
              href="/code-vault"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-cyan-500/50 hover:text-white"
            >
              <Code2 className="h-4 w-4 text-cyan-400" />
              Browse {vaultCount} Infra & Lab Files
            </Link>
          </div>
        </div>
      </section>

      {/* Metrics */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
          <div className="text-xs font-medium text-slate-400">Guides Mastered</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white">
              {hydrated ? masteredDocs.length : 0}
            </span>
            <span className="text-sm text-slate-500">/ {docs.length}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
          <div className="text-xs font-medium text-slate-400">Roadmap Tasks</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-cyan-300">
              {hydrated ? completedTasks.length : 0}
            </span>
            <span className="text-sm text-slate-500">/ {SPRINT_TASKS.length}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
          <div className="text-xs font-medium text-slate-400">Scenarios Nailed</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-400">{hydrated ? nailedCount : 0}</span>
            <span className="text-sm text-slate-500">/ {SCENARIO_CARDS.length}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
          <div className="text-xs font-medium text-slate-400">Needs Re-Drill</div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-400">{hydrated ? shakyCount : 0}</span>
            <span className="text-sm text-slate-500">cards flagged</span>
          </div>
        </div>
      </section>

      {/* The 3 Exact Asked Questions + AI-First Lab */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">High-Priority Interactive War Rooms</h2>
          <Link href="/labs" className="text-xs font-medium text-cyan-400 hover:underline">
            View all labs →
          </Link>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[
            {
              href: '/labs/race-condition',
              tag: 'Asked in Recent Interview',
              title: 'Race Condition: Stock = 1 & Ticket Booking',
              desc: 'Fire up to 80 concurrent buyers + duplicate retries at 1 unit. Compare Naive oversell, FOR UPDATE, Optimistic CAS, and Atomic UPDATE + Idempotency Key.',
              icon: DatabaseZap,
              accent: 'border-rose-500/30 hover:border-rose-400/60',
              iconBg: 'bg-rose-500/15 text-rose-300',
            },
            {
              href: '/labs/redis-oom',
              tag: 'Asked in Recent Interview',
              title: 'Redis OOM & Cache Stampede Simulator',
              desc: 'Fill Redis to 100% RAM, switch noeviction vs allkeys-lru/lfu, toggle Singleflight + L1 Fallback + Circuit Breaker and watch DB QPS survive or meltdown.',
              icon: Flame,
              accent: 'border-amber-500/30 hover:border-amber-400/60',
              iconBg: 'bg-amber-500/15 text-amber-300',
            },
            {
              href: '/labs/nginx-incident',
              tag: 'Asked in Recent Interview',
              title: 'Nginx Down: Production Incident War Room',
              desc: 'Interactive step-by-step triage drill across 3 real outage tickets (dead daemon, inode exhaustion, Node keepAliveTimeout 502s).',
              icon: ServerCrash,
              accent: 'border-cyan-500/30 hover:border-cyan-400/60',
              iconBg: 'bg-cyan-500/15 text-cyan-300',
            },
            {
              href: '/labs/ai-rag',
              tag: '7-YoE AI-First Core',
              title: 'Hybrid RAG, ACL Filter & Guardrail Lab',
              desc: 'Test BM25 vs Cosine vs Hybrid RRF retrieval, verify tenant/role pre-filtering, hit the semantic cache, and trigger prompt-injection defense!',
              icon: Bot,
              accent: 'border-fuchsia-500/30 hover:border-fuchsia-400/60',
              iconBg: 'bg-fuchsia-500/15 text-fuchsia-300',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className={`group rounded-2xl border bg-[#0f1623] p-5 transition ${card.accent}`}
              >
                <div className="flex items-start gap-3.5">
                  <div className={`rounded-xl p-2.5 ${card.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">
                      {card.tag}
                    </span>
                    <h3 className="mt-0.5 text-base font-semibold text-white group-hover:text-cyan-200">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.desc}</p>
                  </div>
                  <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4-Phase Mastery Checklist */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1623] p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <Activity className="h-5 w-5 text-indigo-400" />
              7-YoE Senior Backend Mastery Checklist
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Reusable for any Senior / Lead Backend loop. Progress saves automatically in your browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset all local progress checkboxes and flashcard grades?')) {
                resetAllProgress();
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Progress
          </button>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {PHASES.map((phase) => {
            const items = SPRINT_TASKS.filter((t) => t.phase === phase);
            const doneCount = items.filter((t) => completedTasks.includes(t.id)).length;
            return (
              <div key={phase} className="rounded-xl border border-slate-800/90 bg-slate-950/40 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{phase}</span>
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                    {hydrated ? doneCount : 0}/{items.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {items.map((task) => {
                    const checked = hydrated && completedTasks.includes(task.id);
                    return (
                      <div
                        key={task.id}
                        className="flex items-start gap-2.5 rounded-lg p-1.5 transition hover:bg-slate-800/50"
                      >
                        <button
                          type="button"
                          onClick={() => toggleTaskCompleted(task.id)}
                          aria-label={`Mark "${task.title}" done`}
                          className="mt-0.5 shrink-0 text-slate-500 hover:text-emerald-400"
                        >
                          {checked ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4" />
                          )}
                        </button>
                        <Link
                          href={task.href}
                          className={`flex-1 text-xs leading-snug ${
                            checked ? 'text-slate-500 line-through' : 'text-slate-200 hover:text-cyan-300'
                          }`}
                        >
                          {task.title}
                        </Link>
                        <span className="shrink-0 rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {task.duration}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

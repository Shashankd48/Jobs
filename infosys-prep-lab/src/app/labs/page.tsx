import Link from 'next/link';
import { ArrowRight, Bot, DatabaseZap, Flame, Gauge, ServerCrash, Terminal } from 'lucide-react';

const LABS = [
  {
    href: '/labs/race-condition',
    badge: 'RECENT Q1',
    title: 'Race Condition Simulator (Stock = 1)',
    desc: 'Fires 2–80 real concurrent async requests + duplicate network retries against Naive, Pessimistic FOR UPDATE, Optimistic CAS, and Atomic Conditional UPDATE + Idempotency Key.',
    icon: DatabaseZap,
    color: 'text-rose-300 bg-rose-500/15 border-rose-500/30',
  },
  {
    href: '/labs/redis-oom',
    badge: 'RECENT Q2',
    title: 'Redis OOM & Cache Stampede Simulator',
    desc: 'Push Redis memory to 100%, switch eviction policies (noeviction / allkeys-lru / allkeys-lfu), and toggle Singleflight + L1 Fallback + Circuit Breaker.',
    icon: Flame,
    color: 'text-amber-300 bg-amber-500/15 border-amber-500/30',
  },
  {
    href: '/labs/nginx-incident',
    badge: 'RECENT Q3',
    title: 'Nginx Down: Incident War Room',
    desc: 'Step through 3 realistic production dashboard outages by picking the right Linux commands, diagnosing exact failure modes, and restoring safely with zero downtime.',
    icon: ServerCrash,
    color: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
  },
  {
    href: '/labs/distributed',
    badge: 'SYSTEM DESIGN',
    title: 'Rate Limiter Boundary-Burst Lab',
    desc: 'See the exact 2× boundary-burst bug in Fixed Window versus Sliding Window Log and Token Bucket on an interactive request timeline.',
    icon: Gauge,
    color: 'text-indigo-300 bg-indigo-500/15 border-indigo-500/30',
  },
  {
    href: '/labs/ai-rag',
    badge: 'AI-FIRST',
    title: 'Hybrid RAG, ACL Filter & Guardrails Lab',
    desc: 'Compare BM25 vs Cosine vs Hybrid RRF fusion, test tenant/role pre-filtering, inspect semantic cache hits ($0!), and trigger prompt-injection blocking.',
    icon: Bot,
    color: 'text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-500/30',
  },
];

export default function LabsIndexPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">Interactive Edge-Case Labs</h1>
        <p className="mt-1 text-sm text-slate-400">
          Every simulator runs real server-side Node.js logic via App Router API routes — click, break things, and see why production fixes work.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {LABS.map((lab) => {
          const Icon = lab.icon;
          return (
            <Link
              key={lab.href}
              href={lab.href}
              className="group flex flex-col rounded-2xl border border-slate-800 bg-[#0f1623] p-5 transition hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-3">
                <div className={`rounded-xl border p-2.5 ${lab.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-[10.5px] font-bold tracking-wider text-slate-300">
                  {lab.badge}
                </span>
              </div>
              <h2 className="mt-3 text-lg font-semibold text-white group-hover:text-cyan-200">
                {lab.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{lab.desc}</p>
              <div className="mt-auto flex items-center gap-1 pt-4 text-xs font-semibold text-cyan-400">
                Open Lab <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-950/15 p-5 text-sm">
        <div className="flex items-center gap-2 font-semibold text-emerald-300">
          <Terminal className="h-4 w-4" /> Prefer running directly in your terminal (or with real Postgres/Redis/Nginx)?
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-300">
          Run all 6 standalone Node.js concurrency & AI labs with <code className="rounded bg-slate-900 px-1.5 py-0.5 text-cyan-300">npm run lab:all</code>,
          or spin up real Postgres 16 + Redis 7 (capped at 16MB <code className="text-amber-300">noeviction</code>!) + Nginx with{' '}
          <code className="rounded bg-slate-900 px-1.5 py-0.5 text-cyan-300">docker compose -f docker-compose.lab.yml up -d</code>.
        </p>
      </div>
    </div>
  );
}

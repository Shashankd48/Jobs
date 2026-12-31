import Link from 'next/link';
import {
  ArrowRight,
  Bot,
  Braces,
  CloudCog,
  Code2,
  Database,
  FlaskConical,
  HelpCircle,
  ListChecks,
  Network,
  Server,
} from 'lucide-react';
import { getAllVaultFiles } from '@/lib/code-vault';
import { SITE_CATEGORIES } from '@/lib/categories';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'backend-architecture': Server,
  databases: Database,
  'system-design': Network,
  devops: CloudCog,
  'ai-and-code': Bot,
  'dsa-and-coding': Braces,
};

export default function HomePage() {
  const vault = getAllVaultFiles();

  return (
    <div className="max-w-5xl space-y-10">
      {/* Calm, Clear Header */}
      <header className="border-b border-slate-800 pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Senior Backend & AI-First Engineering • 7 Years Experience
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Backend Engineering Documentation
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-400">
          Choose a category below to open its full list of topics, detailed study notes, diagrams, edge cases, and code examples.{' '}
          <Link href="/docs/21-gap-analysis-and-missing-topics" className="text-cyan-400 underline underline-offset-2 hover:text-cyan-300">
            See 7-YoE Gap Analysis &amp; Focus Priorities →
          </Link>
        </p>
      </header>

      {/* Main Category Grid — Simple, Clear Entry Points */}
      <section>
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Browse by Category
        </h2>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {/* Featured Full-Width Card: Top 30 Most Asked Questions */}
          <Link
            href="/faq"
            className="group flex flex-col justify-between gap-4 rounded-xl border border-cyan-500/35 bg-[#0d1524] p-6 transition hover:border-cyan-400/70 hover:bg-[#101a2d] md:col-span-2 lg:col-span-3 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-4">
              <div className="rounded-lg bg-cyan-500/15 p-2.5 text-cyan-300">
                <HelpCircle className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white group-hover:text-cyan-200">
                  Top 30 Most Asked Questions
                </h3>
                <p className="mt-1 max-w-2xl text-[13.5px] leading-relaxed text-slate-400">
                  The highest-frequency backend interview questions — each with a plain-English answer, diagram, code example, and edge cases.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-xs font-semibold text-cyan-300">
              <span>30 questions</span>
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </div>
          </Link>

          {/* Cards 2–6: Core Categories */}
          {SITE_CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.slug] || Server;
            return (
              <Link
                key={cat.slug}
                href={`/topics/${cat.slug}`}
                className={`group flex flex-col rounded-xl border bg-[#0d1320] p-6 transition hover:bg-[#11192a] ${cat.color}`}
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-lg bg-slate-800/90 p-2.5 text-slate-200">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-xs text-slate-400">{cat.topics.length} topics</span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-white group-hover:text-cyan-200">
                  {cat.shortTitle}
                </h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">
                  {cat.description}
                </p>
                <div className="mt-auto flex items-center gap-1 pt-5 text-xs font-semibold text-slate-200 group-hover:text-white">
                  View Topic List <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Practical Reference Tools */}
      <section className="border-t border-slate-800 pt-8">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Code, Practice & Reference
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href="/code-vault"
            className="group rounded-xl border border-slate-800 bg-[#0d1320] p-5 transition hover:border-slate-600"
          >
            <Code2 className="h-5 w-5 text-sky-400" />
            <h3 className="mt-3 text-sm font-semibold text-white group-hover:text-cyan-200">
              Code Examples ({vault.length} files)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              VS Code browser view for Node.js, Express, SQL, Redis Lua, Nginx, Terraform, Docker & K8s.
            </p>
          </Link>
          <Link
            href="/scenarios"
            className="group rounded-xl border border-slate-800 bg-[#0d1320] p-5 transition hover:border-slate-600"
          >
            <ListChecks className="h-5 w-5 text-emerald-400" />
            <h3 className="mt-3 text-sm font-semibold text-white group-hover:text-cyan-200">
              All 84 Interview Q&As
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Searchable written Q&A bank with common mistakes, production answers, and edge cases.
            </p>
          </Link>
          <Link
            href="/labs"
            className="group rounded-xl border border-slate-800 bg-[#0d1320] p-5 transition hover:border-slate-600"
          >
            <FlaskConical className="h-5 w-5 text-indigo-400" />
            <h3 className="mt-3 text-sm font-semibold text-white group-hover:text-cyan-200">
              Live Simulators (5)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Try race conditions, Redis OOM, Nginx outages, rate limiting, and RAG guardrails live.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}

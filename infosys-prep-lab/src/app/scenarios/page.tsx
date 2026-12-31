'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { SCENARIO_CARDS, SCENARIO_CATEGORIES, type ScenarioCategory } from '@/lib/scenarios-data';

export default function ScenariosReferencePage() {
  const [category, setCategory] = useState<ScenarioCategory | 'All'>('All');
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({});

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SCENARIO_CARDS.filter((c) => {
      const catOk = category === 'All' || c.category === category;
      const qOk =
        !q ||
        c.question.toLowerCase().includes(q) ||
        c.seniorAnswer.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [category, query]);

  const allOpen = filtered.length > 0 && filtered.every((c) => openIds[c.id]);

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    if (!allOpen) filtered.forEach((c) => { next[c.id] = true; });
    setOpenIds(next);
  };

  return (
    <div className="max-w-4xl space-y-7">
      <header className="border-b border-slate-800 pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">Interview Q&A Reference</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
          {SCENARIO_CARDS.length} real-world senior backend scenario questions organized by topic. Every answer covers the common mistake to avoid, the proper production solution, edge cases, and likely follow-up questions.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search race condition, OOM, JWT, RAG..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none focus:border-slate-500"
            />
          </div>
          <button
            type="button"
            onClick={toggleAll}
            className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
          >
            {allOpen ? 'Collapse All Answers' : 'Expand All Answers'}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {(['All', ...SCENARIO_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                category === cat
                  ? 'border-slate-500 bg-slate-800 text-white'
                  : 'border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      <div className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]">
        {filtered.map((card, i) => {
          const isOpen = Boolean(openIds[card.id]);
          return (
            <article key={card.id}>
              <button
                type="button"
                onClick={() => setOpenIds((p) => ({ ...p, [card.id]: !p[card.id] }))}
                className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-800/40"
              >
                {isOpen ? (
                  <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                ) : (
                  <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-slate-500">
                    Q{i + 1} • {card.category}
                  </div>
                  <h2 className="mt-0.5 text-[15px] font-semibold leading-snug text-white">
                    {card.question}
                  </h2>
                </div>
              </button>

              {isOpen && (
                <div className="space-y-4 border-t border-slate-800/80 bg-[#0a0f18] px-12 py-5 text-[14px] leading-relaxed text-slate-300">
                  <div>
                    <strong className="text-slate-100">Answer: </strong>
                    {card.seniorAnswer}
                  </div>
                  <div className="text-[13.5px] text-slate-400">
                    <strong className="text-rose-300">Common Mistake: </strong>
                    {card.juniorTrap}
                  </div>
                  <div>
                    <strong className="text-amber-300">Important Edge Cases:</strong>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13.5px] text-slate-300">
                      {card.edgeCases.map((ec, idx) => (
                        <li key={idx}>{ec}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
                    <span>
                      <strong className="text-slate-200">Follow-up:</strong> {card.followUp}
                    </span>
                    <Link
                      href={`/docs/${card.docSlug}`}
                      className="text-cyan-400 hover:underline"
                    >
                      Read full guide →
                    </Link>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

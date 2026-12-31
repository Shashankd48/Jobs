'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import { FAQ_TOPICS, TOP_30_FAQ, type FaqTopic } from '@/lib/top30-faq';
import { FigureBlock } from '@/components/FigureBlock';
import { MermaidDiagram } from '@/components/MermaidDiagram';
import { CodeBlock } from '@/components/CodeBlock';

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="font-semibold text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return (
            <code
              key={i}
              className="rounded border border-slate-700/80 bg-slate-800/80 px-1.5 py-0.5 font-mono text-[0.86em] text-cyan-300"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <React.Fragment key={i}>{part}</React.Fragment>;
      })}
    </>
  );
}

export default function Top30FaqPage() {
  const [topic, setTopic] = useState<FaqTopic | 'All'>('All');
  const [query, setQuery] = useState('');
  const [openIds, setOpenIds] = useState<Record<string, boolean>>({
    'q01-event-loop': true,
    'q03-race-condition-stock': true,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOP_30_FAQ.filter((item) => {
      const topicOk = topic === 'All' || item.topic === topic;
      const qOk =
        !q ||
        item.question.toLowerCase().includes(q) ||
        item.shortAnswer.toLowerCase().includes(q) ||
        item.explanation.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q);
      return topicOk && qOk;
    });
  }, [topic, query]);

  const allOpen = filtered.length > 0 && filtered.every((f) => openIds[f.id]);

  const toggleAll = () => {
    const next: Record<string, boolean> = {};
    if (!allOpen) filtered.forEach((f) => { next[f.id] = true; });
    setOpenIds(next);
  };

  const jumpTo = (id: string) => {
    setOpenIds((p) => ({ ...p, [id]: true }));
    requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_240px]">
      <div className="min-w-0 max-w-[78ch] space-y-7">
        <header className="border-b border-slate-800 pb-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Frequently Asked Questions • 7 YoE Backend & AI-First
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-white">
            Top 30 Most Asked Backend Interview Questions
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
            Every question includes a plain-English answer, a visual diagram (architecture image or live Mermaid flowchart), production edge cases, and code/SQL examples where helpful.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search event loop, Redis, 502, Outbox, RAG..."
                className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none focus:border-slate-500"
              />
            </div>
            <button
              type="button"
              onClick={toggleAll}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              {allOpen ? 'Collapse All 30' : 'Expand All Matching'}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {(['All', ...FAQ_TOPICS] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                  topic === t
                    ? 'border-slate-500 bg-slate-800 text-white'
                    : 'border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </header>

        <div className="space-y-4">
          {filtered.map((item) => {
            const isOpen = Boolean(openIds[item.id]);
            return (
              <article
                key={item.id}
                id={item.id}
                className="scroll-mt-8 overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]"
              >
                <button
                  type="button"
                  onClick={() => setOpenIds((p) => ({ ...p, [item.id]: !p[item.id] }))}
                  className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-800/40"
                >
                  {isOpen ? (
                    <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-500" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span className="font-mono font-semibold text-cyan-400">
                        Q{String(item.num).padStart(2, '0')}
                      </span>
                      <span>•</span>
                      <span>{item.topic}</span>
                    </div>
                    <h2 className="mt-1 text-[16px] font-semibold leading-snug text-white">
                      <RichText text={item.question} />
                    </h2>
                  </div>
                </button>

                {isOpen && (
                  <div className="space-y-5 border-t border-slate-800/90 bg-[#0a0f18] px-5 py-6 text-[14.5px] leading-relaxed text-slate-300 sm:px-7">
                    {/* Short Answer */}
                    <div className="rounded-lg border-l-2 border-cyan-500 bg-slate-900/60 px-4 py-3 text-[14.5px] text-slate-100">
                      <strong className="text-cyan-300">Short Answer: </strong>
                      <RichText text={item.shortAnswer} />
                    </div>

                    {/* Easy Language Explanation */}
                    <div>
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Easy Explanation
                      </h3>
                      <p className="text-[14.5px] leading-[1.82] text-slate-300">
                        <RichText text={item.explanation} />
                      </p>
                    </div>

                    {/* Visual Diagram (Generated Image OR Live Mermaid SVG) */}
                    {item.diagram && <FigureBlock diagram={item.diagram} />}
                    {item.mermaid && (
                      <div>
                        <MermaidDiagram chart={item.mermaid} />
                        {item.mermaidCaption && (
                          <p className="-mt-2 px-1 text-xs text-slate-400">
                            <strong className="text-slate-300">Diagram note: </strong>
                            {item.mermaidCaption}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Optional Compact Code Example */}
                    {item.code && (
                      <CodeBlock
                        code={item.code.snippet}
                        language={item.code.lang}
                        filename={item.code.filename}
                      />
                    )}

                    {/* Edge Cases */}
                    <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                        Production Edge Cases to Mention
                      </h3>
                      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-slate-200">
                        {item.edgeCases.map((ec, i) => (
                          <li key={i}>
                            <RichText text={ec} />
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="pt-1 text-xs">
                      <Link href={item.guideHref} className="text-cyan-400 hover:underline">
                        Read full chapter / guide →
                      </Link>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>

      {/* Sticky Right Question Jump Index */}
      <aside className="hidden xl:block">
        <div className="sticky top-8 border-l border-slate-800 pl-4">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Jump to Question
          </div>
          <nav className="max-h-[82vh] space-y-1.5 overflow-y-auto pr-1 text-[11.5px]">
            {filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpTo(item.id)}
                className="flex w-full items-start gap-1.5 text-left leading-snug text-slate-400 transition hover:text-white"
              >
                <span className="shrink-0 font-mono text-slate-500">
                  {String(item.num).padStart(2, '0')}
                </span>
                <span className="line-clamp-1">{item.question.replace(/`/g, '')}</span>
              </button>
            ))}
          </nav>
        </div>
      </aside>
    </div>
  );
}

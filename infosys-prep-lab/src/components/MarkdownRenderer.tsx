'use client';

import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { CodeBlock } from './CodeBlock';
import { MermaidDiagram } from './MermaidDiagram';

function headingSlug(children: React.ReactNode): string {
  const text = React.Children.toArray(children)
    .map((c) => (typeof c === 'string' || typeof c === 'number' ? String(c) : ''))
    .join('');
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function MarkdownRenderer({
  content,
  flashcards = [],
}: {
  content: string;
  flashcards?: Array<{ question: string; answer: string }>;
}) {
  const [openCards, setOpenCards] = useState<Record<number, boolean>>({});
  const allOpen = flashcards.length > 0 && flashcards.every((_, i) => openCards[i]);

  const toggleAll = () => {
    const next: Record<number, boolean> = {};
    if (!allOpen) flashcards.forEach((_, i) => { next[i] = true; });
    setOpenCards(next);
  };

  return (
    <div>
      {content.trim().length > 0 && (
        <article className="doc-prose">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h2({ children }) {
                return <h2 id={headingSlug(children)}>{children}</h2>;
              },
              h3({ children }) {
                return <h3 id={headingSlug(children)}>{children}</h3>;
              },
              pre({ children }) {
                return <>{children}</>;
              },
              code({ className, children, ...props }) {
                const match = /language-([\w-]+)/.exec(className || '');
                const text = String(children).replace(/\n$/, '');
                const isBlock = Boolean(match) || text.includes('\n');
                if (isBlock) {
                  const lang = match?.[1]?.toLowerCase() || 'text';
                  if (lang === 'mermaid') {
                    return <MermaidDiagram chart={text} />;
                  }
                  return <CodeBlock code={text} language={lang} />;
                }
                return (
                  <code className={className} {...props}>
                    {children}
                  </code>
                );
              },
            }}
          >
            {content}
          </ReactMarkdown>
        </article>
      )}

      {flashcards.length > 0 && (
        <section id="review-questions" className="mt-12 border-t border-slate-800 pt-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-white">
              Review Questions & Answers ({flashcards.length})
            </h2>
            <button
              type="button"
              onClick={toggleAll}
              className="rounded-lg border border-slate-700 px-3 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              {allOpen ? 'Collapse All Answers' : 'Expand All Answers'}
            </button>
          </div>
          <div className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]">
            {flashcards.map((card, idx) => {
              const isOpen = Boolean(openCards[idx]);
              return (
                <div key={idx}>
                  <button
                    type="button"
                    onClick={() => setOpenCards((p) => ({ ...p, [idx]: !p[idx] }))}
                    className="flex w-full items-start gap-3 px-4 py-3.5 text-left text-[14px] font-medium text-slate-100 transition hover:bg-slate-800/50"
                  >
                    {isOpen ? (
                      <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <span className="leading-snug">{card.question}</span>
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-800/80 bg-[#0a0f18] px-11 py-4 text-[14px] leading-relaxed text-slate-300">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{card.answer}</ReactMarkdown>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock, FlaskConical } from 'lucide-react';
import type { DocFull, DocMeta } from '@/lib/docs';
import type { DiagramMeta } from '@/lib/diagrams';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { FigureBlock } from '@/components/FigureBlock';

export function DocViewerClient({
  doc,
  diagram,
  prev,
  next,
}: {
  doc: DocFull;
  diagram?: DiagramMeta;
  prev: DocMeta | null;
  next: DocMeta | null;
}) {
  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_230px]">
      <div className="min-w-0 max-w-[78ch]">
        {/* Breadcrumb Bar */}
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <Link href="/docs" className="hover:text-white">
            Production Guides
          </Link>
          <span>/</span>
          <span>{doc.category}</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" /> {doc.readTime}
          </span>
          {doc.labLink && doc.labLink.startsWith('/labs') && (
            <Link
              href={doc.labLink}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white"
            >
              <FlaskConical className="h-3.5 w-3.5 text-cyan-400" /> Open Live Simulator
            </Link>
          )}
        </div>

        {/* Visual Architecture Diagram (when mapped!) */}
        {diagram && <FigureBlock diagram={diagram} />}

        <MarkdownRenderer content={doc.content} flashcards={doc.flashcards} />

        {/* Prev / Next */}
        <div className="mt-12 grid gap-3 border-t border-slate-800 pt-6 sm:grid-cols-2">
          {prev ? (
            <Link
              href={`/docs/${prev.slug}`}
              className="group flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0d1320] p-4 hover:border-slate-600"
            >
              <ArrowLeft className="h-4 w-4 text-slate-500 group-hover:text-white" />
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Previous Guide</div>
                <div className="truncate text-sm font-medium text-slate-200">{prev.title}</div>
              </div>
            </Link>
          ) : (
            <div />
          )}
          {next && (
            <Link
              href={`/docs/${next.slug}`}
              className="group flex items-center justify-end gap-3 rounded-xl border border-slate-800 bg-[#0d1320] p-4 text-right hover:border-slate-600"
            >
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Next Guide</div>
                <div className="truncate text-sm font-medium text-slate-200">{next.title}</div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-white" />
            </Link>
          )}
        </div>
      </div>

      {/* Right TOC */}
      <aside className="hidden xl:block">
        <div className="sticky top-8 border-l border-slate-800 pl-4">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            On This Page
          </div>
          <nav className="max-h-[80vh] space-y-2 overflow-y-auto text-[12.5px]">
            {doc.headings.map((h, i) => (
              <a
                key={`${h.id}-${i}`}
                href={`#${h.id}`}
                className={`block leading-snug text-slate-400 transition hover:text-white ${
                  h.level === 3 ? 'pl-3 text-[12px] text-slate-500' : ''
                }`}
              >
                {h.text}
              </a>
            ))}
            {doc.flashcards.length > 0 && (
              <a
                href="#review-questions"
                className="block border-t border-slate-800 pt-2 text-slate-400 hover:text-white"
              >
                Review Questions ({doc.flashcards.length})
              </a>
            )}
          </nav>
        </div>
      </aside>
    </div>
  );
}

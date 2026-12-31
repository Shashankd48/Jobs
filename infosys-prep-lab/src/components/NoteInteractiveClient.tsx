'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import type { NoteFull, NoteMeta } from '@/lib/notes-library';
import type { DiagramMeta } from '@/lib/diagrams';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';
import { FigureBlock } from '@/components/FigureBlock';

export function NoteInteractiveClient({
  note,
  diagram,
  prev,
  next,
}: {
  note: NoteFull;
  diagram?: DiagramMeta;
  prev: NoteMeta | null;
  next: NoteMeta | null;
}) {
  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_230px]">
      <div className="min-w-0 max-w-[78ch]">
        {/* Breadcrumb */}
        <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <Link href="/notes" className="hover:text-white">
            Core Study Notes
          </Link>
          <span>/</span>
          <span>Chapter {String(note.order).padStart(2, '0')}</span>
          <span>•</span>
          <span>{note.layer}</span>
          <span>•</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" /> {note.readTime}
          </span>
        </div>

        {/* Title & Simple Summary */}
        <h1 className="text-3xl font-bold tracking-tight text-white sm:text-[2.15rem]">
          {note.title}
        </h1>

        <div className="mt-5 space-y-3 rounded-xl border border-slate-800 bg-[#0d1320] p-5 text-[14.5px] leading-relaxed text-slate-300">
          <div>
            <span className="font-semibold text-white">Overview: </span>
            {note.guide.plainEnglish}
          </div>
          <div className="border-t border-slate-800/80 pt-3">
            <span className="font-semibold text-white">Mental Model ({note.guide.analogyTitle}): </span>
            {note.guide.analogy}
          </div>
        </div>

        {/* Visual Architecture Diagram (when mapped!) */}
        {diagram && <FigureBlock diagram={diagram} />}

        {/* Full Detailed Study Documentation + Mermaid Diagrams + VS Code Snippets + Q&As */}
        <div className="mt-6">
          <MarkdownRenderer content={note.rawContent} flashcards={note.allFlashcards} />
        </div>

        {/* Prev / Next Chapter */}
        <div className="mt-12 grid gap-3 border-t border-slate-800 pt-6 sm:grid-cols-2">
          {prev ? (
            <Link
              href={`/notes/${prev.slug}`}
              className="group flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0d1320] p-4 hover:border-slate-600"
            >
              <ArrowLeft className="h-4 w-4 text-slate-500 group-hover:text-white" />
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Previous Chapter</div>
                <div className="truncate text-sm font-medium text-slate-200">{prev.title}</div>
              </div>
            </Link>
          ) : (
            <div />
          )}
          {next && (
            <Link
              href={`/notes/${next.slug}`}
              className="group flex items-center justify-end gap-3 rounded-xl border border-slate-800 bg-[#0d1320] p-4 text-right hover:border-slate-600"
            >
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">Next Chapter</div>
                <div className="truncate text-sm font-medium text-slate-200">{next.title}</div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-white" />
            </Link>
          )}
        </div>
      </div>

      {/* Clean Sticky On-This-Page TOC */}
      <aside className="hidden xl:block">
        <div className="sticky top-8 border-l border-slate-800 pl-4">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            On This Page
          </div>
          <nav className="max-h-[80vh] space-y-2 overflow-y-auto text-[12.5px]">
            {note.headings.map((h, i) => (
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
            {note.allFlashcards.length > 0 && (
              <a
                href="#review-questions"
                className="block border-t border-slate-800 pt-2 text-slate-400 hover:text-white"
              >
                Review Questions ({note.allFlashcards.length})
              </a>
            )}
          </nav>
        </div>
      </aside>
    </div>
  );
}

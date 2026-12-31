'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import type { NoteMeta } from '@/lib/notes-library';

export function NotesIndexClient({ notes }: { notes: NoteMeta[] }) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.plainEnglish.toLowerCase().includes(q) ||
        n.layer.toLowerCase().includes(q),
    );
  }, [notes, query]);

  return (
    <div className="max-w-4xl space-y-8">
      <header className="border-b border-slate-800 pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">Core Study Notes</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
          {notes.length} complete, structured chapters covering Frontend, TypeScript, Node.js, NestJS, Express, Databases, Redis, Real-Time, System Design, Security, Linux/Nginx, Cloud/DevOps, Testing, and AI Engineering — with diagrams, code samples, and full Q&A sections.
        </p>
        <div className="relative mt-4 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter chapters by topic..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none focus:border-slate-500"
          />
        </div>
      </header>

      <div className="divide-y divide-slate-800/90">
        {filtered.map((n) => (
          <Link
            key={n.slug}
            href={`/notes/${n.slug}`}
            className="group block py-5 transition hover:bg-slate-900/35 sm:px-3"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-400">
                Chapter {String(n.order).padStart(2, '0')}
              </span>
              <span>•</span>
              <span>{n.layer}</span>
              <span>•</span>
              <span>{n.readTime}</span>
              {n.flashcardCount > 0 && (
                <>
                  <span>•</span>
                  <span>{n.flashcardCount} Q&As</span>
                </>
              )}
            </div>
            <h2 className="mt-1.5 text-lg font-semibold text-white group-hover:text-cyan-300">
              {n.title}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-400">{n.plainEnglish}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

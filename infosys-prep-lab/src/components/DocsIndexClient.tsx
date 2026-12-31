'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import type { DocMeta } from '@/lib/docs';

export function DocsIndexClient({ docs }: { docs: DocMeta[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(docs.map((d) => d.category)))],
    [docs],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((d) => {
      const catOk = category === 'All' || d.category === category;
      const qOk =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q) ||
        d.tags.some((t) => t.toLowerCase().includes(q));
      return catOk && qOk;
    });
  }, [docs, query, category]);

  return (
    <div className="max-w-4xl space-y-7">
      <header className="border-b border-slate-800 pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">Production Deep-Dive Guides</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-400">
          {docs.length} focused guides covering real production outages, concurrency edge cases, caching failures, Express/NestJS, databases, AWS, DevOps, security, and AI-First RAG.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Redis, OOM, pgvector, Nginx..."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 outline-none focus:border-slate-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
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
        </div>
      </header>

      <div className="divide-y divide-slate-800/90">
        {filtered.map((doc) => (
          <Link
            key={doc.slug}
            href={`/docs/${doc.slug}`}
            className="group block py-4 transition hover:bg-slate-900/35 sm:px-3"
          >
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-400">
                {String(doc.order).padStart(2, '0')}
              </span>
              <span>•</span>
              <span>{doc.category}</span>
              <span>•</span>
              <span>{doc.readTime}</span>
            </div>
            <h2 className="mt-1 text-[17px] font-semibold text-white group-hover:text-cyan-300">
              {doc.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500">{doc.tags.join(' · ')}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}

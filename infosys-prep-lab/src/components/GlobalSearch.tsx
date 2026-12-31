'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CornerDownLeft, Search, X } from 'lucide-react';
import type { SearchEntry } from '@/lib/search-index';

const KIND_BADGE: Record<SearchEntry['kind'], string> = {
  Category: 'bg-sky-500/15 text-sky-300',
  'Top 30 FAQ': 'bg-cyan-500/15 text-cyan-300',
  Guide: 'bg-indigo-500/15 text-indigo-300',
  'Study Note': 'bg-emerald-500/15 text-emerald-300',
  'Q&A': 'bg-amber-500/15 text-amber-300',
  Code: 'bg-slate-700/80 text-slate-200',
  Simulator: 'bg-fuchsia-500/15 text-fuchsia-300',
};

export function GlobalSearch({ entries }: { entries: SearchEntry[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries.slice(0, 14);
    const terms = q.split(/\s+/).filter(Boolean);
    return entries
      .map((entry) => {
        const title = entry.title.toLowerCase();
        const sub = entry.subtitle.toLowerCase();
        const kw = (entry.keywords || '').toLowerCase();
        let score = 0;
        for (const t of terms) {
          if (title.includes(t)) score += title.startsWith(t) ? 8 : 5;
          else if (sub.includes(t)) score += 2;
          else if (kw.includes(t)) score += 1;
          else return { entry, score: -1 };
        }
        return { entry, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
      .map((x) => x.entry);
  }, [entries, query]);

  const goTo = (entry: SearchEntry) => {
    setOpen(false);
    router.push(entry.href);
  };

  const handleInputKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      goTo(results[activeIdx]);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-xs text-slate-400 transition hover:border-slate-500 hover:text-slate-200"
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate">Search all docs...</span>
        <kbd className="ml-auto hidden rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300 sm:inline">
          Ctrl K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 px-4 pt-[12vh] backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-700 bg-[#0f1623] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-cyan-400" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIdx(0);
                }}
                onKeyDown={handleInputKey}
                placeholder="Search guides, notes, Top 30 FAQ, DSA, SQL, MCP, Q&As..."
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[58vh] overflow-y-auto p-2">
              {results.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-500">
                  No matches for &ldquo;{query}&rdquo;. Try terms like <code>redis</code>, <code>heap</code>, <code>mcp</code>, or <code>ssrf</code>.
                </div>
              ) : (
                results.map((entry, idx) => (
                  <button
                    key={`${entry.href}-${entry.kind}-${idx}`}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => goTo(entry)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      idx === activeIdx ? 'bg-slate-800 text-white' : 'text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <span
                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${KIND_BADGE[entry.kind]}`}
                    >
                      {entry.kind}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{entry.title}</div>
                      <div className="truncate text-[11.5px] text-slate-400">{entry.subtitle}</div>
                    </div>
                    {idx === activeIdx && (
                      <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                    )}
                  </button>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-4 py-2 text-[11px] text-slate-500">
              <span>{entries.length} total items indexed • Instant local search</span>
              <span>↑↓ navigate • Enter open • Esc close</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

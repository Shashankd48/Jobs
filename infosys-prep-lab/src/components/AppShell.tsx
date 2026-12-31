'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bot,
  Braces,
  CloudCog,
  Code2,
  Database,
  FlaskConical,
  HelpCircle,
  Home,
  ListChecks,
  Menu,
  Network,
  Server,
  X,
} from 'lucide-react';
import type { DocMeta } from '@/lib/docs';
import type { NoteMeta } from '@/lib/notes-library';
import type { SearchEntry } from '@/lib/search-index';
import { SITE_CATEGORIES } from '@/lib/categories';
import { GlobalSearch } from './GlobalSearch';

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'backend-architecture': Server,
  databases: Database,
  'system-design': Network,
  devops: CloudCog,
  'ai-and-code': Bot,
  'dsa-and-coding': Braces,
};

export function AppShell({
  docs,
  notes,
  searchIndex,
  children,
}: {
  docs: DocMeta[];
  notes: NoteMeta[];
  searchIndex: SearchEntry[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const linkCls = (active: boolean) =>
    `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition ${
      active
        ? 'bg-slate-800 font-medium text-white'
        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
    }`;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="space-y-3 border-b border-slate-800/80 px-4 py-4">
        <Link href="/" className="block" onClick={() => setMobileOpen(false)}>
          <div className="text-sm font-bold tracking-tight text-white">Backend Engineering Docs</div>
          <div className="mt-0.5 text-[11.5px] text-slate-400">7 YoE • Node.js, AWS, DSA & AI</div>
        </Link>
        <GlobalSearch entries={searchIndex} />
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {/* Main */}
        <div className="space-y-0.5">
          <Link href="/" onClick={() => setMobileOpen(false)} className={linkCls(pathname === '/')}>
            <Home className="h-4 w-4 shrink-0" />
            <span>Home</span>
          </Link>
          <Link
            href="/faq"
            onClick={() => setMobileOpen(false)}
            className={linkCls(pathname.startsWith('/faq'))}
          >
            <HelpCircle className="h-4 w-4 shrink-0" />
            <span>Top 30 Questions</span>
          </Link>
        </div>

        {/* Simple Categories (matches Home!) */}
        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Categories
          </div>
          <div className="space-y-0.5">
            {SITE_CATEGORIES.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.slug] || Server;
              const href = `/topics/${cat.slug}`;
              return (
                <Link
                  key={cat.slug}
                  href={href}
                  onClick={() => setMobileOpen(false)}
                  className={linkCls(pathname === href)}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{cat.shortTitle}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Reference & Tools */}
        <div>
          <div className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Tools & Full Lists
          </div>
          <div className="space-y-0.5">
            <Link
              href="/code-vault"
              onClick={() => setMobileOpen(false)}
              className={linkCls(pathname.startsWith('/code-vault'))}
            >
              <Code2 className="h-4 w-4 shrink-0" />
              <span>Code Examples (VS Code)</span>
            </Link>
            <Link
              href="/labs"
              onClick={() => setMobileOpen(false)}
              className={linkCls(pathname.startsWith('/labs'))}
            >
              <FlaskConical className="h-4 w-4 shrink-0" />
              <span>Live Simulators</span>
            </Link>
            <Link
              href="/scenarios"
              onClick={() => setMobileOpen(false)}
              className={linkCls(pathname.startsWith('/scenarios'))}
            >
              <ListChecks className="h-4 w-4 shrink-0" />
              <span>All 84 Interview Q&As</span>
            </Link>
            <Link
              href="/notes"
              onClick={() => setMobileOpen(false)}
              className={linkCls(pathname.startsWith('/notes'))}
            >
              <span className="w-4 shrink-0 text-center font-mono text-[10px] text-slate-500">
                {notes.length}
              </span>
              <span>All Core Notes</span>
            </Link>
            <Link
              href="/docs"
              onClick={() => setMobileOpen(false)}
              className={linkCls(pathname.startsWith('/docs'))}
            >
              <span className="w-4 shrink-0 text-center font-mono text-[10px] text-slate-500">
                {docs.length}
              </span>
              <span>All Production Guides</span>
            </Link>
          </div>
        </div>
      </nav>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#0b0f17] text-slate-100">
      <aside className="sticky top-0 hidden h-screen w-[256px] shrink-0 border-r border-slate-800/80 bg-[#0d121c] lg:block">
        {sidebar}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-[268px] border-r border-slate-800 bg-[#0d121c]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-3 rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              aria-label="Close sidebar"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-800/80 bg-[#0b0f17]/90 px-4 py-3 backdrop-blur lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-md border border-slate-700 p-1.5 text-slate-200"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-semibold text-white">Backend Engineering Docs</span>
          <div className="ml-auto w-36 sm:w-48">
            <GlobalSearch entries={searchIndex} />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
          {children}
        </main>
      </div>
    </div>
  );
}

'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  Files,
  Folder,
  FolderOpen,
  Minus,
  Plus,
  Search,
  Terminal,
  WrapText,
  X,
} from 'lucide-react';
import type { VaultFile } from '@/lib/code-vault';
import { highlightLines, resolveHljsLang } from '@/lib/highlight';

const EXT_BADGE: Record<string, { label: string; color: string }> = {
  mjs: { label: 'JS', color: 'text-amber-300' },
  js: { label: 'JS', color: 'text-amber-300' },
  ts: { label: 'TS', color: 'text-sky-400' },
  sql: { label: 'SQL', color: 'text-cyan-300' },
  lua: { label: 'LUA', color: 'text-indigo-300' },
  conf: { label: 'NGX', color: 'text-emerald-400' },
  prod: { label: 'CFG', color: 'text-emerald-300' },
  tf: { label: 'TF', color: 'text-violet-400' },
  yaml: { label: 'YML', color: 'text-rose-300' },
  yml: { label: 'YML', color: 'text-rose-300' },
  md: { label: 'MD', color: 'text-slate-300' },
};

function getBadge(name: string) {
  if (name.startsWith('Dockerfile')) return { label: 'DKR', color: 'text-sky-300' };
  const parts = name.split('.');
  const ext = parts[parts.length - 1]?.toLowerCase() || '';
  return EXT_BADGE[ext] || { label: 'FILE', color: 'text-slate-400' };
}

export function CodeVaultClient({ files }: { files: VaultFile[] }) {
  const defaultFile = files.find((f) => f.relPath.includes('express/01')) ?? files[0];
  const [openTabIds, setOpenTabIds] = useState<string[]>(() =>
    [
      defaultFile?.id,
      files.find((f) => f.relPath.includes('express/02'))?.id,
      files.find((f) => f.relPath.includes('01-race-condition-postgres.sql'))?.id,
    ].filter(Boolean) as string[],
  );
  const [activeId, setActiveId] = useState<string>(defaultFile?.id ?? '');
  const [sidebarMode, setSidebarMode] = useState<'explorer' | 'search'>('explorer');
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showTerminal, setShowTerminal] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [fontSize, setFontSize] = useState(12.5);
  const [activeLine, setActiveLine] = useState(1);
  const [copied, setCopied] = useState(false);

  const folders = useMemo(() => {
    const map = new Map<string, VaultFile[]>();
    for (const f of files) {
      const idx = f.relPath.lastIndexOf('/');
      const dir = idx === -1 ? '(root)' : f.relPath.slice(0, idx);
      const list = map.get(dir) ?? [];
      list.push(f);
      map.set(dir, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [files]);

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.relPath.toLowerCase().includes(q) ||
        f.summary.toLowerCase().includes(q) ||
        f.content.toLowerCase().includes(q),
    );
  }, [files, searchQuery]);

  const openFile = (id: string) => {
    setActiveId(id);
    setActiveLine(1);
    setOpenTabIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const closeTab = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const nextTabs = openTabIds.filter((t) => t !== id);
    setOpenTabIds(nextTabs);
    if (activeId === id) {
      setActiveId(nextTabs[nextTabs.length - 1] ?? files[0]?.id ?? '');
    }
  };

  const activeFile = files.find((f) => f.id === activeId) ?? files[0];
  const highlightedLines = useMemo(
    () => (activeFile ? highlightLines(activeFile.content.trimEnd(), activeFile.language) : []),
    [activeFile],
  );

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const resolvedLang = activeFile ? resolveHljsLang(activeFile.language) : 'plaintext';
  const breadcrumbs = activeFile ? ['senior-backend-prep-lab', ...activeFile.relPath.split('/')] : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold text-white sm:text-3xl">
            <FileCode2 className="h-6 w-6 text-sky-400" />
            VS Code Browser Workbench
          </h1>
          <p className="mt-1 text-xs text-slate-400 sm:text-sm">
            Browse real Node.js, Express, PostgreSQL, Redis Lua, Nginx, Terraform, Docker & Kubernetes files with Dark+ syntax highlighting.
          </p>
        </div>
        <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] text-sky-300">
          {files.length} files • Express + Node + Infra
        </span>
      </div>

      {/* VS Code Window Frame */}
      <div className="flex h-[78vh] min-h-[580px] flex-col overflow-hidden rounded-xl border border-[#3c3c3c] bg-[#1e1e1e] shadow-2xl shadow-black/60">
        {/* Title Bar */}
        <div className="flex h-9 shrink-0 items-center justify-between border-b border-[#2b2b2b] bg-[#323233] px-3 text-[11.5px] text-[#cccccc]">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#ff5f56]" />
            <span className="h-3 w-3 rounded-full bg-[#ffbd2e]" />
            <span className="h-3 w-3 rounded-full bg-[#27c93f]" />
            <span className="ml-2 hidden text-[11px] text-[#9e9e9e] sm:inline">
              File &nbsp;Edit &nbsp;View &nbsp;Terminal
            </span>
          </div>

          <button
            type="button"
            onClick={() => setSidebarMode('search')}
            className="flex w-44 items-center justify-center gap-2 rounded-md border border-[#474747] bg-[#2a2d2e] px-3 py-0.5 text-[11px] text-[#b0b0b0] transition hover:bg-[#37373d] sm:w-80"
          >
            <Search className="h-3 w-3" />
            <span className="truncate">senior-backend-prep-lab — Search code</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(11, s - 1))}
              title="Zoom Out"
              className="rounded p-1 text-[#b0b0b0] hover:bg-[#454545] hover:text-white"
            >
              <Minus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(18, s + 1))}
              title="Zoom In"
              className="rounded p-1 text-[#b0b0b0] hover:bg-[#454545] hover:text-white"
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setShowTerminal((v) => !v)}
              title="Toggle Panel"
              className={`rounded p-1 ${showTerminal ? 'bg-[#094771] text-white' : 'text-[#b0b0b0] hover:bg-[#454545]'}`}
            >
              <Terminal className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Middle IDE Area: Activity Bar + Sidebar + Editor */}
        <div className="flex min-h-0 flex-1">
          {/* Activity Bar */}
          <div className="hidden w-12 shrink-0 flex-col items-center border-r border-[#2b2b2b] bg-[#333333] py-2 sm:flex">
            <button
              type="button"
              onClick={() => setSidebarMode('explorer')}
              title="Explorer"
              className={`mb-2 flex h-10 w-full items-center justify-center border-l-2 transition ${
                sidebarMode === 'explorer'
                  ? 'border-white text-white'
                  : 'border-transparent text-[#858585] hover:text-white'
              }`}
            >
              <Files className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarMode('search')}
              title="Search in Vault"
              className={`mb-2 flex h-10 w-full items-center justify-center border-l-2 transition ${
                sidebarMode === 'search'
                  ? 'border-white text-white'
                  : 'border-transparent text-[#858585] hover:text-white'
              }`}
            >
              <Search className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowTerminal((v) => !v)}
              title="Toggle Integrated Panel"
              className="mt-auto flex h-10 w-full items-center justify-center text-[#858585] hover:text-white"
            >
              <Terminal className="h-5 w-5" />
            </button>
          </div>

          {/* Explorer / Search Sidebar */}
          <aside className="hidden w-64 shrink-0 flex-col border-r border-[#2b2b2b] bg-[#252526] md:flex">
            <div className="flex items-center justify-between px-3 py-2 text-[10.5px] font-semibold uppercase tracking-wider text-[#bbbbbb]">
              <span>{sidebarMode === 'explorer' ? 'Explorer' : 'Search'}</span>
              <span className="font-mono text-[#777777]">{files.length}</span>
            </div>

            {sidebarMode === 'search' ? (
              <div className="flex min-h-0 flex-1 flex-col px-2.5 pb-2">
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search symbol, route, SQL..."
                  className="mb-2 w-full rounded border border-[#3c3c3c] bg-[#3c3c3c] px-2.5 py-1.5 text-xs text-white placeholder-[#999] outline-none focus:border-[#007acc]"
                />
                <div className="flex-1 space-y-0.5 overflow-y-auto">
                  {searchHits.map((f) => {
                    const b = getBadge(f.name);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => openFile(f.id)}
                        className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs transition ${
                          activeId === f.id
                            ? 'bg-[#094771] text-white'
                            : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                        }`}
                      >
                        <span className={`w-7 shrink-0 font-mono text-[9px] font-bold ${b.color}`}>
                          {b.label}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{f.name}</div>
                          <div className="truncate text-[10px] text-[#858585]">{f.relPath}</div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto pb-4 text-[12px]">
                {folders.map(([dir, items]) => {
                  const collapsed = Boolean(collapsedGroups[dir]);
                  return (
                    <div key={dir}>
                      <button
                        type="button"
                        onClick={() => setCollapsedGroups((p) => ({ ...p, [dir]: !p[dir] }))}
                        className="flex w-full items-center gap-1.5 px-2 py-1 text-left text-[11.5px] font-semibold text-[#cccccc] hover:bg-[#2a2d2e]"
                      >
                        {collapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#858585]" />
                        )}
                        {collapsed ? (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-[#dcb67a]" />
                        ) : (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#dcb67a]" />
                        )}
                        <span className="truncate">{dir}</span>
                      </button>

                      {!collapsed && (
                        <div className="space-y-0.5">
                          {items.map((f) => {
                            const b = getBadge(f.name);
                            const isActive = activeFile?.id === f.id;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => openFile(f.id)}
                                className={`flex w-full items-center gap-1.5 py-1 pl-6 pr-2 text-left text-[11.5px] transition ${
                                  isActive
                                    ? 'bg-[#094771] text-white'
                                    : 'text-[#cccccc] hover:bg-[#2a2d2e]'
                                }`}
                              >
                                <span className={`w-7 shrink-0 font-mono text-[9px] font-bold ${b.color}`}>
                                  {b.label}
                                </span>
                                <span className="truncate">{f.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Main Editor Column */}
          <div className="flex min-w-0 flex-1 flex-col bg-[#1e1e1e]">
            {/* Mobile File Picker */}
            <div className="border-b border-[#2b2b2b] bg-[#252526] p-2 md:hidden">
              <select
                value={activeFile?.id ?? ''}
                onChange={(e) => openFile(e.target.value)}
                className="w-full rounded border border-[#3c3c3c] bg-[#1e1e1e] px-2.5 py-1.5 font-mono text-xs text-white"
              >
                {files.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.relPath}
                  </option>
                ))}
              </select>
            </div>

            {/* Editor Tabs */}
            <div className="flex h-9 shrink-0 items-center justify-between overflow-x-auto border-b border-[#2b2b2b] bg-[#252526]">
              <div className="flex h-full min-w-0">
                {openTabIds.map((id) => {
                  const file = files.find((f) => f.id === id);
                  if (!file) return null;
                  const b = getBadge(file.name);
                  const isActive = file.id === activeFile?.id;
                  return (
                    <div
                      key={id}
                      onClick={() => openFile(id)}
                      className={`group flex h-full cursor-pointer items-center gap-2 border-r border-[#2b2b2b] px-3 text-[12px] transition ${
                        isActive
                          ? 'border-t-2 border-t-[#007acc] bg-[#1e1e1e] text-white'
                          : 'bg-[#2d2d2d] text-[#969696] hover:bg-[#323233] hover:text-[#cccccc]'
                      }`}
                    >
                      <span className={`font-mono text-[9.5px] font-bold ${b.color}`}>{b.label}</span>
                      <span className="max-w-[160px] truncate font-mono text-[11.5px]">
                        {file.name}
                      </span>
                      {openTabIds.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => closeTab(e, id)}
                          className="rounded p-0.5 opacity-60 hover:bg-[#444] hover:opacity-100"
                          aria-label={`Close ${file.name}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Editor Action Icons */}
              <div className="flex shrink-0 items-center gap-1 px-2">
                <button
                  type="button"
                  onClick={() => setWordWrap((w) => !w)}
                  title="Toggle Word Wrap"
                  className={`rounded p-1.5 text-[#cccccc] transition ${
                    wordWrap ? 'bg-[#094771] text-white' : 'hover:bg-[#37373d]'
                  }`}
                >
                  <WrapText className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  title="Copy File"
                  className="inline-flex items-center gap-1 rounded bg-[#333333] px-2 py-1 text-[10.5px] text-[#d4d4d4] hover:bg-[#444]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Breadcrumb Bar */}
            <div className="flex h-6 shrink-0 items-center gap-1 overflow-x-auto border-b border-[#252526] bg-[#1e1e1e] px-3 font-mono text-[10.5px] text-[#9e9e9e]">
              {breadcrumbs.map((part, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <ChevronRight className="h-3 w-3 shrink-0 text-[#666]" />}
                  <span className={i === breadcrumbs.length - 1 ? 'text-[#e0e0e0]' : ''}>
                    {part}
                  </span>
                </React.Fragment>
              ))}
            </div>

            {/* Code Canvas */}
            <div
              className="min-h-0 flex-1 overflow-auto bg-[#1e1e1e] py-2 font-mono vscode-code"
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.6 }}
            >
              <table className="w-full border-collapse">
                <tbody>
                  {highlightedLines.map((html, idx) => {
                    const lineNo = idx + 1;
                    const isActive = activeLine === lineNo;
                    return (
                      <tr
                        key={lineNo}
                        onClick={() => setActiveLine(lineNo)}
                        className={`cursor-text ${isActive ? 'bg-[#2a2d2e]' : 'hover:bg-[#2a2d2e]/45'}`}
                      >
                        <td
                          className={`select-none pl-4 pr-5 text-right align-top ${
                            isActive ? 'text-[#c6c6c6]' : 'text-[#6e7681]'
                          }`}
                          style={{ width: `${Math.max(4, String(highlightedLines.length).length + 1)}ch` }}
                        >
                          {lineNo}
                        </td>
                        <td
                          className={`pr-6 align-top ${
                            wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                          }`}
                          dangerouslySetInnerHTML={{ __html: html }}
                        />
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Integrated Bottom Terminal / Notes Panel */}
            {showTerminal && activeFile && (
              <div className="shrink-0 border-t border-[#3c3c3c] bg-[#181818] text-xs">
                <div className="flex items-center justify-between border-b border-[#2b2b2b] px-4 py-1.5 text-[10.5px] uppercase tracking-wider text-[#cccccc]">
                  <div className="flex items-center gap-4">
                    <span className="border-b border-[#007acc] pb-0.5 font-semibold text-white">
                      File Notes & Terminal
                    </span>
                    <span className="text-[#858585]">{activeFile.group}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTerminal(false)}
                    className="rounded p-0.5 text-[#858585] hover:bg-[#333] hover:text-white"
                    aria-label="Close terminal panel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-1.5 px-4 py-2.5 font-mono text-[11.5px]">
                  <div className="font-sans text-xs text-[#d4d4d4]">{activeFile.summary}</div>
                  {activeFile.runHint ? (
                    <div className="text-emerald-400">
                      <span className="text-[#858585]">PS&gt; </span>
                      {activeFile.runHint}
                    </div>
                  ) : (
                    <div className="text-[#858585]">
                      // Production reference file — review line-by-line or copy straight into your service.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* VS Code Bottom Status Bar */}
        <div className="flex h-6 shrink-0 items-center justify-between bg-[#007acc] px-3 font-mono text-[10.5px] text-white">
          <div className="flex items-center gap-3">
            <span>main</span>
            <span>0 errors • 0 warnings</span>
          </div>
          <div className="flex items-center gap-4">
            <span>Ln {activeLine}, Col 1</span>
            <span className="hidden sm:inline">Spaces: 2</span>
            <span className="hidden sm:inline">UTF-8</span>
            <span className="uppercase">{resolvedLang}</span>
            <span className="hidden sm:inline">Dark+</span>
          </div>
        </div>
      </div>
    </div>
  );
}

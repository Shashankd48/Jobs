'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, WrapText } from 'lucide-react';
import { highlightLines, resolveHljsLang } from '@/lib/highlight';

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  maxHeight?: string;
  showChrome?: boolean;
  fontSize?: number;
  wordWrapDefault?: boolean;
  onActiveLineChange?: (line: number) => void;
}

const LANG_BADGE_STYLE: Record<string, { label: string; color: string }> = {
  javascript: { label: 'JS', color: 'text-amber-300' },
  typescript: { label: 'TS', color: 'text-sky-400' },
  sql: { label: 'SQL', color: 'text-cyan-300' },
  lua: { label: 'LUA', color: 'text-indigo-300' },
  nginx: { label: 'NGINX', color: 'text-emerald-400' },
  dockerfile: { label: 'DOCKER', color: 'text-sky-300' },
  yaml: { label: 'YAML', color: 'text-rose-300' },
  ini: { label: 'CONF', color: 'text-violet-300' },
  json: { label: 'JSON', color: 'text-yellow-300' },
  bash: { label: 'SH', color: 'text-emerald-300' },
  markdown: { label: 'MD', color: 'text-slate-300' },
  plaintext: { label: 'TXT', color: 'text-slate-400' },
};

export function CodeBlock({
  code,
  language = 'text',
  filename,
  maxHeight,
  showChrome = true,
  fontSize = 12.5,
  wordWrapDefault = false,
  onActiveLineChange,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [wrap, setWrap] = useState(wordWrapDefault);
  const [activeLine, setActiveLine] = useState<number | null>(null);

  const resolvedLang = useMemo(() => resolveHljsLang(language), [language]);
  const lines = useMemo(() => highlightLines(code.trimEnd(), language), [code, language]);
  const badge = LANG_BADGE_STYLE[resolvedLang] || LANG_BADGE_STYLE.plaintext;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleLineClick = (lineNo: number) => {
    setActiveLine(lineNo);
    onActiveLineChange?.(lineNo);
  };

  return (
    <div
      className={
        showChrome
          ? 'my-4 overflow-hidden rounded-xl border border-[#333333] bg-[#1e1e1e] shadow-2xl shadow-black/40'
          : 'overflow-hidden bg-[#1e1e1e]'
      }
    >
      {showChrome && (
        <div className="flex items-center justify-between border-b border-[#2d2d2d] bg-[#252526] px-3 py-2 text-xs">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f56]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#27c93f]" />
            </div>
            <div className="flex min-w-0 items-center gap-1.5 rounded-t border-t-2 border-t-[#007acc] bg-[#1e1e1e] px-2.5 py-1">
              <span className={`font-mono text-[10px] font-bold ${badge.color}`}>{badge.label}</span>
              <span className="truncate font-mono text-[11.5px] text-[#cccccc]">
                {filename || resolvedLang}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <span className="hidden font-mono text-[10px] text-[#858585] sm:inline">
              {lines.length} ln
            </span>
            <button
              type="button"
              onClick={() => setWrap((w) => !w)}
              title="Toggle Word Wrap"
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[10.5px] transition ${
                wrap
                  ? 'bg-[#094771] text-white'
                  : 'text-[#aaaaaa] hover:bg-[#37373d] hover:text-white'
              }`}
            >
              <WrapText className="h-3 w-3" />
            </button>
            <button
              onClick={handleCopy}
              type="button"
              className="inline-flex items-center gap-1 rounded bg-[#333333] px-2 py-1 text-[11px] font-medium text-[#d4d4d4] transition hover:bg-[#444444] hover:text-white"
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
      )}

      {/* Editor Surface */}
      <div
        className="overflow-auto bg-[#1e1e1e] py-3 font-mono vscode-code"
        style={{
          fontSize: `${fontSize}px`,
          lineHeight: 1.62,
          maxHeight: maxHeight || undefined,
        }}
      >
        <table className="w-full border-collapse">
          <tbody>
            {lines.map((html, idx) => {
              const lineNo = idx + 1;
              const isActive = activeLine === lineNo;
              return (
                <tr
                  key={lineNo}
                  onClick={() => handleLineClick(lineNo)}
                  className={`cursor-text transition-colors ${
                    isActive ? 'bg-[#2a2d2e]' : 'hover:bg-[#2a2d2e]/50'
                  }`}
                >
                  <td
                    className={`select-none pl-3 pr-4 text-right align-top font-mono ${
                      isActive ? 'text-[#c6c6c6]' : 'text-[#6e7681]'
                    }`}
                    style={{ width: `${Math.max(3, String(lines.length).length + 1)}ch` }}
                  >
                    {lineNo}
                  </td>
                  <td
                    className={`pr-5 align-top ${
                      wrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                    }`}
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

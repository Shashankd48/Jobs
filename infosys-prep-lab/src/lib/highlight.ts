import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import sql from 'highlight.js/lib/languages/sql';
import lua from 'highlight.js/lib/languages/lua';
import nginx from 'highlight.js/lib/languages/nginx';
import dockerfile from 'highlight.js/lib/languages/dockerfile';
import yaml from 'highlight.js/lib/languages/yaml';
import ini from 'highlight.js/lib/languages/ini';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import markdown from 'highlight.js/lib/languages/markdown';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('lua', lua);
hljs.registerLanguage('nginx', nginx);
hljs.registerLanguage('dockerfile', dockerfile);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('ini', ini);
hljs.registerLanguage('json', json);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('markdown', markdown);

const ALIAS_MAP: Record<string, string> = {
  js: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  mts: 'typescript',
  tsx: 'typescript',
  sh: 'bash',
  shell: 'bash',
  zsh: 'bash',
  yml: 'yaml',
  conf: 'nginx',
  hcl: 'ini',
  tf: 'ini',
  terraform: 'ini',
  md: 'markdown',
  docker: 'dockerfile',
};

export function resolveHljsLang(raw?: string): string {
  const key = (raw || 'text').toLowerCase().trim();
  const mapped = ALIAS_MAP[key] || key;
  return hljs.getLanguage(mapped) ? mapped : 'plaintext';
}

export function highlightLines(code: string, rawLang?: string): string[] {
  const lang = resolveHljsLang(rawLang);
  const safeCode = code.replace(/\r\n/g, '\n');
  if (lang === 'plaintext') {
    return safeCode.split('\n').map(escapeHtml);
  }
  const highlighted = hljs.highlight(safeCode, { language: lang, ignoreIllegals: true }).value;
  return splitHighlightedHtmlIntoLines(highlighted);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Preserves open <span class="..."> tags cleanly across line breaks
// so multiline comments/template strings stay colored on every single line!
function splitHighlightedHtmlIntoLines(html: string): string[] {
  const rawLines = html.split('\n');
  const openTags: string[] = [];
  const result: string[] = [];

  for (const rawLine of rawLines) {
    const prefix = openTags.join('');
    const tagRe = /<\/?span[^>]*>/g;
    let match: RegExpExecArray | null;
    while ((match = tagRe.exec(rawLine)) !== null) {
      if (match[0] === '</span>') {
        openTags.pop();
      } else {
        openTags.push(match[0]);
      }
    }
    const suffix = '</span>'.repeat(openTags.length);
    result.push(`${prefix}${rawLine}${suffix}` || '&nbsp;');
  }

  return result;
}

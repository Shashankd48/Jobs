'use client';

import React, { useEffect, useId, useState } from 'react';
import { Code2, Eye, GitBranch } from 'lucide-react';
import { CodeBlock } from './CodeBlock';

let mermaidInitialized = false;

export function MermaidDiagram({ chart }: { chart: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [showSource, setShowSource] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const mod = await import('mermaid');
        const mermaid = mod.default;
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: 'dark',
            securityLevel: 'loose',
            themeVariables: {
              darkMode: true,
              background: '#0f1623',
              primaryColor: '#1e293b',
              primaryBorderColor: '#6366f1',
              primaryTextColor: '#f1f5f9',
              lineColor: '#38bdf8',
              secondaryColor: '#0f172a',
              tertiaryColor: '#1e1b4b',
              fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
            },
          });
          mermaidInitialized = true;
        }
        const renderId = `mmd_${reactId}_${Math.floor(Math.random() * 10000)}`;
        const { svg: rendered } = await mermaid.render(renderId, chart.trim());
        if (!cancelled) {
          setSvg(rendered);
          setError('');
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Diagram render error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [chart, reactId]);

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-indigo-500/25 bg-[#0b1120]">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/80 px-3.5 py-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
          <GitBranch className="h-3.5 w-3.5" /> Architecture Diagram
        </span>
        <button
          type="button"
          onClick={() => setShowSource((s) => !s)}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:border-cyan-500/50 hover:text-white"
        >
          {showSource ? <Eye className="h-3 w-3" /> : <Code2 className="h-3 w-3" />}
          {showSource ? 'Show Diagram' : 'View Source'}
        </button>
      </div>

      {showSource || error ? (
        <div className="p-2">
          {error && (
            <div className="mb-2 px-2 text-[11px] text-amber-300">
              Could not render visual diagram — showing Mermaid source instead.
            </div>
          )}
          <CodeBlock code={chart} language="text" filename="diagram.mmd" />
        </div>
      ) : svg ? (
        <div
          className="overflow-x-auto p-5 flex justify-center [&_svg]:max-w-full [&_svg]:h-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="p-6 text-center text-xs text-slate-500">Rendering diagram...</div>
      )}
    </div>
  );
}

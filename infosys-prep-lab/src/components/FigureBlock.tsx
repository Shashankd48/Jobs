'use client';

import React, { useEffect, useState } from 'react';
import { Maximize2, X } from 'lucide-react';
import type { DiagramMeta } from '@/lib/diagrams';

export function FigureBlock({ diagram }: { diagram: DiagramMeta }) {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  return (
    <>
      <figure className="my-6 overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2 text-xs">
          <span className="font-semibold text-slate-200">{diagram.title}</span>
          <button
            type="button"
            onClick={() => setZoomed(true)}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Maximize2 className="h-3 w-3" /> Expand
          </button>
        </div>

        <button
          type="button"
          onClick={() => setZoomed(true)}
          className="block w-full cursor-zoom-in bg-[#0f172a]"
          aria-label={`Zoom diagram: ${diagram.title}`}
        >
          <img
            src={diagram.src}
            alt={diagram.alt}
            className="h-auto w-full object-contain"
          />
        </button>

        <figcaption className="border-t border-slate-800/80 px-4 py-3 text-[13px] leading-relaxed text-slate-400">
          <strong className="text-slate-200">How to read this diagram: </strong>
          {diagram.caption}
        </figcaption>
      </figure>

      {zoomed && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setZoomed(false)}
        >
          <div
            className="relative max-h-[92vh] w-full max-w-6xl overflow-auto rounded-xl border border-slate-700 bg-[#0f172a] p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-sm font-semibold text-white">{diagram.title}</span>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close expanded diagram"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img src={diagram.src} alt={diagram.alt} className="h-auto w-full rounded-lg" />
            <p className="mt-3 px-1 text-xs leading-relaxed text-slate-300">{diagram.caption}</p>
          </div>
        </div>
      )}
    </>
  );
}

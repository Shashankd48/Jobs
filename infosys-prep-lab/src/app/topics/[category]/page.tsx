import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { SITE_CATEGORIES, getCategoryBySlug } from '@/lib/categories';
import { FigureBlock } from '@/components/FigureBlock';

export function generateStaticParams() {
  return SITE_CATEGORIES.map((c) => ({ category: c.slug }));
}

export default async function TopicCategoryPage({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const cat = getCategoryBySlug(category);
  if (!cat) notFound();

  const idx = SITE_CATEGORIES.findIndex((c) => c.slug === category);
  const prev = idx > 0 ? SITE_CATEGORIES[idx - 1] : null;
  const next = idx >= 0 && idx < SITE_CATEGORIES.length - 1 ? SITE_CATEGORIES[idx + 1] : null;

  return (
    <div className="max-w-4xl space-y-8">
      {/* Simple Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/" className="inline-flex items-center gap-1 hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Home
        </Link>
        <span>/</span>
        <span className="text-slate-200">{cat.shortTitle}</span>
      </div>

      {/* Category Header */}
      <header className="border-b border-slate-800 pb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">{cat.title}</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-400">
          {cat.description}
        </p>
      </header>

      {/* Clean Numbered List of Topics */}
      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Topics in This Section ({cat.topics.length})
        </h2>
        <div className="divide-y divide-slate-800 overflow-hidden rounded-xl border border-slate-800 bg-[#0d1320]">
          {cat.topics.map((topic, i) => (
            <Link
              key={topic.href}
              href={topic.href}
              className="group flex items-start gap-4 px-5 py-4 transition hover:bg-slate-800/45"
            >
              <span className="mt-0.5 w-6 shrink-0 font-mono text-xs font-semibold text-slate-500">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[15.5px] font-semibold text-white group-hover:text-cyan-300">
                    {topic.title}
                  </h3>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10.5px] text-slate-300">
                    {topic.type}
                  </span>
                </div>
                <p className="mt-1 text-[13.5px] leading-relaxed text-slate-400">
                  {topic.description}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3 pt-1 text-xs text-slate-500">
                {topic.readTime && <span className="font-mono">{topic.readTime}</span>}
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:text-white" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Diagram for This Category */}
      {cat.diagram && (
        <section>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Key Architecture Diagram
          </h2>
          <FigureBlock diagram={cat.diagram} />
        </section>
      )}

      {/* Prev / Next Category */}
      <div className="grid gap-3 border-t border-slate-800 pt-6 sm:grid-cols-2">
        {prev ? (
          <Link
            href={`/topics/${prev.slug}`}
            className="group flex items-center gap-3 rounded-xl border border-slate-800 bg-[#0d1320] p-4 hover:border-slate-600"
          >
            <ArrowLeft className="h-4 w-4 text-slate-500 group-hover:text-white" />
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Previous Section</div>
              <div className="truncate text-sm font-medium text-slate-200">{prev.shortTitle}</div>
            </div>
          </Link>
        ) : (
          <div />
        )}
        {next && (
          <Link
            href={`/topics/${next.slug}`}
            className="group flex items-center justify-end gap-3 rounded-xl border border-slate-800 bg-[#0d1320] p-4 text-right hover:border-slate-600"
          >
            <div className="min-w-0">
              <div className="text-[11px] text-slate-500">Next Section</div>
              <div className="truncate text-sm font-medium text-slate-200">{next.shortTitle}</div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500 group-hover:text-white" />
          </Link>
        )}
      </div>
    </div>
  );
}

import { notFound } from 'next/navigation';
import { getAllDocs, getDocBySlug } from '@/lib/docs';
import { DOC_DIAGRAM_MAP } from '@/lib/diagrams';
import { DocViewerClient } from '@/components/DocViewerClient';

export function generateStaticParams() {
  return getAllDocs().map((d) => ({ slug: d.slug }));
}

export default async function DocDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = getDocBySlug(slug);
  if (!doc) notFound();

  const all = getAllDocs();
  const idx = all.findIndex((d) => d.slug === slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;

  return (
    <DocViewerClient
      doc={doc}
      diagram={DOC_DIAGRAM_MAP[slug]}
      prev={prev}
      next={next}
    />
  );
}

import { notFound } from 'next/navigation';
import { getAllNotes, getNoteBySlug } from '@/lib/notes-library';
import { NOTE_DIAGRAM_MAP } from '@/lib/diagrams';
import { NoteInteractiveClient } from '@/components/NoteInteractiveClient';

export function generateStaticParams() {
  return getAllNotes().map((n) => ({ slug: n.slug }));
}

export default async function NoteDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = getNoteBySlug(slug);
  if (!note) notFound();

  const all = getAllNotes();
  const idx = all.findIndex((n) => n.slug === slug);
  const prev = idx > 0 ? all[idx - 1] : null;
  const next = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;

  return (
    <NoteInteractiveClient
      note={note}
      diagram={NOTE_DIAGRAM_MAP[slug]}
      prev={prev}
      next={next}
    />
  );
}

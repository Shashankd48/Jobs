import { getAllNotes } from '@/lib/notes-library';
import { NotesIndexClient } from '@/components/NotesIndexClient';

export default function NotesPage() {
  return <NotesIndexClient notes={getAllNotes()} />;
}

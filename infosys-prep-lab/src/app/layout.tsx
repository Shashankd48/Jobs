import type { Metadata } from 'next';
import './globals.css';
import { getAllDocs } from '@/lib/docs';
import { getAllNotes } from '@/lib/notes-library';
import { buildSearchIndex } from '@/lib/search-index';
import { ProgressProvider } from '@/components/ProgressContext';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'Backend Engineering Docs — 7 YoE • Node.js, AWS, DSA & AI Systems',
  description:
    'Clean, detailed technical documentation with architecture diagrams, DSA & machine-coding labs, production code samples, security & ops handbooks, and interview Q&A reference.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const docs = getAllDocs();
  const notes = getAllNotes();
  const searchIndex = buildSearchIndex();

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ProgressProvider>
          <AppShell docs={docs} notes={notes} searchIndex={searchIndex}>
            {children}
          </AppShell>
        </ProgressProvider>
      </body>
    </html>
  );
}

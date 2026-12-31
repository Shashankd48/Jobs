import type { Metadata } from 'next';
import './globals.css';
import { getAllDocs } from '@/lib/docs';
import { getAllNotes } from '@/lib/notes-library';
import { ProgressProvider } from '@/components/ProgressContext';
import { AppShell } from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'Backend Engineering Docs — 7 YoE • Node.js, AWS & AI Systems',
  description:
    'Clean, detailed technical documentation with architecture diagrams, production code samples, edge cases, and interview Q&A reference for Senior Backend Engineers.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const docs = getAllDocs();
  const notes = getAllNotes();

  return (
    <html lang="en" className="dark">
      <body>
        <ProgressProvider>
          <AppShell docs={docs} notes={notes}>
            {children}
          </AppShell>
        </ProgressProvider>
      </body>
    </html>
  );
}

import fs from 'node:fs';
import path from 'node:path';
import { SIMPLE_GUIDES, type SimpleGuide } from './notes-simple-guides';

export interface NoteFlashcard {
  id: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  question: string;
  answer: string;
}

export interface NoteSection {
  id: string;
  title: string;
  content: string;
  inlineCards: NoteFlashcard[];
}

export interface NoteMeta {
  slug: string;
  order: number;
  title: string;
  layer: SimpleGuide['layer'];
  plainEnglish: string;
  sectionCount: number;
  flashcardCount: number;
  diagramCount: number;
  readTime: string;
}

export interface NoteFull extends NoteMeta {
  guide: SimpleGuide;
  intro: string;
  sections: NoteSection[];
  headings: Array<{ id: string; text: string; level: number }>;
  allFlashcards: NoteFlashcard[];
  rawContent: string;
}

// Reads from ./notes/ inside the project so Vercel/standalone repo builds are self-contained.
const NOTES_DIR = path.join(process.cwd(), 'notes');

function extractDifficulty(summary: string): { difficulty: NoteFlashcard['difficulty']; clean: string } {
  const s = summary.trim();
  if (s.includes('🔴')) return { difficulty: 'Hard', clean: s.replace(/🔴\s*/g, '').trim() };
  if (s.includes('🟡')) return { difficulty: 'Medium', clean: s.replace(/🟡\s*/g, '').trim() };
  if (s.includes('🟢')) return { difficulty: 'Easy', clean: s.replace(/🟢\s*/g, '').trim() };
  return { difficulty: 'Medium', clean: s.replace(/❓\s*/g, '').trim() };
}

function extractDetailsBlocks(md: string, slugPrefix: string): { cleaned: string; cards: NoteFlashcard[] } {
  const cards: NoteFlashcard[] = [];
  let idx = 0;
  const regex = /<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi;
  const cleaned = md.replace(regex, (_full, q: string, a: string) => {
    idx++;
    const { difficulty, clean } = extractDifficulty(q);
    cards.push({
      id: `${slugPrefix}-q${idx}`,
      difficulty,
      question: clean.replace(/^\*\*|\*\*$/g, '').trim(),
      answer: a.trim().replace(/^\*\*Answer:\*\*\s*/i, '').trim(),
    });
    return '';
  });
  return { cleaned: cleaned.trim(), cards };
}

function stripTopBreadcrumbs(raw: string): string {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  // Drop leading "[← ... | Master README ...]" nav line and H1 title line
  let start = 0;
  while (start < lines.length && (lines[start].trim() === '' || lines[start].trim().startsWith('[←') || lines[start].trim().startsWith('['))) {
    if (lines[start].trim().startsWith('[') && !lines[start].includes('README')) break;
    start++;
  }
  return lines.slice(start).join('\n');
}

function parseNoteFile(filename: string, order: number): NoteFull {
  const slug = filename.replace(/\.md$/, '');
  const raw = fs.readFileSync(path.join(NOTES_DIR, filename), 'utf8').replace(/\r\n/g, '\n');
  const diagramCount = (raw.match(/```mermaid/gi) || []).length;
  const wordCount = raw.split(/\s+/).filter(Boolean).length;
  const readTime = `${Math.max(4, Math.round(wordCount / 220))} min`;

  const guide: SimpleGuide = SIMPLE_GUIDES[slug] || {
    title: slug,
    layer: 'Backend Core',
    plainEnglish: 'Core engineering notes broken into interactive sections and active-recall flashcards.',
    analogyTitle: 'Mental Model',
    analogy: 'Focus on how data flows, where bottlenecks appear, and what happens when a dependency fails.',
    takeaways: [],
    oneLiner: '',
  };

  // Strip top breadcrumb line and extract H1 heading for title fallback
  const bodyNoNav = stripTopBreadcrumbs(raw).replace(/^#\s+.+\n?/, '').trim();

  // Split by level-2 headings (ignore ## inside fenced code blocks!)
  const lines = bodyNoNav.split('\n');
  let inFence = false;
  const chunks: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } = { heading: '__INTRO__', lines: [] };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      current.lines.push(line);
      continue;
    }
    if (!inFence && /^##\s+/.test(line)) {
      chunks.push(current);
      current = { heading: line.replace(/^##\s+/, '').trim(), lines: [] };
      continue;
    }
    current.lines.push(line);
  }
  chunks.push(current);

  const introRaw = chunks.find((c) => c.heading === '__INTRO__')?.lines.join('\n').trim() || '';
  const { cleaned: intro } = extractDetailsBlocks(introRaw, `${slug}-intro`);

  const sections: NoteSection[] = [];
  const allFlashcards: NoteFlashcard[] = [];
  let qCounter = 0;

  for (const ch of chunks) {
    if (ch.heading === '__INTRO__') continue;
    // Skip redundant Markdown Table of Contents & Checklist endings (UI provides real progress & nav!)
    if (/^table of contents$/i.test(ch.heading)) continue;
    if (/checklist$/i.test(ch.heading.replace(/[^\w\s]/g, '').trim())) continue;

    const rawSec = ch.lines.join('\n').replace(/\n---\s*$/, '').trim();
    const { cleaned, cards } = extractDetailsBlocks(rawSec, `${slug}-s${sections.length + 1}`);
    const reindexedCards = cards.map((c) => ({ ...c, id: `${slug}-q${++qCounter}` }));
    allFlashcards.push(...reindexedCards);

    // Skip empty section bodies that only held flashcards (they appear cleanly in Quiz Mode!)
    const id = ch.heading
      .toLowerCase()
      .replace(/[`*_~]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-');

    sections.push({
      id: id || `section-${sections.length + 1}`,
      title: ch.heading.replace(/`/g, '').trim(),
      content: cleaned,
      inlineCards: reindexedCards,
    });
  }

  // Raw full content without details blocks for continuous reader mode
  const rawWithoutDetails = extractDetailsBlocks(bodyNoNav, `${slug}-raw`).cleaned
    .replace(/##\s+Table of Contents[\s\S]*?(?=\n##\s+|$)/i, '')
    .replace(/##\s+.*Interactive Self-Check Flashcards[\s\S]*$/i, '')
    .replace(/##\s+.*Checklist[\s\S]*$/i, '')
    .trim();

  const headings: Array<{ id: string; text: string; level: number }> = [];
  let inCode = false;
  for (const line of rawWithoutDetails.split('\n')) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const m = line.match(/^(#{2,3})\s+(.+)$/);
    if (m) {
      const text = m[2].replace(/[`*]/g, '').trim();
      const id = text
        .toLowerCase()
        .replace(/[`*_~]/g, '')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim()
        .replace(/\s+/g, '-');
      headings.push({ id, text, level: m[1].length });
    }
  }

  return {
    slug,
    order,
    title: guide.title,
    layer: guide.layer,
    plainEnglish: guide.plainEnglish,
    sectionCount: sections.length,
    flashcardCount: allFlashcards.length,
    diagramCount,
    readTime,
    guide,
    intro,
    sections,
    headings,
    allFlashcards,
    rawContent: rawWithoutDetails,
  };
}

export function getAllNotes(): NoteMeta[] {
  if (!fs.existsSync(NOTES_DIR)) return [];
  const files = fs
    .readdirSync(NOTES_DIR)
    .filter((f) => /^\d{2}-.*\.md$/.test(f))
    .sort();

  return files.map((file, idx) => {
    const full = parseNoteFile(file, idx + 1);
    return {
      slug: full.slug,
      order: full.order,
      title: full.title,
      layer: full.layer,
      plainEnglish: full.plainEnglish,
      sectionCount: full.sectionCount,
      flashcardCount: full.flashcardCount,
      diagramCount: full.diagramCount,
      readTime: full.readTime,
    };
  });
}

export function getNoteBySlug(slug: string): NoteFull | null {
  const safe = path.basename(slug);
  const file = `${safe}.md`;
  const fullPath = path.join(NOTES_DIR, file);
  if (!fs.existsSync(fullPath)) return null;
  const allFiles = fs
    .readdirSync(NOTES_DIR)
    .filter((f) => /^\d{2}-.*\.md$/.test(f))
    .sort();
  const order = allFiles.indexOf(file) + 1;
  return parseNoteFile(file, order || 1);
}

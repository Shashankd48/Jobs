import fs from 'node:fs';
import path from 'node:path';

export interface DocMeta {
  slug: string;
  title: string;
  category: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  readTime: string;
  labLink?: string;
  tags: string[];
  order: number;
}

export interface DocFull extends DocMeta {
  content: string;
  headings: Array<{ id: string; text: string; level: number }>;
  flashcards: Array<{ question: string; answer: string }>;
}

const DOCS_DIR = path.join(process.cwd(), 'docs');

function parseFrontmatter(raw: string): { meta: Record<string, string | string[]>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw };
  const meta: Record<string, string | string[]> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (val.startsWith('[') && val.endsWith(']')) {
      meta[key] = val
        .slice(1, -1)
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter(Boolean);
    } else {
      meta[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  return { meta, body: match[2] };
}

export function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_~]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

function extractHeadings(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const headings: Array<{ id: string; text: string; level: number }> = [];
  let inCode = false;
  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const m = line.match(/^(#{2,3})\s+(.+)$/);
    if (m) {
      const clean = m[2].replace(/[`*]/g, '').trim();
      headings.push({ id: slugifyHeading(clean), text: clean, level: m[1].length });
    }
  }
  return headings;
}

function extractFlashcardsAndCleanBody(markdown: string) {
  const flashcards: Array<{ question: string; answer: string }> = [];
  const regex = /<details>\s*<summary>([\s\S]*?)<\/summary>\s*([\s\S]*?)<\/details>/gi;
  const cleaned = markdown.replace(regex, (_full, q: string, a: string) => {
    flashcards.push({
      question: q.trim().replace(/^\*\*|\*\*$/g, ''),
      answer: a.trim().replace(/^\*\*Answer:\*\*\s*/i, ''),
    });
    return '';
  });
  return { body: cleaned.trim(), flashcards };
}

export function getAllDocs(): DocMeta[] {
  if (!fs.existsSync(DOCS_DIR)) return [];
  const files = fs
    .readdirSync(DOCS_DIR)
    .filter((f) => f.endsWith('.md'))
    .sort();

  return files.map((file, index) => {
    const slug = file.replace(/\.md$/, '');
    const raw = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8');
    const { meta } = parseFrontmatter(raw);
    return {
      slug,
      title: (meta.title as string) || slug,
      category: (meta.category as string) || 'Backend',
      priority: ((meta.priority as string) || 'HIGH') as DocMeta['priority'],
      readTime: (meta.readTime as string) || '10 min',
      labLink: (meta.labLink as string) || undefined,
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      order: index,
    };
  });
}

export function getDocBySlug(slug: string): DocFull | null {
  const safeSlug = path.basename(slug);
  const fullPath = path.join(DOCS_DIR, `${safeSlug}.md`);
  if (!fs.existsSync(fullPath)) return null;
  const raw = fs.readFileSync(fullPath, 'utf8');
  const { meta, body } = parseFrontmatter(raw);
  const { body: cleanBody, flashcards } = extractFlashcardsAndCleanBody(body);
  const all = getAllDocs();
  const order = all.findIndex((d) => d.slug === safeSlug);

  return {
    slug: safeSlug,
    title: (meta.title as string) || safeSlug,
    category: (meta.category as string) || 'Backend',
    priority: ((meta.priority as string) || 'HIGH') as DocMeta['priority'],
    readTime: (meta.readTime as string) || '10 min',
    labLink: (meta.labLink as string) || undefined,
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    order: order >= 0 ? order : 0,
    content: cleanBody,
    headings: extractHeadings(cleanBody),
    flashcards,
  };
}

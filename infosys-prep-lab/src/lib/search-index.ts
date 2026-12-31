import { getAllDocs } from './docs';
import { getAllNotes } from './notes-library';
import { getAllVaultFiles } from './code-vault';
import { TOP_30_FAQ } from './top30-faq';
import { SCENARIO_CARDS } from './scenarios-data';
import { SITE_CATEGORIES } from './categories';

export interface SearchEntry {
  title: string;
  subtitle: string;
  kind: 'Category' | 'Top 30 FAQ' | 'Guide' | 'Study Note' | 'Q&A' | 'Code' | 'Simulator';
  href: string;
  keywords?: string;
}

const LAB_ENTRIES: SearchEntry[] = [
  { title: 'Race Condition Simulator (Stock = 1)', subtitle: 'Naive vs FOR UPDATE vs Optimistic CAS vs Atomic UPDATE', kind: 'Simulator', href: '/labs/race-condition' },
  { title: 'Redis OOM & Cache Stampede Simulator', subtitle: 'noeviction vs LRU/LFU + Singleflight + Circuit Breaker', kind: 'Simulator', href: '/labs/redis-oom' },
  { title: 'Nginx Down Outage War Room', subtitle: 'Diagnose 3 real outages with Linux commands', kind: 'Simulator', href: '/labs/nginx-incident' },
  { title: 'Rate Limiter Boundary-Burst Lab', subtitle: 'Fixed Window vs Sliding Log vs Token Bucket', kind: 'Simulator', href: '/labs/distributed' },
  { title: 'AI-First Hybrid RAG & Guardrail Lab', subtitle: 'BM25 vs Cosine vs RRF + ACL + prompt-injection block', kind: 'Simulator', href: '/labs/ai-rag' },
];

export function buildSearchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];

  for (const cat of SITE_CATEGORIES) {
    entries.push({
      title: cat.title,
      subtitle: cat.description,
      kind: 'Category',
      href: `/topics/${cat.slug}`,
      keywords: cat.shortTitle,
    });
  }

  for (const f of TOP_30_FAQ) {
    entries.push({
      title: `Q${String(f.num).padStart(2, '0')}: ${f.question.replace(/`/g, '')}`,
      subtitle: `${f.topic} • ${f.shortAnswer.replace(/[*`]/g, '').slice(0, 90)}`,
      kind: 'Top 30 FAQ',
      href: `/faq#${f.id}`,
      keywords: `${f.topic} ${f.edgeCases.join(' ')}`,
    });
  }

  for (const d of getAllDocs()) {
    entries.push({
      title: d.title,
      subtitle: `${d.category} • ${d.tags.slice(0, 5).join(', ')}`,
      kind: 'Guide',
      href: `/docs/${d.slug}`,
      keywords: d.tags.join(' '),
    });
  }

  for (const n of getAllNotes()) {
    entries.push({
      title: n.title,
      subtitle: `${n.layer} • ${n.plainEnglish.slice(0, 90)}`,
      kind: 'Study Note',
      href: `/notes/${n.slug}`,
      keywords: n.plainEnglish,
    });
  }

  for (const f of getAllVaultFiles()) {
    entries.push({
      title: f.name,
      subtitle: `${f.group} • ${f.relPath}`,
      kind: 'Code',
      href: `/code-vault`,
      keywords: `${f.relPath} ${f.summary}`,
    });
  }

  entries.push(...LAB_ENTRIES);

  for (const q of SCENARIO_CARDS) {
    entries.push({
      title: q.question.slice(0, 110),
      subtitle: `${q.category} • ${q.difficulty}`,
      kind: 'Q&A',
      href: `/scenarios`,
      keywords: `${q.category} ${q.seniorAnswer.slice(0, 100)}`,
    });
  }

  return entries;
}

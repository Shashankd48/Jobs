import { FAQ_PART_1, type FaqItem, type FaqTopic } from './faq-part1';
import { FAQ_PART_2 } from './faq-part2';

export type { FaqItem, FaqTopic };

export const TOP_30_FAQ: FaqItem[] = [...FAQ_PART_1, ...FAQ_PART_2];

export const FAQ_TOPICS: FaqTopic[] = [
  'Node.js',
  'Concurrency',
  'Caching & Redis',
  'Databases',
  'Nginx & Networking',
  'Distributed Systems',
  'Security',
  'AWS & DevOps',
  'AI-First',
];

import { LESSONS_PART_1, type SimpleLesson } from './notes-lessons-part1';
import { LESSONS_PART_2 } from './notes-lessons-part2';

export type { SimpleLesson };

export const SIMPLE_LESSONS: Record<string, SimpleLesson[]> = {
  ...LESSONS_PART_1,
  ...LESSONS_PART_2,
};

export function getSimpleLessons(slug: string): SimpleLesson[] {
  return SIMPLE_LESSONS[slug] || [];
}

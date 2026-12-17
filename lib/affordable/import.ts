import { blank, sourceFileSchema, type SourceFile, type Draft } from './profile';
import type { Segment } from '../data-contract';
export function parseTemplate(name: string, segments: string): SourceFile | null {
  if (!name.toLowerCase().endsWith('.xlsx')) return null;
  try {
    return sourceFileSchema.parse(
      JSON.parse((JSON.parse(segments) as Segment[]).map((s) => s.text).join(''))
    );
  } catch {
    return null;
  }
}
export function imported(file: SourceFile, source: { id: string; origin: string }): Draft {
  return {
    ...blank(),
    ...file.finance,
    sourceId: source.id,
    basis: [file.edition, source.origin].filter(Boolean).join(' · ').slice(0, 600),
  };
}
export function matches(name: string, file: SourceFile) {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('ru-RU');
  return norm(name) === norm(file.name);
}

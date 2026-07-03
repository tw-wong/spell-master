import type { Week, Word, DictationSentence } from "@/data/words";
import type { RawSpellingData, RawWeek } from "@/lib/dataSource";

export function adaptWeek(raw: RawWeek): Week {
  return {
    week: raw.week,
    theme: raw.title ?? `Week ${raw.week}`,
    words: (raw.words ?? []).map((w): Word => ({ word: w.text, sentence: w.sentence, difficulty: w.difficulty })),
  };
}

export function adaptDictation(raw: RawWeek): DictationSentence[] {
  return (raw.dictation ?? []).map((d): DictationSentence => ({ text: d.text, focus: d.focus }));
}

export function deriveCurrentWeek(startDate: string | undefined, weekNumbers: number[], today: Date): number {
  const min = Math.min(...weekNumbers);
  const max = Math.max(...weekNumbers);
  if (!startDate) return min;
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const n = Math.floor((t - start) / (7 * 86400000)) + 1;
  return Math.max(min, Math.min(max, n));
}

export function adaptSpellingData(raw: RawSpellingData, today: Date = new Date()) {
  const weeks = raw.weeks.map(adaptWeek);
  const dictationByWeek: Record<number, DictationSentence[]> = {};
  for (const w of raw.weeks) dictationByWeek[w.week] = adaptDictation(w);
  const currentWeekNumber = deriveCurrentWeek(raw.startDate, raw.weeks.map((w) => w.week), today);
  return { weeks, dictationByWeek, currentWeekNumber };
}

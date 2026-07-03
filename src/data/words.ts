export type Difficulty = "easy" | "medium" | "hard";
export type Word = { word: string; sentence?: string; difficulty?: Difficulty };
export type Week = { week: number; theme: string; words: Word[] };
export type DictationSentence = { text: string; focus?: string };

import { adaptSpellingData } from "@/lib/spellingAdapter";
import type { RawSpellingData } from "@/lib/dataSource";

// Populated by setSpellingData() before any screen renders (DataProvider gate).
export let weeks: Week[] = [];
export let currentWeekNumber = 1;
let dictationByWeek: Record<number, DictationSentence[]> = {};

export function setSpellingData(raw: RawSpellingData, today?: Date): void {
  const adapted = adaptSpellingData(raw, today);
  weeks = adapted.weeks;
  dictationByWeek = adapted.dictationByWeek;
  currentWeekNumber = adapted.currentWeekNumber;
}

export const getWeek = (n: number): Week =>
  weeks.find((w) => w.week === n) ?? weeks[0] ?? { week: n, theme: `Week ${n}`, words: [] };
export const getCurrentWeek = (): Week => getWeek(currentWeekNumber);
export const getDictation = (n: number): DictationSentence[] => dictationByWeek[n] ?? [];
export const hasDictation = (n: number): boolean => (dictationByWeek[n]?.length ?? 0) > 0;
export const dictationCount = (n: number): number => dictationByWeek[n]?.length ?? 0;

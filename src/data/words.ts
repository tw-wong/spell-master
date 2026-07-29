export type Difficulty = "easy" | "medium" | "hard";
export type Word = { word: string; sentence?: string; difficulty?: Difficulty; pinyin?: string };
export type Week = { week: number; theme: string; words: Word[] };
export type DictationSentence = { text: string; focus?: string };
export type LangMeta = { id: string; label: string; native: string; locale: string };

import { adaptSpellingData } from "@/lib/spellingAdapter";
import type { RawSpellingData } from "@/lib/dataSource";

let weeksByLang: Record<string, Week[]> = {};
let dictationByLangWeek: Record<string, Record<number, DictationSentence[]>> = {};
let languagesMeta: LangMeta[] = [];
let currentLanguage = "en";

// Live bindings reflect the CURRENTLY selected language (kept in sync by SessionContext).
export let weeks: Week[] = [];
export let currentWeekNumber = 1;

function refresh(): void {
  weeks = weeksByLang[currentLanguage] ?? [];
}

export function setSpellingData(raw: RawSpellingData, today?: Date): void {
  const a = adaptSpellingData(raw, today);
  weeksByLang = a.weeksByLang;
  dictationByLangWeek = a.dictationByLangWeek;
  languagesMeta = a.languages;
  currentWeekNumber = a.currentWeekNumber;
  currentLanguage = a.languages[0]?.id ?? "en";
  refresh();
}

export function setLanguage(id: string): void {
  if (weeksByLang[id]) currentLanguage = id;
  refresh();
}

export const getLanguages = (): LangMeta[] => languagesMeta;
export const getDefaultLanguage = (): string => languagesMeta[0]?.id ?? "en";
export const getCurrentLanguage = (): string => currentLanguage;

export const getWeek = (n: number): Week =>
  (weeksByLang[currentLanguage] ?? []).find((w) => w.week === n) ??
  (weeksByLang[currentLanguage] ?? [])[0] ?? { week: n, theme: `Week ${n}`, words: [] };
export const getCurrentWeek = (): Week => getWeek(currentWeekNumber);
export const getDictation = (n: number): DictationSentence[] => dictationByLangWeek[currentLanguage]?.[n] ?? [];
export const hasDictation = (n: number): boolean => (dictationByLangWeek[currentLanguage]?.[n]?.length ?? 0) > 0;
export const dictationCount = (n: number): number => dictationByLangWeek[currentLanguage]?.[n]?.length ?? 0;
export const wordCount = (n: number): number => getWeek(n).words.length;

// Language-keyed lookups: derive from an explicit language rather than the module's
// current one, so a caller holding its own language state (SessionContext) is never
// out of sync with the store's mutable currentLanguage.
export const getWeekFor = (lang: string, n: number): Week =>
  (weeksByLang[lang] ?? []).find((w) => w.week === n) ??
  (weeksByLang[lang] ?? [])[0] ?? { week: n, theme: `Week ${n}`, words: [] };
export const getDictationFor = (lang: string, n: number): DictationSentence[] =>
  dictationByLangWeek[lang]?.[n] ?? [];

// For screens (Home tabs) that need every language's count at once. Returns 0 for a
// week the language doesn't have (unlike getWeekFor, which falls back to the first week).
export const wordCountFor = (lang: string, n: number): number =>
  (weeksByLang[lang] ?? []).find((w) => w.week === n)?.words.length ?? 0;

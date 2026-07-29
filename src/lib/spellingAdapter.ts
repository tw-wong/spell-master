import type { Week, Word, DictationSentence, LangMeta } from "@/data/words";
import type { RawSpellingData, RawWeek, RawLanguage } from "@/lib/dataSource";

export function formatWeekLabel(template: string | undefined, n: number): string {
  return template ? template.replace("{n}", String(n)) : `Week ${n}`;
}

export function adaptWeek(raw: RawWeek, weekLabel?: string): Week {
  return {
    week: raw.week,
    theme: raw.title ?? formatWeekLabel(weekLabel, raw.week),
    words: (raw.words ?? []).map((w): Word => ({ word: w.text, sentence: w.sentence, difficulty: w.difficulty, pinyin: w.pinyin })),
  };
}

export function adaptDictation(raw: RawWeek): DictationSentence[] {
  return (raw.dictation ?? []).map((d): DictationSentence => ({ text: d.text, focus: d.focus }));
}

export function adaptLangMeta(raw: RawLanguage): LangMeta {
  return { id: raw.id, label: raw.label ?? raw.native, native: raw.native, locale: raw.locale ?? raw.id };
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
  const languages = raw.languages.map(adaptLangMeta);
  const weeksByLang: Record<string, Week[]> = {};
  const dictationByLangWeek: Record<string, Record<number, DictationSentence[]>> = {};
  const allWeekNumbers = new Set<number>();
  for (const lang of raw.languages) {
    weeksByLang[lang.id] = lang.weeks.map((w) => adaptWeek(w, lang.weekLabel));
    const byWeek: Record<number, DictationSentence[]> = {};
    for (const w of lang.weeks) {
      byWeek[w.week] = adaptDictation(w);
      allWeekNumbers.add(w.week);
    }
    dictationByLangWeek[lang.id] = byWeek;
  }
  const currentWeekNumber = deriveCurrentWeek(raw.startDate, [...allWeekNumbers], today);
  return { languages, weeksByLang, dictationByLangWeek, currentWeekNumber };
}

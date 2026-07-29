import {
  setSpellingData, setLanguage, getWeek, getCurrentWeek, getLanguages,
  getDefaultLanguage, hasDictation, dictationCount, wordCountFor, weeks, currentWeekNumber,
} from "./words";
import type { RawSpellingData } from "@/lib/dataSource";

const SAMPLE: RawSpellingData = { version: 2, startDate: "2026-01-05", languages: [
  { id: "en", native: "English", weeks: [
    { week: 10, words: [{ text: "through" }] },
    { week: 11, title: "Silent letters", words: [{ text: "knight" }], dictation: [{ text: "The knight." }] },
    { week: 12, words: [{ text: "because" }] },
  ] },
  { id: "zh", native: "中文", weeks: [
    { week: 10, title: "问候", words: [{ text: "你好" }, { text: "谢谢" }] },
  ] },
] };

beforeEach(() => setSpellingData(SAMPLE, new Date("2026-01-05T00:00:00Z")));

test("defaults to the first language", () => {
  expect(getDefaultLanguage()).toBe("en");
  expect(getLanguages().map((l) => l.id)).toEqual(["en", "zh"]);
  expect(weeks.map((w) => w.week)).toEqual([10, 11, 12]);
});

test("getWeek/hasDictation read the current language", () => {
  expect(getWeek(11).theme).toBe("Silent letters");
  expect(getWeek(10).words[0].word).toBe("through");
  expect(hasDictation(11)).toBe(true);
  expect(dictationCount(11)).toBe(1);
  expect(currentWeekNumber).toBe(10);
  expect(getCurrentWeek().week).toBe(10);
});

test("setLanguage switches the current language", () => {
  setLanguage("zh");
  expect(weeks.map((w) => w.week)).toEqual([10]);
  expect(getWeek(10).theme).toBe("问候");
  expect(getWeek(10).words.length).toBe(2);
  expect(hasDictation(10)).toBe(false);
});

test("setLanguage ignores an unknown language", () => {
  setLanguage("xx");
  expect(weeks.map((w) => w.week)).toEqual([10, 11, 12]); // unchanged (still en)
});

test("wordCountFor returns any language's count without switching", () => {
  expect(wordCountFor("en", 10)).toBe(1);
  expect(wordCountFor("zh", 10)).toBe(2);
  expect(wordCountFor("zh", 99)).toBe(0);
});

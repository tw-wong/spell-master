import { setSpellingData, getDictation, hasDictation, dictationCount } from "./words";
import type { RawSpellingData } from "@/lib/dataSource";

const SAMPLE: RawSpellingData = { version: 2, languages: [{ id: "en", native: "English", weeks: [
  { week: 10, words: [{ text: "through" }] },
  { week: 11, words: [{ text: "knight" }], dictation: [{ text: "The knight climbed the hill." }, { text: "Please listen." }] },
  { week: 18, dictation: [{ text: "On Tuesday, I go swimming." }] },
] }] };

beforeEach(() => setSpellingData(SAMPLE));

test("dictationCount reflects the data", () => {
  expect(dictationCount(11)).toBe(2);
  expect(dictationCount(18)).toBe(1);
  expect(dictationCount(10)).toBe(0);
});

test("hasDictation true only when the week has sentences", () => {
  expect(hasDictation(11)).toBe(true);
  expect(hasDictation(18)).toBe(true);
  expect(hasDictation(10)).toBe(false);
});

test("getDictation returns the sentences, empty when none", () => {
  expect(getDictation(18)[0].text).toBe("On Tuesday, I go swimming.");
  expect(getDictation(10)).toEqual([]);
});

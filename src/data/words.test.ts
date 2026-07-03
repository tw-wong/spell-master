import { setSpellingData, getWeek, getCurrentWeek, weeks, currentWeekNumber } from "./words";
import type { RawSpellingData } from "@/lib/dataSource";

const SAMPLE: RawSpellingData = { version: 1, startDate: "2026-01-05", weeks: [
  { week: 10, words: [{ text: "through" }] },
  { week: 11, title: "Silent letters", words: [{ text: "knight" }] },
  { week: 12, words: [{ text: "because" }] },
] };

beforeEach(() => setSpellingData(SAMPLE, new Date("2026-01-05T00:00:00Z")));

test("weeks are populated in order", () => {
  expect(weeks.map((w) => w.week)).toEqual([10, 11, 12]);
});

test("getWeek maps text->word and uses title as theme", () => {
  expect(getWeek(11).theme).toBe("Silent letters");
  expect(getWeek(10).words[0].word).toBe("through");
});

test("theme falls back to 'Week N' without a title", () => {
  expect(getWeek(10).theme).toBe("Week 10");
});

test("current week derives from startDate (start day -> first week)", () => {
  expect(currentWeekNumber).toBe(10);
  expect(getCurrentWeek().week).toBe(10);
});

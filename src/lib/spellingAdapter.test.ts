import { adaptWeek, adaptDictation, deriveCurrentWeek, adaptSpellingData, formatWeekLabel } from "./spellingAdapter";

test("adaptWeek maps text->word and title->theme", () => {
  const w = adaptWeek({ week: 3, title: "Hobbies", words: [{ text: "football" }, { text: "play piano", difficulty: "easy" }] });
  expect(w.week).toBe(3);
  expect(w.theme).toBe("Hobbies");
  expect(w.words[0].word).toBe("football");
  expect(w.words[1].difficulty).toBe("easy");
});

test("adaptWeek falls back theme to 'Week N' when no title", () => {
  expect(adaptWeek({ week: 7 }).theme).toBe("Week 7");
});

test("formatWeekLabel localizes the no-title fallback via a {n} template", () => {
  expect(formatWeekLabel("Week {n}", 30)).toBe("Week 30");
  expect(formatWeekLabel("第 {n} 周", 30)).toBe("第 30 周");
  expect(formatWeekLabel("Minggu {n}", 30)).toBe("Minggu 30");
  expect(formatWeekLabel(undefined, 7)).toBe("Week 7"); // default when no template
});

test("adaptWeek uses the language's weekLabel template, but a title still wins", () => {
  expect(adaptWeek({ week: 12 }, "第 {n} 周").theme).toBe("第 12 周");
  expect(adaptWeek({ week: 12, title: "学校生活" }, "第 {n} 周").theme).toBe("学校生活");
});

test("adaptWeek yields empty words when none", () => {
  expect(adaptWeek({ week: 18, dictation: [{ text: "Hi." }] }).words).toEqual([]);
});

test("adaptDictation maps sentences with optional focus", () => {
  expect(adaptDictation({ week: 18, dictation: [{ text: "On Tuesday, I go swimming." }] }))
    .toEqual([{ text: "On Tuesday, I go swimming.", focus: undefined }]);
});

test("deriveCurrentWeek: startDate math + clamp to range", () => {
  const nums = [1, 2, 3];
  expect(deriveCurrentWeek("2026-01-05", nums, new Date("2026-01-05T00:00:00Z"))).toBe(1); // week of start
  expect(deriveCurrentWeek("2026-01-05", nums, new Date("2026-01-13T00:00:00Z"))).toBe(2); // +8 days -> week 2
  expect(deriveCurrentWeek("2026-01-05", nums, new Date("2027-01-01T00:00:00Z"))).toBe(3); // far future -> clamp max
  expect(deriveCurrentWeek(undefined, nums, new Date())).toBe(1); // no startDate -> first
});

test("adaptWeek carries pinyin when present", () => {
  const w = adaptWeek({ week: 12, words: [{ text: "同学", pinyin: "tóng xué" }] });
  expect(w.words[0]).toEqual({ word: "同学", sentence: undefined, difficulty: undefined, pinyin: "tóng xué" });
});

test("adaptSpellingData assembles per-language weeks + dictation + languages + currentWeekNumber", () => {
  const raw = { version: 2, startDate: "2026-01-05", languages: [
    { id: "en", native: "English", weeks: [
      { week: 1, words: [{ text: "a" }] },
      { week: 2, dictation: [{ text: "Hi." }] },
    ] },
    { id: "zh", native: "中文", weeks: [
      { week: 1, title: "问候", words: [{ text: "你好", pinyin: "nǐ hǎo" }] },
    ] },
  ] };
  const out = adaptSpellingData(raw, new Date("2026-01-05T00:00:00Z"));
  expect(out.languages.map((l) => l.id)).toEqual(["en", "zh"]);
  expect(out.weeksByLang.en.map((w) => w.week)).toEqual([1, 2]);
  expect(out.weeksByLang.zh[0].theme).toBe("问候");
  expect(out.weeksByLang.zh[0].words[0].pinyin).toBe("nǐ hǎo");
  expect(out.dictationByLangWeek.en[2][0].text).toBe("Hi.");
  expect(out.currentWeekNumber).toBe(1);
});

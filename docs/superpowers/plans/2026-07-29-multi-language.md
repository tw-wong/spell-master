# Multi-language support (en/zh/ms) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add English/Chinese/Malay to the app — a multi-language `spelling-data.json`, a language-aware data layer + session, language buttons on Home + WeekPicker, and the selected language flowing into `speak()`.

**Architecture:** The store (`words.ts`) holds all languages and a **current language**; its existing single-arg getters read that current language, so no getter signature changes and no screen breaks. `SessionContext` owns the `language` React state and drives `words.setLanguage(...)` on change (keeping the module store and React in sync). A new `LanguageTabs` component switches languages on Home + WeekPicker. `speak(text, rate, lang)` already takes a lang; screens thread the session language through.

**Tech Stack:** React Native + Expo SDK 54, TypeScript, jest-expo.

## Global Constraints

- **Node:** prefix every shell command with `source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && `.
- **git identity** is `tw-wong` — plain `git commit`, no `Co-Authored-By` trailer.
- **Mechanism (note vs spec):** the spec §6 described "getters take a `lang`"; this plan instead keeps the single-arg getters reading a **store current-language** set via `SessionContext` — the same user-facing behavior with far less screen churn and `tsc` green at every task boundary. A couple of explicit `…For(lang, n)` helpers exist only where a screen needs *all* languages at once (the Home tab counts).
- **Data:** preserve the existing 37 English weeks; add Chinese + Malay dummy data (weeks 10–13, words + some dictation). `version` → `2`; weeks wrapped under `languages`.
- **Languages:** `en`/`zh`/`ms`; button labels are the `native` field (`English`/`中文`/`Melayu`); speech uses the `id` (`speak(text, rate, "zh")`).
- **Out of scope (flagged follow-ups):** the letter-tile Test for Chinese characters; pinyin display on practice/test.

---

## Task 1: JSON v2 data + schema doc

**Files:**
- Modify: `data/spelling-data.json` (restructure to `languages`, add zh/ms)
- Modify: `data/spelling-data.schema.json` (v2 shape)

- [ ] **Step 1: Restructure `data/spelling-data.json`** — run this once (wraps the existing English weeks under `languages[0]` and appends zh/ms):

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
node -e '
const fs = require("fs");
const cur = JSON.parse(fs.readFileSync("data/spelling-data.json", "utf8"));
if (!Array.isArray(cur.weeks)) { throw new Error("expected top-level weeks (already migrated?)"); }
const zh = { id:"zh", label:"Chinese", native:"中文", locale:"zh-CN", weeks:[
  { week:10, title:"水果和食物", words:[
    {text:"苹果", pinyin:"píng guǒ", sentence:"我吃了一个苹果。", difficulty:"easy"},
    {text:"香蕉", pinyin:"xiāng jiāo", sentence:"香蕉是黄色的。", difficulty:"easy"},
    {text:"面包", pinyin:"miàn bāo", sentence:"妈妈买了面包。", difficulty:"medium"},
    {text:"牛奶", pinyin:"niú nǎi", sentence:"我每天喝牛奶。", difficulty:"medium"}
  ]},
  { week:11, title:"动物朋友", words:[
    {text:"老虎", pinyin:"lǎo hǔ", sentence:"老虎住在森林里。", difficulty:"medium"},
    {text:"兔子", pinyin:"tù zi", sentence:"兔子爱吃萝卜。", difficulty:"easy"},
    {text:"大象", pinyin:"dà xiàng", sentence:"大象的鼻子很长。", difficulty:"medium"},
    {text:"蝴蝶", pinyin:"hú dié", sentence:"蝴蝶在花园里飞。", difficulty:"hard"},
    {text:"小鸟", pinyin:"xiǎo niǎo", sentence:"小鸟在树上唱歌。", difficulty:"easy"}
  ], dictation:[{text:"小鸟在树上唱歌。", focus:"注意「唱」字的写法。"}]},
  { week:12, title:"学校生活", words:[
    {text:"同学", pinyin:"tóng xué", sentence:"我的同学很友善。", difficulty:"medium"},
    {text:"老师", pinyin:"lǎo shī", sentence:"老师在教室里。", difficulty:"easy"},
    {text:"课本", pinyin:"kè běn", sentence:"请打开你的课本。", difficulty:"medium"},
    {text:"铅笔", pinyin:"qiān bǐ", sentence:"我用铅笔写字。", difficulty:"hard"},
    {text:"图书馆", pinyin:"tú shū guǎn", sentence:"我们去图书馆看书。", difficulty:"hard"}
  ], dictation:[
    {text:"我的同学在图书馆看书。", focus:"记得写句号。"},
    {text:"老师请我们打开课本。", focus:"「课本」两个字都要写清楚。"}
  ]},
  { week:13, title:"天气", words:[
    {text:"晴天", pinyin:"qíng tiān", sentence:"今天是晴天。", difficulty:"easy"},
    {text:"下雨", pinyin:"xià yǔ", sentence:"外面在下雨。", difficulty:"easy"},
    {text:"刮风", pinyin:"guā fēng", sentence:"今天刮风了。", difficulty:"medium"},
    {text:"彩虹", pinyin:"cǎi hóng", sentence:"雨后有一道彩虹。", difficulty:"hard"}
  ]}
]};
const ms = { id:"ms", label:"Malay", native:"Melayu", locale:"ms-MY", weeks:[
  { week:10, title:"Buah-buahan", words:[
    {text:"rambutan", sentence:"Rambutan itu manis.", difficulty:"medium"},
    {text:"manggis", sentence:"Saya suka makan manggis.", difficulty:"medium"},
    {text:"betik", sentence:"Betik berwarna oren.", difficulty:"easy"},
    {text:"nanas", sentence:"Nanas rasa masam.", difficulty:"easy"}
  ]},
  { week:11, title:"Haiwan di hutan", words:[
    {text:"harimau", sentence:"Harimau tinggal di hutan.", difficulty:"medium"},
    {text:"kupu-kupu", sentence:"Kupu-kupu terbang di taman.", difficulty:"hard"},
    {text:"buaya", sentence:"Buaya berada di sungai.", difficulty:"easy"},
    {text:"burung", sentence:"Burung itu berkicau.", difficulty:"easy"},
    {text:"kancil", sentence:"Kancil sangat cerdik.", difficulty:"medium"}
  ], dictation:[{text:"Harimau itu tinggal di hutan.", focus:"Perhatikan ejaan '\''harimau'\''."}]},
  { week:12, title:"Di sekolah", words:[
    {text:"sekolah", sentence:"Saya pergi ke sekolah.", difficulty:"easy"},
    {text:"cikgu", sentence:"Cikgu mengajar kami.", difficulty:"easy"},
    {text:"perpustakaan", sentence:"Kami membaca di perpustakaan.", difficulty:"hard"},
    {text:"kawan", sentence:"Kawan saya baik hati.", difficulty:"easy"},
    {text:"latihan", sentence:"Saya siapkan latihan itu.", difficulty:"medium"}
  ], dictation:[
    {text:"Cikgu mengajar kami di sekolah.", focus:"Mulakan ayat dengan huruf besar."},
    {text:"Kawan saya membaca di perpustakaan.", focus:"Jangan lupa noktah."}
  ]},
  { week:13, title:"Cuaca", words:[
    {text:"hujan", sentence:"Hujan turun dengan lebat.", difficulty:"easy"},
    {text:"panas", sentence:"Hari ini sangat panas.", difficulty:"easy"},
    {text:"mendung", sentence:"Langit kelihatan mendung.", difficulty:"medium"},
    {text:"pelangi", sentence:"Pelangi muncul selepas hujan.", difficulty:"medium"}
  ]}
]};
const out = { version:2, year:cur.year, startDate:cur.startDate, languages:[
  { id:"en", label:"English", native:"English", locale:"en-GB", weeks:cur.weeks },
  zh, ms,
]};
fs.writeFileSync("data/spelling-data.json", JSON.stringify(out, null, 2) + "\n");
console.log("migrated:", out.languages.map(l => l.id + ":" + l.weeks.length + "w").join(" "));
'
```
Expected: prints `migrated: en:37w zh:4w ms:4w` (en week count = whatever it currently is).

- [ ] **Step 2: Verify the JSON**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
node -e '
const d = JSON.parse(require("fs").readFileSync("data/spelling-data.json","utf8"));
if (d.version !== 2) throw new Error("version");
if (d.weeks) throw new Error("stray top-level weeks");
const ids = d.languages.map(l => l.id);
if (JSON.stringify(ids) !== JSON.stringify(["en","zh","ms"])) throw new Error("langs "+ids);
if (!d.languages.every(l => l.id && l.native && Array.isArray(l.weeks) && l.weeks.length)) throw new Error("lang shape");
const zh12 = d.languages.find(l=>l.id==="zh").weeks.find(w=>w.week===12);
if (!zh12.words.length || !zh12.dictation.length || !zh12.words[0].pinyin) throw new Error("zh12");
console.log("OK");
'
```
Expected: `OK`.

- [ ] **Step 3: Rewrite `data/spelling-data.schema.json`** to the v2 shape

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "$id": "https://spell-master.app/schema/spelling-data.schema.json",
  "title": "Spell Master weekly spelling & dictation data (multi-language)",
  "description": "The whole curriculum the app fetches, split by language. Each language carries its own weekly spelling words and/or dictation sentences.",
  "type": "object",
  "required": ["version", "languages"],
  "additionalProperties": false,
  "properties": {
    "version": { "type": "integer", "minimum": 2, "description": "Schema version. 2 = multi-language." },
    "year": { "type": "integer", "description": "School year (e.g. 2)." },
    "startDate": { "type": "string", "pattern": "^\\d{4}-\\d{2}-\\d{2}$", "description": "ISO date of the Monday of Week 1; drives the current-week derivation." },
    "languages": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/language" } }
  },
  "definitions": {
    "language": {
      "type": "object",
      "required": ["id", "native", "weeks"],
      "additionalProperties": false,
      "properties": {
        "id": { "type": "string", "minLength": 1, "description": "Language id used by the app and TTS (e.g. en/zh/ms)." },
        "label": { "type": "string", "minLength": 1, "description": "English name (English/Chinese/Malay)." },
        "native": { "type": "string", "minLength": 1, "description": "Button label in native script (English/中文/Melayu)." },
        "locale": { "type": "string", "minLength": 1, "description": "Speech locale (e.g. zh-CN); informational." },
        "weeks": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/week" } }
      }
    },
    "week": {
      "type": "object",
      "required": ["week"],
      "additionalProperties": false,
      "description": "One school week. Must contain at least one non-empty of words/dictation.",
      "properties": {
        "week": { "type": "integer", "minimum": 1 },
        "title": { "type": "string", "minLength": 1 },
        "words": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/word" } },
        "dictation": { "type": "array", "minItems": 1, "items": { "$ref": "#/definitions/dictation" } }
      },
      "anyOf": [{ "required": ["words"] }, { "required": ["dictation"] }]
    },
    "word": {
      "type": "object",
      "required": ["text"],
      "additionalProperties": false,
      "properties": {
        "text": { "type": "string", "minLength": 1 },
        "pinyin": { "type": "string", "minLength": 1, "description": "Optional romanisation (Chinese)." },
        "sentence": { "type": "string", "minLength": 1 },
        "difficulty": { "type": "string", "enum": ["easy", "medium", "hard"] }
      }
    },
    "dictation": {
      "type": "object",
      "required": ["text"],
      "additionalProperties": false,
      "properties": {
        "text": { "type": "string", "minLength": 1 },
        "focus": { "type": "string", "minLength": 1 }
      }
    }
  }
}
```
(The schema is reference documentation — there is no ajv test in the repo. The runtime validation lives in `fetchSpellingData` + the adapter/store tests.)

- [ ] **Step 4: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add data/spelling-data.json data/spelling-data.schema.json
git commit -m "feat: multi-language spelling-data.json v2 (en + zh/ms dummy) + schema"
```

---

## Task 2: Language-aware data layer + tests

**Files:**
- Modify: `src/lib/dataSource.ts`, `src/lib/dataSource.test.ts`
- Modify: `src/lib/spellingAdapter.ts`, `src/lib/spellingAdapter.test.ts`
- Modify: `src/data/words.ts`, `src/data/words.test.ts`

**Interfaces:**
- Produces: `RawLanguage`/`RawSpellingData.languages`; `adaptSpellingData → { languages, weeksByLang, dictationByLangWeek, currentWeekNumber }`; store `LangMeta`, `Word.pinyin`, single-arg getters reading the current language, `setLanguage(id)`, `getLanguages()`, `getDefaultLanguage()`, `wordCount(n)`, `wordCountFor(lang, n)`, live `weeks`/`currentWeekNumber`. Task 3 (SessionContext) consumes `setLanguage`/`getLanguages`/`getDefaultLanguage`; Task 4 uses `wordCountFor`.

- [ ] **Step 1: Rewrite `src/lib/dataSource.ts`**

```ts
export type RawWord = { text: string; pinyin?: string; sentence?: string; difficulty?: "easy" | "medium" | "hard" };
export type RawDictation = { text: string; focus?: string };
export type RawWeek = { week: number; title?: string; words?: RawWord[]; dictation?: RawDictation[] };
export type RawLanguage = { id: string; label?: string; native: string; locale?: string; weeks: RawWeek[] };
export type RawSpellingData = { version: number; year?: number; startDate?: string; languages: RawLanguage[] };

export const DATA_URL =
  process.env.EXPO_PUBLIC_SPELLING_DATA_URL ??
  "https://raw.githubusercontent.com/tw-wong/spell-master/main/data/spelling-data.json";

export async function fetchSpellingData(url: string = DATA_URL): Promise<RawSpellingData> {
  // A brief pause so the loading screen is seen before the app appears. Skipped under jest.
  if (!process.env.JEST_WORKER_ID) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json || !Array.isArray(json.languages) || json.languages.length === 0) {
    throw new Error("Invalid data: missing languages");
  }
  return json as RawSpellingData;
}
```

- [ ] **Step 2: Update `src/lib/dataSource.test.ts`**

```ts
import { fetchSpellingData } from "./dataSource";

function mockFetch(impl: () => Partial<Response> & { json: () => any }) {
  (global as any).fetch = jest.fn().mockResolvedValue(impl());
}

const OK = { version: 2, languages: [{ id: "en", native: "English", weeks: [{ week: 1, words: [{ text: "a" }] }] }] };

test("resolves parsed data on ok response", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve(OK) }));
  await expect(fetchSpellingData("http://x")).resolves.toEqual(OK);
});

test("throws on non-ok response", async () => {
  mockFetch(() => ({ ok: false, status: 500, json: () => Promise.resolve({}) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow("HTTP 500");
});

test("throws on missing languages", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve({ version: 2, languages: [] }) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow(/languages/i);
});

test("throws on invalid json", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.reject(new Error("bad json")) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow();
});
```

- [ ] **Step 3: Rewrite `src/lib/spellingAdapter.ts`**

```ts
import type { Week, Word, DictationSentence, LangMeta } from "@/data/words";
import type { RawSpellingData, RawWeek, RawLanguage } from "@/lib/dataSource";

export function adaptWeek(raw: RawWeek): Week {
  return {
    week: raw.week,
    theme: raw.title ?? `Week ${raw.week}`,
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
    weeksByLang[lang.id] = lang.weeks.map(adaptWeek);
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
```

- [ ] **Step 4: Update `src/lib/spellingAdapter.test.ts`**

Keep the `adaptWeek` / `adaptDictation` / `deriveCurrentWeek` tests exactly as they are, and replace the final `adaptSpellingData` test with:

```ts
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
```
(Add `adaptLangMeta` to the import line if you assert it directly — optional.)

- [ ] **Step 5: Rewrite `src/data/words.ts`**

```ts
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

// For screens (Home tabs) that need every language's count at once:
export const wordCountFor = (lang: string, n: number): number =>
  (weeksByLang[lang] ?? []).find((w) => w.week === n)?.words.length ?? 0;
```

- [ ] **Step 6: Rewrite `src/data/words.test.ts`**

```ts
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
```

- [ ] **Step 7: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0 (the getter signatures are unchanged, so `SessionContext` and every screen still compile); jest fully green. If any `dictation-data.test.ts` / `smoke.test.ts` referenced the old `RawSpellingData` shape, update its sample to the `languages` form (same edit as `words.test.ts`); do not change what it asserts.

- [ ] **Step 8: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/lib/dataSource.ts src/lib/dataSource.test.ts src/lib/spellingAdapter.ts src/lib/spellingAdapter.test.ts src/data/words.ts src/data/words.test.ts
git commit -m "feat: language-aware data layer (per-language store + current language)"
```

---

## Task 3: `SessionContext` language state

**Files:**
- Modify: `src/state/SessionContext.tsx`

**Interfaces:**
- Consumes: `setLanguage`, `getLanguages`, `getDefaultLanguage`, `getWeek`, `getDictation`, `weeks` (Task 2).
- Produces: `language`, `languages`, `setLanguage` on the session; `week` is now language-aware. Tasks 4–6 read `language`/`languages`/`setLanguage`.

- [ ] **Step 1: Rewrite `src/state/SessionContext.tsx`**

```tsx
import React, { createContext, useContext, useMemo, useState, useCallback } from "react";
import {
  currentWeekNumber, getWeek, getDictation, weeks as storeWeeks,
  setLanguage as storeSetLanguage, getLanguages, getDefaultLanguage,
  Week, LangMeta,
} from "@/data/words";
import { Status } from "@/lib/score";
import { DictationStatus, DictationDetail } from "@/lib/dictation";

type Session = {
  language: string;
  languages: LangMeta[];
  setLanguage: (id: string) => void;
  weekNumber: number;
  week: Week;
  setWeekNumber: (n: number) => void;
  statuses: Status[];
  setStatuses: React.Dispatch<React.SetStateAction<Status[]>>;
  index: number;
  setIndex: React.Dispatch<React.SetStateAction<number>>;
  dictationIndex: number;
  setDictationIndex: React.Dispatch<React.SetStateAction<number>>;
  dictationStatuses: DictationStatus[];
  setDictationStatuses: React.Dispatch<React.SetStateAction<DictationStatus[]>>;
  dictationDetails: (DictationDetail | null)[];
  setDictationDetails: React.Dispatch<React.SetStateAction<(DictationDetail | null)[]>>;
  resetDictation: () => void;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState(getDefaultLanguage());
  const languages = useMemo(() => getLanguages(), []);
  const [weekNumber, setWeekNumberRaw] = useState(currentWeekNumber);
  // `language` in the deps so the selected week re-derives when the language switches.
  const week = useMemo(() => getWeek(weekNumber), [weekNumber, language]);

  const [statuses, setStatuses] = useState<Status[]>(() => week.words.map(() => null));
  const [index, setIndex] = useState(0);

  const [dictationIndex, setDictationIndex] = useState(0);
  const [dictationStatuses, setDictationStatuses] = useState<DictationStatus[]>(
    () => getDictation(weekNumber).map(() => null),
  );
  const [dictationDetails, setDictationDetails] = useState<(DictationDetail | null)[]>(
    () => getDictation(weekNumber).map(() => null),
  );

  const resetDictation = useCallback(() => {
    const d = getDictation(weekNumber);
    setDictationStatuses(d.map(() => null));
    setDictationDetails(d.map(() => null));
    setDictationIndex(0);
  }, [weekNumber]);

  const applyWeek = useCallback((n: number) => {
    setWeekNumberRaw(n);
    setStatuses(getWeek(n).words.map(() => null));
    setIndex(0);
    const d = getDictation(n);
    setDictationStatuses(d.map(() => null));
    setDictationDetails(d.map(() => null));
    setDictationIndex(0);
  }, []);

  const setWeekNumber = useCallback((n: number) => applyWeek(n), [applyWeek]);

  const setLanguage = useCallback((id: string) => {
    storeSetLanguage(id);               // store now reflects the new language
    setLanguageState(id);
    // Keep the current week if the new language has it; otherwise fall to its first week.
    const wn = storeWeeks.some((w) => w.week === weekNumber) ? weekNumber : (storeWeeks[0]?.week ?? weekNumber);
    applyWeek(wn);
  }, [weekNumber, applyWeek]);

  const value = useMemo(
    () => ({
      language, languages, setLanguage,
      weekNumber, week, setWeekNumber,
      statuses, setStatuses, index, setIndex,
      dictationIndex, setDictationIndex,
      dictationStatuses, setDictationStatuses,
      dictationDetails, setDictationDetails,
      resetDictation,
    }),
    [language, languages, setLanguage, weekNumber, week, setWeekNumber, statuses, index, dictationIndex, dictationStatuses, dictationDetails, resetDictation],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used within SessionProvider");
  return v;
}
```

- [ ] **Step 2: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0; jest green. No screen changed yet; the language plumbing is in place.

- [ ] **Step 3: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/state/SessionContext.tsx
git commit -m "feat: SessionContext language state + setLanguage (language-aware week)"
```

---

## Task 4: `LanguageTabs` component + Home

**Files:**
- Create: `src/components/LanguageTabs.tsx`
- Modify: `src/screens/HomeScreen.tsx`

**Interfaces:**
- Consumes: `LangMeta`, `useSession` (`language`/`languages`/`setLanguage`), `wordCountFor`, `theme`/`palette`.
- Produces: `LanguageTabs`. Task 5 reuses it (compact).

- [ ] **Step 1: Create `src/components/LanguageTabs.tsx`**

```tsx
import { Pressable, Text, View, StyleSheet } from "react-native";
import { theme } from "@/theme/tokens";
import type { LangMeta } from "@/data/words";

export function LanguageTabs({ langs, value, onChange, counts, compact = false }: {
  langs: LangMeta[];
  value: string;
  onChange: (id: string) => void;
  counts?: Record<string, number>;
  compact?: boolean;
}) {
  const h = compact ? 52 : 62;
  return (
    <View accessibilityRole="tablist" style={styles.row}>
      {langs.map((l) => {
        const active = l.id === value;
        return (
          <View key={l.id} style={[styles.shell, { height: h + (active ? 5 : 0) }]}>
            {active && <View style={[styles.ledge, { height: h }]} />}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={l.label}
              onPress={() => onChange(l.id)}
              style={({ pressed }) => [
                styles.face,
                { height: h, top: active && pressed ? 3 : 0 },
                active
                  ? { backgroundColor: theme.color.brand, borderColor: theme.color.brand }
                  : { backgroundColor: theme.color.card, borderColor: theme.color.border },
              ]}
            >
              <Text numberOfLines={1} style={[styles.label, { fontSize: compact ? 16 : 18, color: active ? "#fff" : theme.color.textStrong }]}>
                {l.native}
              </Text>
              {counts && !compact && (
                <Text style={[styles.count, { color: active ? "rgba(255,255,255,0.82)" : theme.color.textMuted }]}>
                  {counts[l.id] ?? 0} words
                </Text>
              )}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  shell: { flex: 1, minWidth: 0, justifyContent: "flex-start" },
  ledge: {
    position: "absolute", left: 0, right: 0, top: 5,
    borderRadius: theme.radius.pill, backgroundColor: theme.color.brandLedge,
  },
  face: {
    borderRadius: theme.radius.pill, borderWidth: 2,
    alignItems: "center", justifyContent: "center", gap: 1, paddingHorizontal: 6,
  },
  label: { fontFamily: theme.font.display.bold, lineHeight: 20 },
  count: { fontFamily: theme.font.body.black, fontSize: 11.5 },
});
```

- [ ] **Step 2: Wire `LanguageTabs` into `src/screens/HomeScreen.tsx`**

Add the imports:
```tsx
import { LanguageTabs } from "@/components/LanguageTabs";
import { wordCountFor } from "@/data/words";
```
Change the session destructure and add the counts:
```tsx
  const { week, statuses, language, languages, setLanguage, weekNumber } = useSession();
  const counts = Object.fromEntries(languages.map((l) => [l.id, wordCountFor(l.id, weekNumber)]));
```
Insert the chooser right under the `hello` line (before the "This week" `Card`):
```tsx
      <Text style={styles.hello}>Hello! Ready to practise?</Text>

      <Text style={styles.chooseLabel}>CHOOSE A LANGUAGE</Text>
      <LanguageTabs langs={languages} value={language} onChange={setLanguage} counts={counts} />
```
Add the label style to the `StyleSheet`:
```tsx
  chooseLabel: { fontFamily: theme.font.body.black, fontSize: 12, letterSpacing: 1, color: theme.color.textMuted, marginTop: 16, marginBottom: 8 },
```
(Everything else on Home already reads `week`/`statuses` from the session, so the card, progress, dictation card, and buttons follow the selected language automatically. Reduce the `Card`'s `marginTop` to `4` if the spacing looks tight — cosmetic.)

- [ ] **Step 3: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0; jest green.

- [ ] **Step 4: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/components/LanguageTabs.tsx src/screens/HomeScreen.tsx
git commit -m "feat: LanguageTabs component + language chooser on Home"
```

---

## Task 5: WeekPicker language buttons

**Files:**
- Modify: `src/screens/WeekPicker.tsx`

- [ ] **Step 1: Wire the compact `LanguageTabs` into `src/screens/WeekPicker.tsx`**

Add the import:
```tsx
import { LanguageTabs } from "@/components/LanguageTabs";
```
Change the session destructure:
```tsx
  const { weekNumber, setWeekNumber, language, languages, setLanguage } = useSession();
```
Insert the compact chooser between the `subtitle` and the `ScrollView`:
```tsx
      <Text style={styles.subtitle}>Catch up on a missed week or look ahead.</Text>

      <LanguageTabs langs={languages} value={language} onChange={setLanguage} compact />

      <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 12, paddingTop: 12 }}>
```
The week list already reads `weeks` / `hasDictation` / `dictationCount` from the store, which now reflect the selected language — because `WeekPicker` consumes `language` from the session, it re-renders on a language switch and reads the new `weeks`. No other change needed. (Add `paddingTop: 12` to the `ScrollView` content as shown so the list clears the new tabs.)

- [ ] **Step 2: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0; jest green.

- [ ] **Step 3: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/screens/WeekPicker.tsx
git commit -m "feat: language chooser on the WeekPicker"
```

---

## Task 6: Speak in the selected language

**Files:**
- Modify: `src/lib/audioController.ts`, `src/lib/audioController.test.ts`
- Modify: `src/hooks/useAudio.ts`
- Modify: `src/screens/PracticeScreen.tsx`, `src/screens/DictationPractice.tsx`, `src/screens/TestScreen.tsx`, `src/screens/DictationTest.tsx`

**Interfaces:**
- Consumes: `speak(text, rate, lang)` (already lang-aware), `useSession().language`.
- Produces: `audioController.request(text, rate?, lang?)`, `useAudio().request(text, rate?, lang?)`.

- [ ] **Step 1: Thread `lang` through `src/lib/audioController.ts`**

In `createAudioController`, widen `speakFn` and `request`:
```ts
export function createAudioController(
  onStatus: (status: AudioStatus) => void,
  speakFn: (text: string, rate?: number, lang?: string) => Promise<SpeakOutcome> = speak,
) {
  // ...unchanged...
  function request(text: string, rate = 0.85, lang = "en"): Promise<void> {
    clearTimer();
    const id = ++reqId;
    onStatus("loading");
    return speakFn(text, rate, lang)
      .then((outcome) => {
        // ...unchanged body...
      })
      .catch(() => { if (id === reqId) onStatus("error"); });
  }
  // ...unchanged...
}
```
(Only the `speakFn` type, the `request` signature, and the `speakFn(text, rate, lang)` call change; everything else — `reqId`, the timer, `dispose` — is unchanged.)

- [ ] **Step 2: Add one `audioController.test.ts` case** (keep all existing tests)

```ts
it("passes the language through to speak", async () => {
  const statuses: AudioStatus[] = [];
  const speakFn = jest.fn(async () => "api" as const);
  const c = createAudioController((s) => statuses.push(s), speakFn);
  await c.request("你好", 0.85, "zh");
  expect(speakFn).toHaveBeenCalledWith("你好", 0.85, "zh");
});
```

- [ ] **Step 3: Thread `lang` through `src/hooks/useAudio.ts`**

```ts
  const request = (text: string, rate?: number, lang?: string) => {
    void ref.current!.request(text, rate, lang);
  };
```
(Only the `request` wrapper signature changes.)

- [ ] **Step 4: Pass the session language at the call sites**

- `src/screens/PracticeScreen.tsx`: destructure `language` from `useSession()`, and pass it:
  ```tsx
  onPress={() => word.request(item.word, undefined, language)}
  ```
  ```tsx
  onPress={() => sentence.request(item.sentence!, undefined, language)}
  ```
- `src/screens/DictationPractice.tsx`: destructure `language`; hero → `sentence.request(item.text, undefined, language)`; the word chips → `speak(w.replace(/[^A-Za-z']/g, ""), 0.85, language)`; the two pills → `speak(item.text, 0.85, language)` and `speak(item.text, 0.55, language)`.
- `src/screens/TestScreen.tsx`: destructure `language`; each `speak(target)` → `speak(target, 0.85, language)`.
- `src/screens/DictationTest.tsx`: destructure `language`; `speak(target)` → `speak(target, 0.85, language)`, and the "slower" `speak(target, 0.55)` → `speak(target, 0.55, language)`.

(Where a call omits the rate today, keep the same rate — `0.85` normal, `0.55` slower — and add `language` as the third argument. Every screen already uses `useSession()`, so `language` is available.)

- [ ] **Step 5: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0; jest green (the new audioController case + all prior).

- [ ] **Step 6: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/lib/audioController.ts src/lib/audioController.test.ts src/hooks/useAudio.ts src/screens/PracticeScreen.tsx src/screens/DictationPractice.tsx src/screens/TestScreen.tsx src/screens/DictationTest.tsx
git commit -m "feat: speak words in the selected language across practice/test/dictation"
```

- [ ] **Step 7: [HUMAN] Verify on a device / simulator**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx expo start
```
On **Home**: three language pills (English / 中文 / Melayu) with per-language word counts; tapping 中文 switches the card to Chinese (学校生活 …) and the counts/active pill update. On the **WeekPicker**: the compact pills switch the week list between languages (English weeks vs 水果和食物 / 学校生活 …). Enter **Practice** in 中文 and confirm the word is **spoken in Chinese** (needs the deployed TTS Worker; otherwise the native zh-CN fallback speaks). Switch back to English and confirm everything reverts.

---

## Self-Review (completed by plan author)

**Spec coverage:** JSON v2 `languages[]` + `pinyin` + schema (§3) → Task 1. Preserve 37 en + add zh/ms dummy with words+dictation (§4) → Task 1 script. Data pipeline: dataSource `languages` + validation, adapter per-language, store per-language + `setLanguage`/`getLanguages`/`wordCountFor` (§5) → Task 2. SessionContext language facade, default en, language-aware week + reset on switch (§6) → Task 3. LanguageTabs + Home (counts) + WeekPicker (compact) (§8) → Tasks 4–5. Speech: session language into `speak` via `useAudio`/`audioController` + the four screens (§7) → Task 6. Testing: adapter/store/dataSource + audioController lang (§9) → Tasks 2, 6. Out-of-scope (letter-tile for Chinese, pinyin display) → untouched. ✓

**Placeholder scan:** No TBD/TODO. The data-layer, SessionContext, and LanguageTabs code is complete; the screen edits are precise anchored edits against the current files; the migration script is a complete, runnable one-shot. The `…` in JSON appears only inside the design-illustrative spec, not this plan. ✓

**Type/name consistency:** `RawLanguage`/`RawSpellingData.languages` (Task 2 dataSource) feed `adaptSpellingData` (Task 2 adapter) whose `{ languages, weeksByLang, dictationByLangWeek, currentWeekNumber }` shape is consumed by `words.ts` (Task 2). `LangMeta`/`Word.pinyin` are declared in `words.ts` and imported by the adapter and `LanguageTabs`. `setLanguage`/`getLanguages`/`getDefaultLanguage`/`getWeek`/`getDictation`/`weeks` are consumed by `SessionContext` (Task 3) with the exact names Task 2 exports. `useSession().language`/`languages`/`setLanguage` (Task 3) are consumed by Home (Task 4), WeekPicker (Task 5), and the speech screens (Task 6). `wordCountFor(lang, n)` (Task 2) is used only by Home (Task 4). `request(text, rate?, lang?)` is consistent across `audioController`, `useAudio`, and the call sites (Task 6). The single-arg getters are unchanged, so every unmodified screen keeps compiling. ✓

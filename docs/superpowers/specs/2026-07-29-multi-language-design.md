# Multi-language support (English / Chinese / Malay) — Design

**Date:** 2026-07-29
**Owner:** TW
**Branch:** `feature/multi-language`

---

## 1. Goal

Add three languages — **English, Chinese (Mandarin), Malay** — that the child chooses
with language buttons on the **Home** and **WeekPicker** screens. Each language ships its
own weekly lists (words and/or dictation). Selecting a language switches the whole app to
that language's content, and words are spoken in that language.

Two parts, as requested:
1. **Change the `spelling-data.json` schema** to a multi-language format.
2. **Fit it into the new UI** — language buttons on Home + WeekPicker.

Plus (agreed): wire the selected language into `speak()` so Chinese/Malay are spoken
correctly.

## 2. Decisions (agreed)

| Decision | Choice |
|---|---|
| Schema | Wrap weeks under a top-level `languages: [{ id, label, native, locale, weeks }]`. `version` → `2`. Dictation stays nested per week; `pinyin?` added to words. |
| Data content | **Preserve the existing 37-week English list.** Add **Chinese + Malay dummy data** (from the design's `data.js`, weeks 10–13) — with both words **and** dictation so the WeekPicker chips + dictation flow are exercised. Week counts differ per language; that's fine. |
| Speech | **Include** it: the selected language's id flows into `speak(text, rate, lang)` (`en`/`zh`/`ms`), so the Worker uses the right voice. |
| Language state | Lives in `SessionContext` (React state), default **English**. `SessionContext` becomes the language-aware facade the screens read from. |
| UI | A new `LanguageTabs` component (RN port of the design's candy pills) on **Home** (with per-language word counts) and **WeekPicker** (compact, no counts). |

## 3. JSON schema v2

```json
{
  "version": 2,
  "year": 2,
  "startDate": "2026-01-05",
  "languages": [
    {
      "id": "en", "label": "English", "native": "English", "locale": "en-GB",
      "weeks": [
        { "week": 12, "title": "Everyday words",
          "words": [{ "text": "because", "sentence": "…", "difficulty": "medium" }],
          "dictation": [{ "text": "…", "focus": "…" }] }
      ]
    },
    { "id": "zh", "label": "Chinese", "native": "中文", "locale": "zh-CN",
      "weeks": [ { "week": 12, "title": "学校生活",
        "words": [{ "text": "同学", "pinyin": "tóng xué", "sentence": "…", "difficulty": "medium" }],
        "dictation": [{ "text": "…", "focus": "…" }] } ] },
    { "id": "ms", "label": "Malay", "native": "Melayu", "locale": "ms-MY", "weeks": [ … ] }
  ]
}
```
- Each `language`: `id` (`en`/`zh`/`ms`), `label` (English name), `native` (button label), `locale` (informational), `weeks` (≥1).
- Each `week`: `week` (int), optional `title`, `words[]` (`{ text, pinyin?, sentence?, difficulty? }`), optional `dictation[]` (`{ text, focus? }`) — same shape as today, now per language.
- `data/spelling-data.schema.json` updated to require `languages` (non-empty, each with ≥1 week); ajv-validated in the existing schema test.

## 4. Data content

- **`en`**: the current 37 weeks, unchanged.
- **`zh`**: the design's Chinese sample — weeks 10–13 (水果和食物 / 动物朋友 / 学校生活 / 天气),
  words with `pinyin`, plus dictation for weeks 11–12.
- **`ms`**: the design's Malay sample — weeks 10–13 (Buah-buahan / Haiwan di hutan / Di
  sekolah / Cuaca), plus dictation for weeks 11–12.

## 5. Data pipeline

### `src/lib/dataSource.ts`
- New Raw types: `RawWord { text, pinyin?, sentence?, difficulty? }`;
  `RawLanguage { id, label, native, locale, weeks: RawWeek[] }`;
  `RawSpellingData { version, year?, startDate?, languages: RawLanguage[] }`.
- `fetchSpellingData` validates `Array.isArray(json.languages) && json.languages.length > 0`
  (was `weeks`).

### `src/lib/spellingAdapter.ts`
- `adaptSpellingData(raw, today)` → `{ languages: LangMeta[], weeksByLang: Record<string, Week[]>, dictationByLangWeek: Record<string, Record<number, DictationSentence[]>>, currentWeekNumber }`.
- `LangMeta = { id: string; label: string; native: string; locale: string }`.
- `deriveCurrentWeek` unchanged, fed the **union** of all languages' week numbers.

### `src/data/words.ts`
- Store keyed by language. `setSpellingData(raw)` fills `weeksByLang`, `dictationByLangWeek`,
  `languages`, `currentWeekNumber`, `defaultLanguage` (first language id).
- Getters take a `lang`: `getWeeks(lang)`, `getWeek(lang, n)`, `getCurrentWeek(lang)`,
  `getDictation(lang, n)`, `hasDictation(lang, n)`, `dictationCount(lang, n)`,
  `wordCount(lang, n)`. Plus `getLanguages()`, `getDefaultLanguage()`, `currentWeekNumber`.
- Each getter falls back safely (unknown lang → default; unknown week → that language's
  first week / empty).

## 6. State — `SessionContext` as the language-aware facade

- New: `language: string` (default `getDefaultLanguage()`), `languages: LangMeta[]`,
  `setLanguage(id)`.
- Existing week state becomes language-aware: `week = getWeek(language, weekNumber)`.
- `setLanguage(id)`: switch language, **clamp `weekNumber`** to a valid week of the new
  language (keep it if present, else that language's `currentWeekNumber`, else its first
  week), and reset `statuses`/`index`/dictation state for the new selection.
- **Exposes language-bound accessors** so screens don't thread `lang` themselves:
  `weeks` (current language's list), `hasDictation(n)`, `dictationCount(n)`,
  `getDictation(n)`, `wordCount(n)`, `currentWeekNumber`.
- Screens that currently import store getters directly (WeekPicker, Home, Welcome,
  Results, Test, DictationResults, DictationTest, DictationPractice, Practice) switch to
  the session-bound versions. This is the mechanical ripple that makes the whole app
  language-aware.

## 7. Speech wiring

- `speak(text, rate, lang)` already accepts `lang` (`en`/`zh`/`ms`). Thread the session's
  `language` into every speak path:
  - `useAudio().request(text, rate?, lang?)` → `audioController.request(..., lang)` →
    `speakFn(text, rate, lang)`. (Small param addition; existing calls default to `"en"`.)
  - `PracticeScreen` / `DictationPractice` (hero via `useAudio`, plus DictationPractice's
    word-chips + pills via direct `speak`) pass `language`.
  - `TestScreen` / `DictationTest` direct `speak(target, …)` calls pass `language`.
- Result: 中文 selected → `speak(word, rate, "zh")` → Worker `?lang=zh` (Chinese voice) and
  native fallback `zh-CN`.

## 8. UI

### `LanguageTabs` — `src/components/LanguageTabs.tsx`
RN port of `LanguageTabs.jsx`: a row of equal-width candy pills, one per language.
Props `{ langs, value, onChange, counts?, compact? }`.
- Active: brand fill, white `native` label, brand border + purple-700 ledge, press dip.
- Inactive: paper fill, ink-900 label, border, no ledge.
- `counts` (Home only) shows `"{n} words"` under the label; compact (WeekPicker) hides it,
  smaller height. Uses the app's existing candy-button ledge technique.

### Home (`src/screens/HomeScreen.tsx`)
Add `<LanguageTabs>` (with per-language current-week word counts) under the "Choose a
language" label; the This-week card, progress, and buttons read the selected language's
content (already via `useSession`). `setLanguage` on tab press.

### WeekPicker (`src/screens/WeekPicker.tsx`)
Add a compact `<LanguageTabs>` under the title; the week list, chips, and current/selected
highlighting read `session.weeks` / bound accessors for the selected language.

## 9. Testing

- **Schema** (ajv): the new `spelling-data.json` validates against the v2 schema (existing
  test, updated).
- **Adapter** (`spellingAdapter.test.ts`): multi-language raw → `weeksByLang` /
  `dictationByLangWeek` / `languages` / `currentWeekNumber`; per-language mapping incl.
  `pinyin`.
- **Store** (`words.test.ts`): `getWeek`/`getDictation`/`hasDictation`/`dictationCount`/
  `wordCount` per language + fallbacks (unknown lang/week); `getLanguages`.
- **audioController**: `request` threads `lang` to `speakFn` (extend existing tests).
- **speech**: `speak(text, rate, "zh")` builds the `zh` URL / native locale (existing
  helper tests already cover `buildTtsUrl`/`nativeLocale` for zh/ms).
- tsc 0; full jest green. Component/screen visuals are the [HUMAN] device check.

## 10. Out of scope (flagged follow-ups)

- **Letter-tile spelling Test for Chinese** — Chinese words are characters, not letters, so
  the tile test doesn't apply (same class of issue as multi-word phrases). The Test screen
  will show Chinese words but the tile interaction isn't meaningful for hanzi. A later task
  adapts the Test for character/phrase input.
- **Pinyin display** on practice/test — the schema carries `pinyin`, but showing it under
  characters is a later polish.
- Adding *real* Chinese/Malay curriculum (this ships dummy data).
- Per-language `startDate` / current-week (one global current week across languages).

## 11. Prerequisites & risks

1. The TTS Worker must accept `lang=zh`/`ms` (it does — the allow-list is `en`/`zh`/`ms`)
   and be deployed for the API voice; otherwise the native fallback speaks (zh-CN/ms-MY).
2. The getter-signature change ripples across ~9 screens — mechanical, but broad; the
   `SessionContext` facade contains most of it.
3. Device verification (language switching, per-language content, spoken language) is
   manual. [HUMAN]

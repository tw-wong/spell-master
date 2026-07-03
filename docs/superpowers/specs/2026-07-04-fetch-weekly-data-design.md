# Fetch Weekly Data + Loading/Error Screens — Design

**Date:** 2026-07-04
**Owner:** TW
**Branch:** `feature/fetch-weekly-data`
**Source of truth:** design project `6f0ec147-…` — `ui_kits/spell-master-app/LoadingScreen.jsx`
+ `AppShell.jsx`; the committed `data/spelling-data.json` + its schema.

---

## 1. Goal

Replace the app's hardcoded sample word data with the real 37-week curriculum
**fetched** from `data/spelling-data.json`, and add the designed **loading** and
**error** screens around that fetch (with retry). Decisions (agreed): remote fetch
with an error screen on failure (no offline fallback yet); week-switch is instant
(single file, no per-week fetch).

## 2. Data source — `src/lib/dataSource.ts`

- `DATA_URL` default: `https://raw.githubusercontent.com/tw-wong/spell-master/main/data/spelling-data.json`
  (the repo is public). Overridable via `process.env.EXPO_PUBLIC_SPELLING_DATA_URL`
  so a real backend can be swapped in without code change.
- `fetchSpellingData(url = DATA_URL): Promise<RawSpellingData>`:
  - `const res = await fetch(url)`; if `!res.ok` throw `Error("HTTP " + res.status)`.
  - `const json = await res.json()` (throws on bad JSON).
  - light shape validation: `json.weeks` is a non-empty array; throw on failure.
  - returns the parsed `RawSpellingData`.
- Raw types mirror the schema: `RawSpellingData { version; year?; startDate?; weeks: RawWeek[] }`,
  `RawWeek { week; title?; words?: RawWord[]; dictation?: RawDictation[] }`,
  `RawWord { text; sentence?; difficulty? }`, `RawDictation { text; focus? }`.

## 3. Adapter — `src/lib/spellingAdapter.ts` (pure, TDD)

- `adaptWeek(raw: RawWeek): Week` — `{ week, title?, words: Word[] }` where
  `Word = { word: text, sentence?, difficulty? }` (maps `text`→`word`).
- `adaptDictation(raw: RawWeek): DictationSentence[]` — `raw.dictation ?? []`
  (`{ text, focus? }`).
- `deriveCurrentWeek(startDate: string | undefined, weekNumbers: number[], today: Date): number`
  — `startDate` present → `clamp(floor((today − startDate)/7ms)+1, min, max)`; absent →
  first (smallest) week number.
- `adaptSpellingData(raw): { weeks: Week[]; dictationByWeek: Record<number, DictationSentence[]>; currentWeekNumber: number }`.

## 4. Data store — refactor `src/data/words.ts`

- Remove the hardcoded `WEEKS`/`DICTATION`. Keep the exported **types**
  (`Word`, `Week`, `DictationSentence`, `Difficulty`) but make `Week.title?`,
  `Word.sentence?`, `Word.difficulty?`, `DictationSentence.focus?` optional.
- In-memory store populated by `setSpellingData(raw: RawSpellingData): void` (calls the
  adapter, fills the store).
- Same accessor API so consumer screens barely change:
  - `export let weeks: Week[] = []`
  - `export let currentWeekNumber = 1`
  - `getWeek(n)`, `getCurrentWeek()`, `getDictation(n)`, `hasDictation(n)`, `dictationCount(n)`.
- `weeks`/`currentWeekNumber` are live-binding `let` exports reassigned inside
  `setSpellingData`. **Invariant:** `setSpellingData` runs before any screen renders
  (guaranteed by the DataProvider gate, §5), so consumers read populated values.

## 5. Load gate — `src/state/DataProvider.tsx` + LoadingScreen

- `DataProvider`: on mount runs `load()` = status `"loading"` →
  `fetchSpellingData()` → success: `setSpellingData(raw)`, status `"ready"`; failure:
  status `"error"`. Exposes `retry()` (re-runs `load`).
  - status `loading` → `<LoadingScreen state="loading" />`
  - status `error` → `<LoadingScreen state="error" onRetry={retry} />`
  - status `ready` → `{children}`
- `app/_layout.tsx` wrapping order becomes: `useFonts` gate → `SafeAreaProvider` →
  **`DataProvider`** → `SessionProvider` → `StatusBar` + `Stack`. (Fonts first so the
  loading screen's text renders in-brand; data ready before Session initializes.)
- `src/screens/LoadingScreen.tsx` — ports the design's two states:
  - **loading:** cream→lavender radial background; a spinning ring (rotate loop) around
    the floating `Logo` (translateY loop); "Getting this week's words" (Fredoka 24);
    three bouncing dots (staggered); a shimmering skeleton week-card at the bottom.
  - **error:** coral tinted circle with `cloud-off` icon; "We couldn't get the words"
    (Fredoka); "Check the internet and try again." (Nunito muted); a full-width primary
    **Try again** button (`rotate-ccw` icon) calling `onRetry`.
  - Animations via RN `Animated` loops; all entrance/loop motion disabled when
    `AccessibilityInfo.isReduceMotionEnabled()` is true (static fallback).
- New icon: `cloud-off` → lucide `CloudOff` (added to `Icon.tsx`).

## 6. Screen adaptations

- **Week title:** `Home`, `Welcome`, `WeekPicker` show `week.title ?? "Week " + week.week`
  (was `week.theme`).
- **WeekPicker:** pencil chip becomes conditional on `words.length > 0` (dictation-only
  weeks exist now). Ear/star unchanged.
- **Dictation-only weeks (required):** `Home` and `Welcome` render the **word actions
  only when `week.words.length > 0`**, and the **dictation entry only when
  `hasDictation`**. So:
  - words-only week → Practise words / Take the test (no dictation card).
  - dictation-only week → the Dictation entry is the primary action; word buttons hidden.
  - Welcome's "Let's practise!" routes to `/practice` when the week has words, else to
    `/dictation`. If a week somehow has neither, Home shows a gentle "No words this week"
    empty state (defensive; shouldn't occur given the data).
- **Practice:** hide the example-sentence card when `item.sentence` is absent.
- **DictationPractice:** hide the gold focus-hint chip when `item.focus` is absent.

## 7. Known limitation (flagged, NOT fixed here)

Some spelling items are phrases ("eat ice cream"). The letter-tile Test tokenises into
single characters and will include spaces — it runs but reads oddly for phrases. Fixing
the Test for phrases (e.g. word-by-word tiles or a typed mode) is a separate task.

## 8. Testing

- **Unit (TDD)** `src/lib/spellingAdapter.test.ts`: `adaptWeek` maps `text`→`word` and
  carries optional fields; `deriveCurrentWeek` (startDate math + clamp to range; absent →
  first week); `adaptSpellingData` shape incl. `dictationByWeek` and derived current week.
- **Unit** `src/lib/dataSource.test.ts`: mock global `fetch` — resolves parsed data on ok;
  throws on `!res.ok`; throws on invalid JSON; throws on missing `weeks`.
- **Manual/web:** launch → loading screen → app populated with the real 37-week data
  (spelling weeks show Practise/Test; browse to a dictation-only week → dictation entry,
  no word buttons; WeekPicker chips correct). Point `DATA_URL` at a bad URL → error
  screen → **Try again** recovers when restored.

## 9. Out of scope

- Offline caching / bundled fallback (PRD's offline-first is a later enhancement).
- Per-week loading transitions (week-switch is instant).
- Fixing the letter-tile Test for phrases (§7).
- Setting the real `startDate` (teacher does this in the data file).

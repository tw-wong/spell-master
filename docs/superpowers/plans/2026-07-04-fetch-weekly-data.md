# Fetch Weekly Data + Loading/Error Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fetch the real 37-week curriculum from the committed `data/spelling-data.json` (via its public raw URL) with designed loading/error/retry screens, replacing the hardcoded sample data.

**Architecture:** A pure fetch module + a pure adapter (raw JSON → app model) feed an in-memory store in `src/data/words.ts` (same accessor API, populated by `setSpellingData`). A `DataProvider` gate loads the data on launch and shows the loading/error screens; the rest of the app renders only once data is ready. Screens adapt to real data (no example sentences, dictation-only weeks).

**Tech Stack:** React Native + Expo SDK 54, TypeScript, expo-router, lucide-react-native, jest-expo. Styling via `@/theme/tokens` + StyleSheet.

## Global Constraints

- **Node:** prefix every command with `source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && `.
- **Git identity** is `tw-wong` in repo config — plain `git commit`. Branch `feature/fetch-weekly-data`.
- **Data URL:** `https://raw.githubusercontent.com/tw-wong/spell-master/main/data/spelling-data.json`, overridable via `process.env.EXPO_PUBLIC_SPELLING_DATA_URL`.
- **Fetch fails → error screen + retry** (no offline fallback). Week-switch is **instant** (single fetched file).
- **Invariant:** `setSpellingData` runs (via DataProvider) before any screen renders, so the `words.ts` store is populated. Relies on ESM live bindings for `weeks`/`currentWeekNumber` (babel/Metro preserve `export let`).
- Styling `@/theme/tokens` + StyleSheet; `@/` alias; British spelling; no emoji. Reduced-motion respected on the loading animations.
- Copy verbatim from the design: loading "Getting this week's words"; error "We couldn't get the words" / "Check the internet and try again." / "Try again".

---

## Task 1: Relax data types + guard the sentence/focus consumers

**Files:**
- Modify: `src/data/words.ts` (types only)
- Modify: `src/screens/PracticeScreen.tsx`
- Modify: `src/screens/DictationPractice.tsx`

**Interfaces:**
- Produces: `Word.sentence?`, `Word.difficulty?`, `DictationSentence.focus?` become optional. Practice/DictationPractice render those elements only when present.

- [ ] **Step 1: Make the fields optional in `src/data/words.ts`**

Change the type declarations (leave the hardcoded data as-is for now — it still supplies the fields):
```ts
export type Difficulty = "easy" | "medium" | "hard";
export type Word = { word: string; sentence?: string; difficulty?: Difficulty };
export type DictationSentence = { text: string; focus?: string };
```

- [ ] **Step 2: Guard the example-sentence card in `src/screens/PracticeScreen.tsx`**

Replace the `<Card tone="tint" … style={styles.sentence}>…</Card>` block with a conditional (only when `item.sentence` exists — this also narrows the type for `speak`):
```tsx
        {item.sentence ? (
          <Card tone="tint" pad="md" elevation="none" style={styles.sentence}>
            <Pressable onPress={() => speak(item.sentence!)} accessibilityLabel="Hear the sentence" style={styles.playBtn}>
              <Icon name="play" size={20} color={theme.color.brand} />
            </Pressable>
            <Text style={styles.sentenceText}>{item.sentence}</Text>
          </Card>
        ) : null}
```

- [ ] **Step 3: Guard the focus-hint chip in `src/screens/DictationPractice.tsx`**

Replace the `<View style={styles.focus}>…</View>` block with:
```tsx
        {item.focus ? (
          <View style={styles.focus}>
            <Icon name="lightbulb" size={18} color={theme.color.accentLedge} />
            <Text style={styles.focusText}>{item.focus}</Text>
          </View>
        ) : null}
```

- [ ] **Step 4: Typecheck + tests**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc exit 0; 25/25 tests pass (hardcoded data still satisfies the now-optional fields).

- [ ] **Step 5: Commit**

```bash
git add src/data/words.ts src/screens/PracticeScreen.tsx src/screens/DictationPractice.tsx
git commit -m "refactor: optional sentence/focus + hide when absent (prep for fetched data)"
```

---

## Task 2: Data source — fetch module (TDD)

**Files:**
- Create: `src/lib/dataSource.ts`
- Test: `src/lib/dataSource.test.ts`

**Interfaces:**
- Produces: `type RawWord`, `RawDictation`, `RawWeek`, `RawSpellingData`; `DATA_URL`; `fetchSpellingData(url?): Promise<RawSpellingData>`.

- [ ] **Step 1: Write the failing test** `src/lib/dataSource.test.ts`

```ts
import { fetchSpellingData } from "./dataSource";

function mockFetch(impl: () => Partial<Response> & { json: () => any }) {
  (global as any).fetch = jest.fn().mockResolvedValue(impl());
}

test("resolves parsed data on ok response", async () => {
  const data = { version: 1, weeks: [{ week: 1, words: [{ text: "a" }] }] };
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve(data) }));
  await expect(fetchSpellingData("http://x")).resolves.toEqual(data);
});

test("throws on non-ok response", async () => {
  mockFetch(() => ({ ok: false, status: 500, json: () => Promise.resolve({}) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow("HTTP 500");
});

test("throws on missing weeks", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.resolve({ version: 1, weeks: [] }) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow(/weeks/i);
});

test("throws on invalid json", async () => {
  mockFetch(() => ({ ok: true, status: 200, json: () => Promise.reject(new Error("bad json")) }));
  await expect(fetchSpellingData("http://x")).rejects.toThrow();
});
```

- [ ] **Step 2: Run it, expect FAIL** (`Cannot find module './dataSource'`)

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx jest src/lib/dataSource.test.ts
```

- [ ] **Step 3: Implement `src/lib/dataSource.ts`**

```ts
export type RawWord = { text: string; sentence?: string; difficulty?: "easy" | "medium" | "hard" };
export type RawDictation = { text: string; focus?: string };
export type RawWeek = { week: number; title?: string; words?: RawWord[]; dictation?: RawDictation[] };
export type RawSpellingData = { version: number; year?: number; startDate?: string; weeks: RawWeek[] };

export const DATA_URL =
  process.env.EXPO_PUBLIC_SPELLING_DATA_URL ??
  "https://raw.githubusercontent.com/tw-wong/spell-master/main/data/spelling-data.json";

export async function fetchSpellingData(url: string = DATA_URL): Promise<RawSpellingData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  if (!json || !Array.isArray(json.weeks) || json.weeks.length === 0) {
    throw new Error("Invalid data: missing weeks");
  }
  return json as RawSpellingData;
}
```

- [ ] **Step 4: Run it, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx jest src/lib/dataSource.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/lib/dataSource.ts src/lib/dataSource.test.ts
git commit -m "feat: fetchSpellingData + raw types"
```

---

## Task 3: Adapter — raw JSON → app model (TDD)

**Files:**
- Create: `src/lib/spellingAdapter.ts`
- Test: `src/lib/spellingAdapter.test.ts`

**Interfaces:**
- Consumes: `RawSpellingData`, `RawWeek` (Task 2); `Week`, `Word`, `DictationSentence` types (`@/data/words`).
- Produces: `adaptWeek(raw)`, `adaptDictation(raw)`, `deriveCurrentWeek(startDate, weekNumbers, today)`, `adaptSpellingData(raw, today?)` → `{ weeks: Week[]; dictationByWeek: Record<number, DictationSentence[]>; currentWeekNumber: number }`.

- [ ] **Step 1: Write the failing test** `src/lib/spellingAdapter.test.ts`

```ts
import { adaptWeek, adaptDictation, deriveCurrentWeek, adaptSpellingData } from "./spellingAdapter";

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

test("adaptSpellingData assembles weeks + dictationByWeek + currentWeekNumber", () => {
  const raw = { version: 1, startDate: "2026-01-05", weeks: [
    { week: 1, words: [{ text: "a" }] },
    { week: 2, dictation: [{ text: "Hi." }] },
  ]};
  const out = adaptSpellingData(raw, new Date("2026-01-05T00:00:00Z"));
  expect(out.weeks.map((w) => w.week)).toEqual([1, 2]);
  expect(out.dictationByWeek[2][0].text).toBe("Hi.");
  expect(out.currentWeekNumber).toBe(1);
});
```

- [ ] **Step 2: Run it, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx jest src/lib/spellingAdapter.test.ts
```

- [ ] **Step 3: Implement `src/lib/spellingAdapter.ts`**

```ts
import type { Week, Word, DictationSentence } from "@/data/words";
import type { RawSpellingData, RawWeek } from "@/lib/dataSource";

export function adaptWeek(raw: RawWeek): Week {
  return {
    week: raw.week,
    theme: raw.title ?? `Week ${raw.week}`,
    words: (raw.words ?? []).map((w): Word => ({ word: w.text, sentence: w.sentence, difficulty: w.difficulty })),
  };
}

export function adaptDictation(raw: RawWeek): DictationSentence[] {
  return (raw.dictation ?? []).map((d): DictationSentence => ({ text: d.text, focus: d.focus }));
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
  const weeks = raw.weeks.map(adaptWeek);
  const dictationByWeek: Record<number, DictationSentence[]> = {};
  for (const w of raw.weeks) dictationByWeek[w.week] = adaptDictation(w);
  const currentWeekNumber = deriveCurrentWeek(raw.startDate, raw.weeks.map((w) => w.week), today);
  return { weeks, dictationByWeek, currentWeekNumber };
}
```

- [ ] **Step 4: Run it, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx jest src/lib/spellingAdapter.test.ts
```

- [ ] **Step 5: Commit**

```bash
git add src/lib/spellingAdapter.ts src/lib/spellingAdapter.test.ts
git commit -m "feat: spelling data adapter (raw JSON -> app model)"
```

---

## Task 4: Store refactor — `words.ts` fed by `setSpellingData`

**Files:**
- Modify (replace body): `src/data/words.ts`
- Modify: `src/data/words.test.ts`
- Modify: `src/data/dictation-data.test.ts`

**Interfaces:**
- Consumes: `adaptSpellingData` (Task 3), `RawSpellingData` (Task 2).
- Produces: `setSpellingData(raw, today?)`; live `weeks`, `currentWeekNumber`; `getWeek`, `getCurrentWeek`, `getDictation`, `hasDictation`, `dictationCount` reading the store. Removes the hardcoded `WEEKS`/`DICTATION`.

- [ ] **Step 1: Replace the store logic in `src/data/words.ts`**

Keep the type declarations (from Task 1), and replace everything from `export const weeks`/`const WEEKS`/`const DICTATION` downward with:
```ts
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
```
(The full file: the 4 type exports from Task 1, then the import + store code above. Ensure the old `WEEKS` array, `CURRENT_INDEX`, `DICTATION` map, and old `getDictation`/`hasDictation`/`dictationCount`/`getCurrentWeek`/`getWeek`/`currentWeekNumber`/`getCurrentWeek` are all removed.)

- [ ] **Step 2: Replace `src/data/words.test.ts`** (seed the store, then assert)

```ts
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
```

- [ ] **Step 3: Replace `src/data/dictation-data.test.ts`** (seed, then assert)

```ts
import { setSpellingData, getDictation, hasDictation, dictationCount } from "./words";
import type { RawSpellingData } from "@/lib/dataSource";

const SAMPLE: RawSpellingData = { version: 1, weeks: [
  { week: 10, words: [{ text: "through" }] },
  { week: 11, words: [{ text: "knight" }], dictation: [{ text: "The knight climbed the hill." }, { text: "Please listen." }] },
  { week: 18, dictation: [{ text: "On Tuesday, I go swimming." }] },
] };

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
```

- [ ] **Step 4: Typecheck + tests**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit && npx jest 2>&1 | tail -5
```
Expected: tsc exit 0; all suites pass (the words/dictation suites now seed via `setSpellingData`; adapter/dataSource/others unchanged).

- [ ] **Step 5: Commit**

```bash
git add src/data/words.ts src/data/words.test.ts src/data/dictation-data.test.ts
git commit -m "refactor: words.ts is a store fed by setSpellingData (no hardcoded data)"
```

---

## Task 5: LoadingScreen (loading + error) + `cloud-off` icon

**Files:**
- Modify: `src/components/Icon.tsx`
- Create: `src/screens/LoadingScreen.tsx`

**Interfaces:**
- Produces: `IconName` gains `"cloud-off"`; `LoadingScreen({ state?: "loading" | "error"; onRetry?: () => void })`.

- [ ] **Step 1: Add `cloud-off` to `src/components/Icon.tsx`**

Append `CloudOff` to the lucide import, and `"cloud-off": CloudOff,` to the `MAP`.

- [ ] **Step 2: Implement `src/screens/LoadingScreen.tsx`**

```tsx
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Text, View, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Logo } from "@/components/Logo";
import { Icon } from "@/components/Icon";
import { Button } from "@/components/Button";
import { theme } from "@/theme/tokens";

export function LoadingScreen({ state = "loading", onRetry }: { state?: "loading" | "error"; onRetry?: () => void }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion); }, []);

  if (state === "error") {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.inner}>
          <View style={styles.body}>
            <View style={styles.errIcon}>
              <Icon name="cloud-off" size={44} color={theme.color.tryAgain} strokeWidth={2.2} />
            </View>
            <Text style={styles.errTitle}>We couldn't get the words</Text>
            <Text style={styles.errSub}>Check the internet and try again.</Text>
          </View>
          <Button variant="primary" size="lg" fullWidth onPress={onRetry}
            icon={<Icon name="rotate-ccw" size={22} color="#fff" />}>
            Try again
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.inner}>
        <View style={styles.body}>
          <Ring reduceMotion={reduceMotion} />
          <Text style={styles.loadTitle}>Getting this week's words</Text>
          <Dots reduceMotion={reduceMotion} />
        </View>
        <SkeletonCard reduceMotion={reduceMotion} />
      </View>
    </SafeAreaView>
  );
}

function Ring({ reduceMotion }: { reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true })).start();
    Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ])).start();
  }, [reduceMotion, spin, float]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const translateY = float.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  return (
    <View style={styles.ringWrap}>
      <Animated.View style={[styles.ring, { transform: [{ rotate }] }]} />
      <Animated.View style={{ transform: [{ translateY }] }}>
        <Logo size={76} />
      </Animated.View>
    </View>
  );
}

function Dots({ reduceMotion }: { reduceMotion: boolean }) {
  const vals = [useRef(new Animated.Value(0.4)).current, useRef(new Animated.Value(0.4)).current, useRef(new Animated.Value(0.4)).current];
  useEffect(() => {
    if (reduceMotion) return;
    const loops = vals.map((v, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 160),
        Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.4, duration: 500, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, vals]);
  return (
    <View style={styles.dots}>
      {vals.map((v, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity: v, transform: [{ scale: v }] }]} />
      ))}
    </View>
  );
}

function SkeletonCard({ reduceMotion }: { reduceMotion: boolean }) {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reduceMotion) return;
    Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.5, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ])).start();
  }, [reduceMotion, pulse]);
  const Bar = ({ w, h, r = 8 }: { w: number | string; h: number; r?: number }) => (
    <Animated.View style={{ width: w as any, height: h, borderRadius: r, backgroundColor: theme.color.sunken, opacity: pulse }} />
  );
  return (
    <View style={styles.skel}>
      <View style={styles.skelRow}><Bar w={90} h={22} /><Bar w={70} h={22} /></View>
      <View style={{ height: 14 }} />
      <Bar w={"70%"} h={30} />
      <View style={{ height: 12 }} />
      <Bar w={"100%"} h={12} r={999} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.bg },
  inner: { flex: 1, width: "100%", maxWidth: theme.contentMax, alignSelf: "center", paddingHorizontal: 28, paddingBottom: 30 },
  body: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6 },
  ringWrap: { width: 132, height: 132, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", width: 132, height: 132, borderRadius: 999, borderWidth: 5, borderColor: theme.color.brandTint, borderTopColor: theme.color.brand },
  loadTitle: { fontFamily: theme.font.display.bold, fontSize: 24, color: theme.color.textStrong, marginTop: 26 },
  dots: { flexDirection: "row", gap: 8, marginTop: 14 },
  dot: { width: 12, height: 12, borderRadius: 999, backgroundColor: theme.color.brand },
  errIcon: { width: 96, height: 96, borderRadius: 999, backgroundColor: theme.color.tryAgainTint, borderWidth: 2, borderColor: "#FFD6D6", alignItems: "center", justifyContent: "center", marginBottom: 12 },
  errTitle: { fontFamily: theme.font.display.bold, fontSize: 26, color: theme.color.textStrong },
  errSub: { fontFamily: theme.font.body.bold, fontSize: 15, color: theme.color.textMuted, textAlign: "center", maxWidth: 250 },
  skel: { borderRadius: theme.radius.lg, padding: 20, backgroundColor: theme.color.card, borderWidth: 2, borderColor: theme.color.border, ...theme.shadow("sm") },
  skelRow: { flexDirection: "row", justifyContent: "space-between" },
});
```
> Notes: `"#FFD6D6"` is the kit's `--coral-100`. The design's radial-gradient background and gradient shimmer are simplified to solid cream + an opacity pulse (no extra deps), consistent with how the Welcome screen's gradient was handled.

- [ ] **Step 3: Typecheck + commit**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit
git add src/components/Icon.tsx src/screens/LoadingScreen.tsx
git commit -m "feat: LoadingScreen (loading + error) + cloud-off icon"
```

---

## Task 6: DataProvider gate + wire root layout

**Files:**
- Create: `src/state/DataProvider.tsx`
- Modify: `src/app/_layout.tsx`

**Interfaces:**
- Consumes: `fetchSpellingData` (Task 2), `setSpellingData` (Task 4), `LoadingScreen` (Task 5), `SessionProvider`, `fontMap`.
- Produces: `DataProvider` that gates rendering on data load.

- [ ] **Step 1: Implement `src/state/DataProvider.tsx`**

```tsx
import { useCallback, useEffect, useState } from "react";
import { fetchSpellingData } from "@/lib/dataSource";
import { setSpellingData } from "@/data/words";
import { LoadingScreen } from "@/screens/LoadingScreen";

type Status = "loading" | "error" | "ready";

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const raw = await fetchSpellingData();
      setSpellingData(raw);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (status === "loading") return <LoadingScreen state="loading" />;
  if (status === "error") return <LoadingScreen state="error" onRetry={load} />;
  return <>{children}</>;
}
```

- [ ] **Step 2: Wire `src/app/_layout.tsx`** (insert DataProvider between SafeAreaProvider and SessionProvider)

```tsx
import { useEffect } from "react";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { fontMap } from "@/theme/fonts";
import { DataProvider } from "@/state/DataProvider";
import { SessionProvider } from "@/state/SessionContext";
import { theme } from "@/theme/tokens";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts(fontMap);
  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <DataProvider>
        <SessionProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: theme.color.bg },
              animation: "fade",
            }}
          />
        </SessionProvider>
      </DataProvider>
    </SafeAreaProvider>
  );
}
```

- [ ] **Step 3: Typecheck + commit**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit
git add src/state/DataProvider.tsx src/app/_layout.tsx
git commit -m "feat: DataProvider gate loads spelling data before the app renders"
```

---

## Task 7: WeekPicker — conditional pencil chip

**Files:**
- Modify: `src/screens/WeekPicker.tsx`

**Interfaces:**
- Consumes: existing `getWeeks`? No — WeekPicker still imports `weeks`, `currentWeekNumber` (live bindings), `hasDictation`, `dictationCount` from `@/data/words`. Only the pencil-chip render changes.

- [ ] **Step 1: Make the pencil chip conditional in `src/screens/WeekPicker.tsx`**

Replace the always-on pencil `Chip` with a guard so dictation-only weeks don't show "pencil 0":
```tsx
                    {w.words.length > 0 && (
                      <Chip bg={theme.color.tint} fg={theme.color.brandLedge}
                        icon={<Icon name="pencil" size={14} color={theme.color.brand} />} label={String(w.words.length)} />
                    )}
```
(Leave the ear chip and star chip conditions unchanged.)

- [ ] **Step 2: Typecheck + commit**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit
git add src/screens/WeekPicker.tsx
git commit -m "feat: WeekPicker pencil chip only when the week has words"
```

---

## Task 8: Home & Welcome — adapt to words-only / dictation-only weeks

**Files:**
- Modify: `src/screens/HomeScreen.tsx`
- Modify: `src/screens/WelcomeScreen.tsx`

**Interfaces:**
- Consumes: `useSession().week`, `hasDictation`, `dictationCount`; `Button`, `Card`, `Icon`.

- [ ] **Step 1: HomeScreen — show word actions only with words; make dictation the primary action when dictation-only**

In `src/screens/HomeScreen.tsx`, compute flags after `const { week, statuses } = useSession();`:
```tsx
  const hasWords = week.words.length > 0;
  const dict = hasDictation(week.week);
```
Wrap the progress row (inside the brand card) so it only renders with words:
```tsx
        {hasWords && (
          <View style={styles.progressRow}>
            <Text style={styles.learned}>{correct}/{total} learned</Text>
            <View style={{ flex: 1 }}>
              <ProgressBar value={correct} max={total} tone="gold" height={10} />
            </View>
          </View>
        )}
```
Replace the existing dictation `Card` block AND the bottom actions block with:
```tsx
      {hasWords && dict && (
        <Pressable onPress={() => router.push("/dictation")}>
          <Card tone="paper" elevation="sm" style={styles.dictCard}>
            <View style={styles.dictIcon}><Icon name="ear" size={22} color={theme.color.brand} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.dictTitle}>Dictation</Text>
              <Text style={styles.dictSub}>{dictationCount(week.week)} sentence{dictationCount(week.week) === 1 ? "" : "s"}</Text>
            </View>
            <Icon name="chevron-right" size={22} color={theme.color.textMuted} />
          </Card>
        </Pressable>
      )}

      <View style={{ flex: 1 }} />

      <View style={{ gap: 14 }}>
        {hasWords && (
          <>
            <Button variant="primary" size="lg" fullWidth onPress={() => router.push("/practice")}
              icon={<Icon name="volume-2" size={26} color="#fff" />}>
              Practise words
            </Button>
            <Button variant="success" size="lg" fullWidth onPress={() => router.push("/test")}
              icon={<Icon name="pencil" size={24} color="#fff" />}>
              Take the test
            </Button>
          </>
        )}
        {!hasWords && dict && (
          <Button variant="primary" size="lg" fullWidth onPress={() => router.push("/dictation")}
            icon={<Icon name="ear" size={24} color="#fff" />}>
            Start dictation
          </Button>
        )}
        {!hasWords && !dict && (
          <Text style={styles.empty}>No words this week.</Text>
        )}
      </View>
```
Add to the StyleSheet:
```tsx
  empty: { fontFamily: theme.font.body.bold, fontSize: 15, color: theme.color.textMuted, textAlign: "center" },
```

- [ ] **Step 2: WelcomeScreen — route "Let's practise!" by week content**

In `src/screens/WelcomeScreen.tsx`, add `hasDictation` to the `@/data/words` import, compute the target, and use it:
```tsx
  const startTarget = week.words.length > 0 ? "/practice" : hasDictation(week.week) ? "/dictation" : "/practice";
```
Change the primary button's `onPress` to `() => router.push(startTarget)`.

- [ ] **Step 3: Typecheck + commit**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit
git add src/screens/HomeScreen.tsx src/screens/WelcomeScreen.tsx
git commit -m "feat: Home/Welcome adapt to words-only vs dictation-only weeks"
```

---

## Task 9: Full verification

**Files:** none.

- [ ] **Step 1: Test suite + typecheck**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit && npx jest 2>&1 | tail -6
```
Expected: tsc exit 0; all suites pass (dataSource + adapter + seeded words/dictation + existing tiles/score/tokens).

- [ ] **Step 2: Metro bundle**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && rm -rf /tmp/sm-fetch && npx expo export --platform ios --output-dir /tmp/sm-fetch 2>&1 | tail -3
```
Expected: `Exported: /tmp/sm-fetch`.

- [ ] **Step 3: Web run-through** (`npx expo start --web -c`)

1. Launch → **loading screen** (spinning ring + floating logo + "Getting this week's words" + dots + skeleton), then the app appears populated with the **real fetched data** (Home shows the current week; WeekPicker shows all 37 weeks with correct pencil/ear/star chips).
2. Browse to a **dictation-only** week (e.g. 18) via WeekPicker → Home shows **Start dictation** (no word buttons, no progress bar); the dictation flow works.
3. Browse to a **spelling** week → Practise words / Take the test present; Practice hides the example-sentence card (real data has none).
4. **Error path:** set `EXPO_PUBLIC_SPELLING_DATA_URL` to a bad URL (or run offline), relaunch → **error screen** ("We couldn't get the words" + Try again); tapping **Try again** with a good URL recovers into the app.

- [ ] **Step 4: Commit any cleanup** (if none, skip)

```bash
git commit --allow-empty -m "chore: fetch-weekly-data verified"
```

---

## Self-Review (completed by plan author)

**Spec coverage:** dataSource/URL (§2) → Task 2. adapter + deriveCurrentWeek (§3) → Task 3. words store refactor + optional fields (§4, §6) → Tasks 1, 4. DataProvider + _layout + LoadingScreen + cloud-off (§5) → Tasks 5, 6. Title fallback via adapter `theme` (§6) → Task 3 (adapter sets `theme = title ?? "Week N"`; screens unchanged). WeekPicker conditional pencil (§6) → Task 7. Dictation-only Home/Welcome (§6) → Task 8. Hide sentence/focus (§6) → Task 1. Testing (§8) → Tasks 2,3,4,9. Known limitation (§7) not implemented by design. Out-of-scope (§9) untouched. ✓ No gaps.

**Placeholder scan:** No TBD/TODO; complete code in every code step; commands have expected output. ✓

**Type consistency:** `RawSpellingData`/`RawWeek`/`RawWord`/`RawDictation` (Task 2) consumed by adapter (Task 3) and words store (Task 4). `adaptSpellingData` return shape `{ weeks, dictationByWeek, currentWeekNumber }` matches `setSpellingData` usage. `Week`/`Word`/`DictationSentence` optional-field changes (Task 1) consumed consistently (Practice/DictationPractice guards, adapter mapping). `setSpellingData(raw, today?)`, `fetchSpellingData(url?)`, `LoadingScreen({state,onRetry})`, `Icon "cloud-off"` used consistently across tasks. Live `weeks`/`currentWeekNumber` bindings read by SessionContext/WeekPicker unchanged. ✓

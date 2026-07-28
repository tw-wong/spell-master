# App TTS via the Worker API (native fallback) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the app's "listen" buttons call the deployed Google Cloud TTS Worker and play the returned MP3, falling back to native `expo-speech` on any failure — changing only `src/lib/speech.ts`.

**Architecture:** All 5 screens already call one function, `speak()` in `src/lib/speech.ts`. Rewrite it to fetch the MP3 (with a timeout), save it to a temp file via `expo-file-system`, and play it with `expo-audio`; any error falls through to the existing native-speech path. Pure helpers are unit-tested; the orchestration is tested with the native modules and `fetch` mocked.

**Tech Stack:** React Native + Expo SDK 54, `expo-audio`, `expo-file-system`, `expo-speech`, jest-expo.

## Global Constraints

- **Change only `src/lib/speech.ts`, `src/lib/speech.test.ts` (new), and `package.json`/`package-lock.json` (deps).** The 5 screens are NOT edited — they already call `speak(text)` / `speak(text, 0.55)`, and `speak` returning `Promise<void>` is assignable to their `() => void` `onPress` (fire-and-forget).
- **Node:** prefix every shell command with `source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && `.
- **git identity** is already `tw-wong` — plain `git commit`, no `Co-Authored-By` trailer.
- **Worker URL:** `const TTS_URL = process.env.EXPO_PUBLIC_TTS_URL ?? "https://spell-master-tts.tengwai-wong21.workers.dev"` (mirrors `DATA_URL` in `src/lib/dataSource.ts`).
- **`speak` signature:** `speak(text: string, rate = 0.85, lang = "en"): Promise<void>`, exported from `src/lib/speech.ts`. Never throws into the UI.
- **Fallback preserves the current native behavior exactly:** `Speech.stop(); Speech.speak(text, { language: <locale>, rate, pitch: 1.05 })`.
- **Pinned SDK-54 APIs (verified against docs — use exactly these):**
  - `expo-file-system` modern API: `import { File, Paths } from "expo-file-system"; const f = new File(Paths.cache, name); f.write(uint8Array); f.uri` — `write` accepts a `Uint8Array` directly and creates/overwrites the file.
  - `expo-audio`: `import { createAudioPlayer, setAudioModeAsync } from "expo-audio"; const p = createAudioPlayer({ uri }); p.shouldCorrectPitch = true; p.setPlaybackRate(rate); p.play(); p.pause(); p.remove();` and `await setAudioModeAsync({ playsInSilentMode: true })`.
- **Heavy step is the human's:** real audio playback + fallback can only be confirmed on a device/simulator (tests mock the native modules), and the Google Worker must be deployed to the URL. [HUMAN].

---

## Task 1: Install audio deps + pure helpers + config (TDD)

**Files:**
- Modify: `package.json`, `package-lock.json` (via `expo install`)
- Modify: `src/lib/speech.ts` (add config + pure helpers; leave the existing `speak` untouched)
- Create: `src/lib/speech.test.ts`

**Interfaces:**
- Produces: `buildTtsUrl(text: string, lang: string): string`; `toPlaybackRate(rate: number): number`; `nativeLocale(lang: string): string`; and the module-level `TTS_URL`. Task 2's `speak`/`fetchTtsFile` consume all three helpers.

- [ ] **Step 1: Install the audio + filesystem packages**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
npx expo install expo-audio expo-file-system
```
Expected: both packages added to `package.json` at SDK-54-compatible versions, `package-lock.json` updated, no peer-dep errors. (Both are included in Expo Go, so no native rebuild is needed.)

- [ ] **Step 2: Write the failing helper tests** — create `src/lib/speech.test.ts`

```ts
jest.mock("expo-speech");

import { buildTtsUrl, toPlaybackRate, nativeLocale } from "./speech";

describe("buildTtsUrl", () => {
  it("URL-encodes the text and includes the lang", () => {
    const url = buildTtsUrl("eat ice cream", "en");
    expect(url).toContain("/tts?");
    expect(url).toContain("text=eat%20ice%20cream");
    expect(url).toContain("lang=en");
  });

  it("passes non-en langs through", () => {
    expect(buildTtsUrl("你好", "zh")).toContain("lang=zh");
  });
});

describe("toPlaybackRate", () => {
  it("plays normal speed at the default rate", () => {
    expect(toPlaybackRate(0.85)).toBe(1.0);
    expect(toPlaybackRate(1.0)).toBe(1.0);
  });

  it("slows down for the 'slower' rate", () => {
    expect(toPlaybackRate(0.55)).toBe(0.6);
    expect(toPlaybackRate(0.5)).toBe(0.6);
  });
});

describe("nativeLocale", () => {
  it("maps supported langs and defaults unknown to en-GB", () => {
    expect(nativeLocale("en")).toBe("en-GB");
    expect(nativeLocale("zh")).toBe("zh-CN");
    expect(nativeLocale("ms")).toBe("ms-MY");
    expect(nativeLocale("xx")).toBe("en-GB");
  });
});
```

- [ ] **Step 3: Run the tests, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/speech.test.ts 2>&1 | tail -12
```
Expected: FAIL — `buildTtsUrl`, `toPlaybackRate`, `nativeLocale` are not exported yet.

- [ ] **Step 4: Add config + pure helpers to `src/lib/speech.ts`**

Insert above the existing `speak` function (leave `speak` and the `expo-speech` import exactly as they are):

```ts
const TTS_URL =
  process.env.EXPO_PUBLIC_TTS_URL ??
  "https://spell-master-tts.tengwai-wong21.workers.dev";

export function buildTtsUrl(text: string, lang: string): string {
  return `${TTS_URL}/tts?text=${encodeURIComponent(text)}&lang=${lang}`;
}

export function toPlaybackRate(rate: number): number {
  return rate >= 0.85 ? 1.0 : 0.6;
}

export function nativeLocale(lang: string): string {
  const map: Record<string, string> = { en: "en-GB", zh: "zh-CN", ms: "ms-MY" };
  return map[lang] ?? "en-GB";
}
```

- [ ] **Step 5: Run the tests, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/speech.test.ts 2>&1 | tail -6
```
Expected: the helper tests pass.

- [ ] **Step 6: Confirm the whole app still typechecks and all tests pass**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc exits 0; jest suite green (the prior 35 plus the new helper tests). The existing `speak` is unchanged, so no screen behavior changed yet.

- [ ] **Step 7: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add package.json package-lock.json src/lib/speech.ts src/lib/speech.test.ts
git commit -m "feat: add expo-audio/expo-file-system + TTS URL helpers (buildTtsUrl, toPlaybackRate, nativeLocale)"
```

---

## Task 2: Rewrite `speak` to call the API with native fallback

**Files:**
- Modify: `src/lib/speech.ts` (rewrite `speak`; add `fetchTtsFile`, `nativeSpeak`, `stopCurrent`, `cacheFileName`, module state)
- Modify: `src/lib/speech.test.ts` (add mocks + orchestration tests)

**Interfaces:**
- Consumes: `buildTtsUrl`, `toPlaybackRate`, `nativeLocale` (Task 1).
- Produces: `speak(text, rate?, lang?): Promise<void>` — the function the 5 screens already call.

- [ ] **Step 1: Rewrite the test file** `src/lib/speech.test.ts`

Keep the three helper `describe` blocks from Task 1; replace the mock/imports header and add the `speak` block, so the file reads:

```ts
const mockPlayer = {
  shouldCorrectPitch: false,
  setPlaybackRate: jest.fn(),
  play: jest.fn(),
  pause: jest.fn(),
  remove: jest.fn(),
};
const createAudioPlayer = jest.fn(() => mockPlayer);
const setAudioModeAsync = jest.fn(async () => {});
jest.mock("expo-audio", () => ({ createAudioPlayer, setAudioModeAsync }));

const writeMock = jest.fn();
class MockFile {
  uri = "file:///cache/tts.mp3";
  constructor(_dir: unknown, _name: string) {}
  write = writeMock;
}
jest.mock("expo-file-system", () => ({ File: MockFile, Paths: { cache: "file:///cache" } }));

jest.mock("expo-speech", () => ({ speak: jest.fn(), stop: jest.fn() }));

import * as Speech from "expo-speech";
import { buildTtsUrl, toPlaybackRate, nativeLocale, speak } from "./speech";

function okResponse() {
  return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPlayer.shouldCorrectPitch = false;
});

// --- keep the buildTtsUrl / toPlaybackRate / nativeLocale describe blocks from Task 1 here ---

describe("speak — API path", () => {
  it("fetches, writes the file, and plays without native speech", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => okResponse());
    await speak("beautiful");
    expect(createAudioPlayer).toHaveBeenCalledWith({ uri: "file:///cache/tts.mp3" });
    expect(writeMock).toHaveBeenCalledTimes(1);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it("plays normal speed by default and slower for the reduced rate", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => okResponse());
    await speak("beautiful");
    expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(1.0);
    await speak("beautiful", 0.55);
    expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(0.6);
  });
});

describe("speak — fallback", () => {
  it("falls back to native when the API returns non-OK", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => ({
      ok: false,
      status: 502,
      arrayBuffer: async () => new ArrayBuffer(0),
    }));
    await speak("beautiful");
    expect(createAudioPlayer).not.toHaveBeenCalled();
    expect(Speech.speak).toHaveBeenCalledWith("beautiful", {
      language: "en-GB",
      rate: 0.85,
      pitch: 1.05,
    });
  });

  it("falls back to native when fetch throws (network/timeout)", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => {
      throw new Error("network down");
    });
    await speak("beautiful", 0.55);
    expect(Speech.speak).toHaveBeenCalledWith("beautiful", {
      language: "en-GB",
      rate: 0.55,
      pitch: 1.05,
    });
  });
});
```

- [ ] **Step 2: Run the tests, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/speech.test.ts 2>&1 | tail -15
```
Expected: FAIL — the current `speak` is synchronous native-only; it neither fetches nor plays via `expo-audio`.

- [ ] **Step 3: Rewrite `src/lib/speech.ts`**

The full file after this step (keep the Task 1 helpers; replace the old `speak`):

```ts
import * as Speech from "expo-speech";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";

const TTS_URL =
  process.env.EXPO_PUBLIC_TTS_URL ??
  "https://spell-master-tts.tengwai-wong21.workers.dev";

const FETCH_TIMEOUT_MS = 5000;

// --- pure helpers (unit-tested) ---

export function buildTtsUrl(text: string, lang: string): string {
  return `${TTS_URL}/tts?text=${encodeURIComponent(text)}&lang=${lang}`;
}

export function toPlaybackRate(rate: number): number {
  return rate >= 0.85 ? 1.0 : 0.6;
}

export function nativeLocale(lang: string): string {
  const map: Record<string, string> = { en: "en-GB", zh: "zh-CN", ms: "ms-MY" };
  return map[lang] ?? "en-GB";
}

// --- deterministic cache filename (bounded set; repeats overwrite) ---

function cacheFileName(text: string, lang: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0;
  }
  return `tts-${lang}-${(hash >>> 0).toString(36)}.mp3`;
}

// --- fetch + save (throws on any failure so the caller falls back) ---

async function fetchTtsFile(text: string, lang: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(buildTtsUrl(text, lang), { signal: controller.signal });
    if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const file = new File(Paths.cache, cacheFileName(text, lang));
    file.write(bytes);
    return file.uri;
  } finally {
    clearTimeout(timer);
  }
}

// --- playback state ---

let currentPlayer: AudioPlayer | null = null;

function stopCurrent(): void {
  try {
    Speech.stop();
  } catch {
    // ignore
  }
  if (currentPlayer) {
    try {
      currentPlayer.pause();
      currentPlayer.remove();
    } catch {
      // ignore
    }
    currentPlayer = null;
  }
}

// --- native fallback (preserves the prior behavior) ---

function nativeSpeak(text: string, rate: number, lang: string): void {
  try {
    Speech.stop();
    Speech.speak(text, { language: nativeLocale(lang), rate, pitch: 1.05 });
  } catch {
    // TTS is best-effort; never throw into the UI.
  }
}

// --- public API ---

export async function speak(text: string, rate = 0.85, lang = "en"): Promise<void> {
  stopCurrent();
  try {
    const uri = await fetchTtsFile(text, lang);
    try {
      await setAudioModeAsync({ playsInSilentMode: true });
    } catch {
      // best-effort; don't let audio-mode config abort playback
    }
    const player = createAudioPlayer({ uri });
    player.shouldCorrectPitch = true;
    player.setPlaybackRate(toPlaybackRate(rate));
    player.play();
    currentPlayer = player;
  } catch {
    nativeSpeak(text, rate, lang);
  }
}
```

- [ ] **Step 4: Run the tests, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/speech.test.ts 2>&1 | tail -8
```
Expected: all helper + `speak` tests pass.

- [ ] **Step 5: Full typecheck + suite + confirm screens untouched**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
git status --porcelain src/screens   # expect NO output — screens unchanged
```
Expected: tsc exits 0 (the screens' `onPress={() => speak(...)}` still typecheck because `() => Promise<void>` is assignable to `() => void`); jest fully green; `git status` shows no screen changes.

- [ ] **Step 6: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/lib/speech.ts src/lib/speech.test.ts
git commit -m "feat: speak() calls the TTS Worker (fetch->file->play) with native fallback"
```

- [ ] **Step 7: [HUMAN] Verify on a device / simulator**

Prerequisite: the Google Worker is deployed to the default URL (`cd workers/tts && npm run deploy`).

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx expo start
```
On the device: open Practice or a Dictation screen and tap a "listen" button — you should hear the **Google voice** (en-US), and the "play slower" button should be noticeably slower at the same pitch. To exercise the fallback, set a bad URL and confirm it still speaks:
```bash
EXPO_PUBLIC_TTS_URL="https://invalid.example.invalid" npx expo start
```
(Should fall back to the native device voice, no crash.)

---

## Self-Review (completed by plan author)

**Spec coverage:** One-file change to `speak()` in `src/lib/speech.ts`, screens untouched (§2) → Global Constraints + Task 2 Step 5 check. Fetch-first with timeout → verify ok → save temp file → play; fallback on any error (§4) → Task 2 `fetchTtsFile` + `speak`. expo-audio `createAudioPlayer`/`setPlaybackRate`/`shouldCorrectPitch`, expo-file-system `File.write(Uint8Array)` (§5, §8.2) → Global Constraints pinned APIs + Task 2 Step 3. Slower = client playback rate ~0.6 pitch-corrected (§4) → `toPlaybackRate` + Task 2 tests. Native fallback preserves current params (§4) → `nativeSpeak`. Worker URL + `EXPO_PUBLIC_TTS_URL` (§2) → `TTS_URL`. Pure helpers unit-tested; success + fallback paths tested with mocks (§6) → Tasks 1–2 tests. Deploy prerequisite + device verification (§8) → Task 2 Step 7 [HUMAN]. lang defaults en, zh/ms carried (§4) → `speak` default + `nativeLocale`. ✓ No gaps.

**Placeholder scan:** No TBD/TODO. Every code step has complete file contents; every command states expected output. The only unexecuted step is the [HUMAN] device verification, which carries full commands. ✓

**Type/name consistency:** `buildTtsUrl`, `toPlaybackRate`, `nativeLocale` are defined in Task 1 and consumed unchanged by Task 2's `fetchTtsFile`/`speak`/`nativeSpeak`. The `speak(text, rate?, lang?): Promise<void>` signature matches the screens' fire-and-forget `onPress` calls. The mocked module surfaces in the tests (`createAudioPlayer`, `setAudioModeAsync`, `File`/`Paths`, `Speech.speak`/`stop`) match exactly the imports and calls in the Task 2 source. `File.write(Uint8Array)`, `createAudioPlayer({uri})`, `setPlaybackRate`, `shouldCorrectPitch`, and `setAudioModeAsync({playsInSilentMode})` are identical between the pinned-API constraint, the source, and the test mocks. ✓

# App TTS via the Worker API (with native fallback) — Design

**Date:** 2026-07-28
**Owner:** TW
**Branch:** `feature/app-tts-api`

---

## 1. Goal

Change the app's "listen" buttons from device-native speech (`expo-speech`) to the
deployed Google Cloud TTS Cloudflare Worker. The API audio is the first priority; if
the API is unavailable or errors, fall back to native speech so the button always
works.

This spec covers **the app integration only**. The Worker itself is already built and
deployed.

## 2. Decisions (agreed)

| Decision | Choice |
|---|---|
| Chokepoint | Rewrite the single `speak()` in `src/lib/speech.ts`; the 5 screens that call it are unchanged. |
| Playback | **Fetch-first**: `fetch` the MP3 with a timeout, verify `res.ok`, save to a temp file, play the file. Reliable error/timeout detection → crisp fallback. |
| Audio library | **`expo-audio`** (`createAudioPlayer`, imperative). `expo-av` is deprecated in SDK 54. |
| File I/O | **`expo-file-system`** to write the fetched bytes to a cache file. |
| "Slower" button | Play the **same API audio at a reduced client playback rate** (~0.6×, pitch-corrected). One consistent voice. |
| Fallback | On any fetch/write/play error → `Speech.speak(...)` with the current parameters. |
| Worker URL | `process.env.EXPO_PUBLIC_TTS_URL ?? "https://spell-master-tts.tengwai-wong21.workers.dev"` (mirrors the `DATA_URL` pattern). |
| Language | Defaults to `en` (all current content is English); `lang` param carried for future zh/ms. |

## 3. Current state

`src/lib/speech.ts` today:
```ts
import * as Speech from "expo-speech";
export function speak(text: string, rate = 0.85): void {
  try { Speech.stop(); Speech.speak(text, { language: "en-GB", rate, pitch: 1.05 }); }
  catch { /* best-effort */ }
}
```
Callers (unchanged): `PracticeScreen`, `TestScreen`, `DictationPractice`, `DictationTest`
call `speak(text)` or `speak(text, 0.55)` for the "slower" variant.

## 4. Behavior

`speak(text: string, rate = 0.85, lang = "en"): Promise<void>` — async, fire-and-forget
from `onPress`. Same call shape the screens already use.

1. **Stop** any currently-playing API audio and any in-flight native speech.
2. **Fetch** `GET ${TTS_URL}/tts?text=<enc>&lang=<lang>` with an ~5s timeout
   (`AbortController`). On throw, timeout, or `!res.ok` → **fallback**.
3. **Save** the response bytes to a cache file via `expo-file-system`, named
   deterministically per `(lang, text)` so repeats overwrite (no accumulation).
4. **Play** the file with `expo-audio` `createAudioPlayer({ uri })`:
   - `setAudioModeAsync({ playsInSilentMode: true })` so it plays on a silenced phone.
   - playback rate from `toPlaybackRate(rate)` — normal `1.0`, "slower" ~`0.6`
     (pitch-corrected).
   - Keep a module-level reference to stop/release on the next `speak`.
5. **Fallback** (any error in 2–4): `Speech.speak(text, { language: nativeLocale(lang), rate, pitch: 1.05 })`
   — the current native behavior, preserved exactly.

The function never throws into the UI (best-effort, like today).

## 5. Implementation outline

### `src/lib/speech.ts`
- Config: `const TTS_URL = process.env.EXPO_PUBLIC_TTS_URL ?? "https://spell-master-tts.tengwai-wong21.workers.dev"`.
- **Pure helpers (exported, unit-tested):**
  - `buildTtsUrl(text: string, lang: string): string` — `${TTS_URL}/tts?text=${encodeURIComponent(text)}&lang=${lang}`.
  - `toPlaybackRate(rate: number): number` — `rate >= 0.85 ? 1.0 : 0.6`.
  - `nativeLocale(lang: string): string` — `{ en: "en-GB", zh: "zh-CN", ms: "ms-MY" }[lang] ?? "en-GB"`.
- **`fetchTtsFile(text, lang): Promise<string>`** — fetch with AbortController timeout;
  throw on `!res.ok`; write bytes to a cache file; return the file URI. (Throws on any
  failure so the caller falls back.)
- **`speak(text, rate?, lang?)`** — orchestrates stop → `fetchTtsFile` → play → catch → native.
- **`nativeSpeak(text, rate, lang)`** — `Speech.stop(); Speech.speak(...)`.

The exact `expo-file-system` binary-write call and the `expo-audio` playback-rate
method are pinned during planning against the SDK 54 docs (see §8).

### `package.json`
- Add `expo-audio` and `expo-file-system` via `npx expo install` (SDK-54-matched versions).

### No screen changes
The 5 call sites already call `speak(text)` / `speak(text, 0.55)`; the async return is
ignored (fire-and-forget), which is correct.

## 6. Testing

jest-expo. Mock `expo-audio` (fake player with `play`, playback-rate setter, `remove`),
`expo-file-system` (write returns a uri), `expo-speech` (`speak`/`stop` spies), and
global `fetch`.

- **Pure helpers:** `buildTtsUrl` (encodes text, includes lang); `toPlaybackRate`
  (0.85→1.0, 0.55→0.6); `nativeLocale` (en→en-GB, zh→zh-CN, ms→ms-MY, unknown→en-GB).
- **Success path:** `fetch` ok → file written → `createAudioPlayer` + `play` called →
  playback rate set from the requested rate → `Speech.speak` NOT called.
- **Fallback paths:** `fetch` rejects → `Speech.speak(text, {language, rate, pitch})`
  called; `res.ok === false` (e.g. 502) → fallback; timeout/abort → fallback.
- **Slower variant:** `speak(text, 0.55)` sets the reduced playback rate on the player.

No real audio, no real network, no device.

## 7. Config / run notes (README or inline)

- Default URL is baked in; override with `EXPO_PUBLIC_TTS_URL` (e.g. a local
  `wrangler dev` at `http://localhost:8787` for testing against a local Worker — note a
  physical device cannot reach `localhost`; use the machine's LAN IP or the deployed URL).
- No new permissions or config plugins (playback only).

## 8. Prerequisites & risks

1. **The Google Worker must be deployed** to the default URL (`npm run deploy` in
   `workers/tts`). Until then, production may serve the old build or 404 — the app simply
   falls back to native, so nothing breaks, but the API voice won't be heard. [HUMAN]
2. **SDK-54 API surfaces to pin during planning:** the `expo-file-system` binary-write
   call (new `File` API vs legacy `writeAsStringAsync` + base64) and the `expo-audio`
   playback-rate method (`setPlaybackRate` / `playbackRate` + pitch correction). The
   design does not depend on which — only `fetchTtsFile` and the play step do.
3. **Accent change:** API English is en-US (Neural2-C) vs the old native en-GB. Expected.
4. **Device verification is manual** — audio playback and the fallback can only be truly
   confirmed on a device/simulator (tests mock the native modules). [HUMAN]

## 9. Out of scope

- Any change to the 5 screens.
- On-device audio caching/dedupe beyond the single overwrite-per-text temp file.
- Adding Chinese/Malay content to the app.
- A global mute/settings toggle.
- Changing the Worker.

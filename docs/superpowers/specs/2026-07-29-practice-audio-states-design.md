# Practice audio loading/playing states — Design

**Date:** 2026-07-29
**Owner:** TW
**Branch:** `feature/practice-audio-states`

---

## 1. Goal

The Practice page fires the TTS API when the listen button is tapped, but shows no
feedback while the request is in flight — the child doesn't know it's working. Add the
loading/playing feedback from the design's `AudioListen.jsx` component to the Practice
page's **hero listen button** and its **sentence play-chip**, translated to React Native.

## 2. Decisions (agreed)

| Decision | Choice |
|---|---|
| States | `idle → loading → playing → error`, with the **native fallback preserved**: an API failure that native speech covers is treated as `playing` (device voice), NOT `error`. `error` shows only when audio can't play at all (API **and** native failed). |
| Scope | The Practice screen's **hero listen button** + its **sentence play-chip**. The other 3 screens are unchanged. |
| `speak()` | Returns an outcome — `"api" | "native" | "failed"` — so the UI can reflect what happened. The 4 other call sites ignore the return (still compile). |
| Idle look | Keep the current hero button's idle appearance (brand circle, press dip); add only the new state visuals. (The design's idle ledge is not adopted, to keep this change focused on the feedback states — see §7.) |
| Motion / a11y | Animations disabled under reduce-motion (reuse the existing pattern); buttons report `accessibilityState={{ busy }}` while loading; the status line is an `accessibilityLiveRegion="polite"`. |

## 3. Source design

`ui_kits/spell-master-app/AudioListen.jsx` in the "Spell Master Design System" project
(read via DesignSync). It defines: a `useAudio(speak)` status machine, a hero
`ListenButton`, a small `PlayChip`, and an `AudioStatusText` line, with `idle | loading |
playing | error` states. This spec ports those to React Native.

## 4. Behavior (the `useAudio` state machine)

Per audio control, `status: "idle" | "loading" | "playing" | "error"`:
- **tap** → `loading`. Calls `speak(text, rate)`.
- `speak` resolves `"api"` or `"native"` → `playing`, then after
  `max(900, text.length * 90)` ms → `idle`. (A text-length-based window, matching the
  design; we don't track real audio end.)
- `speak` resolves `"failed"` → `error`.
- **tap while loading/playing** → cancel the pending idle timer and restart at `loading`
  (mirrors the design's `AbortController` reset). Tapping the button in `error` retries.
- On unmount, clear the timer.

The hero button and the sentence chip each own an independent `useAudio` instance —
matching the design's two independent `useAudio` calls. (Only one sound plays globally via
`speak`'s `stopCurrent`; a stale "playing" pulse on the other control until its short timer
elapses is acceptable, as in the design.)

## 5. `speak()` change (`src/lib/speech.ts`)

Minimal: return an outcome instead of `void`.
```ts
export type SpeakOutcome = "api" | "native" | "failed";

function nativeSpeak(text, rate, lang): boolean {   // returns success
  try { Speech.stop(); Speech.speak(text, { language: nativeLocale(lang), rate, pitch: 1.05 }); return true; }
  catch { return false; }
}

export async function speak(text, rate = 0.85, lang = "en"): Promise<SpeakOutcome> {
  stopCurrent();
  try {
    const uri = await fetchTtsFile(text, lang);
    try { await setAudioModeAsync({ playsInSilentMode: true }); } catch {}
    const player = createAudioPlayer({ uri });
    player.shouldCorrectPitch = true;
    player.setPlaybackRate(toPlaybackRate(rate));
    player.play();
    currentPlayer = player;
    return "api";
  } catch {
    return nativeSpeak(text, rate, lang) ? "native" : "failed";
  }
}
```
The existing behavior (fetch → file → play → native fallback) is unchanged; only the return
value is added. The 4 other screens keep calling `speak(text)` / `speak(text, 0.55)` and
ignore the result.

## 6. Components (React Native ports)

Colors map the design's CSS vars to the app's tokens (`import { theme, palette } from "@/theme/tokens"`):

| Design var | App token | Hex |
|---|---|---|
| `--brand` | `theme.color.brand` | `#7B61FF` |
| `--purple-50` | `palette.purple50` | `#F3EFFF` |
| `--purple-100` | `palette.purple100` | `#E7DEFF` |
| `--purple-200` | `palette.purple200` | `#CDBCFF` |
| `--paper` | `theme.color.card` | `#FFFFFF` |
| `--try-again` | `theme.color.tryAgain` | `#FF5E5E` |
| `--coral-50` | `theme.color.tryAgainTint` | `#FFECEC` |
| `--text-muted` | `theme.color.textMuted` | `#756E9C` |

### `useAudio` — `src/hooks/useAudio.ts`
`useAudio(): { status, request(text, rate?), reset() }`. Logic only (no motion concerns):
wraps `speak` (imported), the §4 state machine, a `useRef` idle timer, and cleanup on
unmount.

### Reduce-motion — `src/hooks/useReduceMotion.ts`
A tiny shared hook (`AccessibilityInfo.isReduceMotionEnabled()` + a change subscription)
so `ListenButton`/`PlayChip`/`AudioStatusText` each get the current reduce-motion flag
without duplicating the effect. (`LoadingScreen`'s inline pattern is the reference.)

### `ListenButton` — `src/components/ListenButton.tsx`
Props `{ status, onPress, label, size? = 120 }`. A relative container, size×size:
- **loading**: a rotating arc — absolutely positioned ring, `inset: -9` (via `-9` offsets),
  `borderWidth: 5`, `borderColor: palette.purple100`, `borderTopColor: theme.color.brand`,
  spinning 900ms linear (RN `Animated`, same technique as `LoadingScreen`'s `Ring`); the
  button fill `palette.purple50`, `borderWidth: 3` `palette.purple100`, `volume-2` icon in
  `theme.color.brand`, `disabled`, `accessibilityState={{ busy: true }}`.
- **playing**: two soft pulse rings (`borderWidth: 3` `theme.color.brand`), animating
  `scale 1 → 1.55` + `opacity .55 → 0` over 1100ms, staggered 450ms; button fill brand,
  `volume-2` white.
- **error**: button fill `theme.color.card`, `borderWidth: 3` `theme.color.tryAgain`,
  `rotate-ccw` icon in `theme.color.tryAgain`; tapping calls `onPress` (retry).
- **idle**: brand fill, `volume-2` white, press dip (current look).
- Icon size `round(size * 0.42)`. Under reduce-motion the arc/pulse are static (no
  animation); the state is still conveyed by fill/border/icon + the status text.

### `PlayChip` — `src/components/PlayChip.tsx`
Props `{ status, onPress, label, size? = 40 }`. Round, size×size:
- **idle**: `palette.purple100` bg, `play` icon `theme.color.brand`.
- **loading**: small spinner (`size*0.5`, `borderWidth: 3` `palette.purple200`,
  `borderTopColor: theme.color.brand`, 800ms), `disabled`, `busy`.
- **playing**: `volume-2` icon.
- **error**: `borderWidth: 2` `theme.color.tryAgain`, `theme.color.tryAgainTint` bg,
  `rotate-ccw` icon.
- Icon size `round(size * 0.5)`.

### `AudioStatusText` — `src/components/AudioStatusText.tsx`
Props `{ status, idleText? = "Tap to hear it" }`. One line, `fontFamily body`, weight 700,
size 15, centered, `minHeight: 44`, `accessibilityLiveRegion="polite"`,
`accessibilityRole="text"`:
- idle → `idleText`, `theme.color.textMuted`
- loading → `"Getting the sound…"`, `theme.color.brand`
- playing → `"Listen carefully…"`, `theme.color.brand`
- error → `"Couldn't get the sound.\nTap to try again."`, `theme.color.tryAgain`
A light opacity "pop" on status change, disabled under reduce-motion.

## 7. PracticeScreen wiring (`src/screens/PracticeScreen.tsx`)

- Two `useAudio()` instances: `word` (hero) and `sentence` (chip).
- Hero `IconButton` → `<ListenButton status={word.status} onPress={() => word.request(item.word)} label={...} />`.
- The `"Tap to hear it"` hint `<Text>` → `<AudioStatusText status={word.status} />`.
- Sentence `Pressable` → `<PlayChip status={sentence.status} onPress={() => sentence.request(item.sentence!)} label="Hear the sentence" />`.
- Everything else on the screen (badge, word text, nav, dots) unchanged.
- **Deviation from the design, deliberate:** the design's idle hero button has a `0 6px 0`
  ledge; we keep the current idle look (no new ledge) to keep this change scoped to the
  feedback states. If the ledge is wanted, it's a small follow-up.

## 8. Testing (jest-expo)

- **`speak()` outcome (unit):** `"api"` on fetch/play success; `"native"` when fetch throws
  but `Speech.speak` succeeds; `"failed"` when both throw. (Extends the existing speech
  tests; mocks already in place.)
- **`useAudio` (hook, fake timers):** tap → `loading`; `speak` resolves `"api"` → `playing`
  → after the window → `idle`; `"native"` → `playing` (not error); `"failed"` → `error`; a
  second `request` cancels the prior idle timer; unmount clears the timer. `speak` mocked.
- **Component smoke tests:** `ListenButton`/`PlayChip`/`AudioStatusText` render for each
  status without throwing, and `AudioStatusText` shows the right copy per status.
- No real audio, no real timers leaking (fake timers restored).

## 9. Out of scope

- The Test, DictationPractice, DictationTest screens' buttons.
- "Error replaces the native fallback" (we keep the fallback).
- Real audio-end detection (playing uses a text-length timer, per the design).
- The idle-button ledge.
- On-device audio caching.

## 10. Note

Because the native fallback is kept, the **error state rarely appears** — only when the
device also can't speak (offline *and* no TTS engine). It is still implemented as the
genuine "no audio at all" case, but won't show in normal use.

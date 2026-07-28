# Practice audio loading/playing states Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show `loading → playing → error` feedback on the Practice page's hero listen button and its sentence play-chip while the TTS API is in flight, ported from the design's `AudioListen.jsx`, keeping the native-speech fallback.

**Architecture:** `speak()` returns an outcome so the UI can react. A framework-free `audioController` holds the `idle/loading/playing/error` state machine (unit-tested with fake timers + a mocked `speak`). A thin `useAudio` React hook wraps it; three presentational components (`ListenButton`, `PlayChip`, `AudioStatusText`) render the states with reduce-motion-aware animation. Only `PracticeScreen` is wired up.

**Tech Stack:** React Native + Expo SDK 54, Animated, jest-expo.

## Global Constraints

- **Node:** prefix every shell command with `source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && `.
- **git identity** is `tw-wong` — plain `git commit`, no `Co-Authored-By` trailer.
- **Test convention:** this app has ZERO component/hook render tests (no `@testing-library`/`react-test-renderer` installed) — all tests are pure-logic `.test.ts`. Do NOT add a render-testing dependency. Test the framework-free `audioController` and the pure copy helper; the React hook and components are verified by `tsc` and the [HUMAN] device check.
- **Keep the fallback:** `speak` still falls back to native on API failure; the UI shows `error` only when `speak` returns `"failed"` (both API and native failed).
- **Scope:** only `PracticeScreen` is wired. The 4 other `speak(...)` call sites are untouched and keep working (they ignore the new return value).
- **Colors (exact) — `import { theme, palette } from "@/theme/tokens"`:** brand `theme.color.brand`; loading fill `palette.purple50`; arc track / chip bg `palette.purple100`; chip spinner track `palette.purple200`; error fill `theme.color.card`; error border `theme.color.tryAgain`; chip error bg `theme.color.tryAgainTint`; muted `theme.color.textMuted`.
- **Copy (exact):** idle `"Tap to hear it"`; loading `"Getting the sound…"`; playing `"Listen carefully…"`; error `"Couldn't get the sound.\nTap to try again."` (note the real `…` ellipsis char and the `\n`).
- **Reduce-motion:** animations must be gated by a `useReduceMotion()` flag; under reduce-motion the spinner/pulse do not animate (state still shown via fill/border/icon/text).
- **Icons** (all exist in `Icon`): `volume-2`, `play`, `rotate-ccw`.

---

## Task 1: `speak()` returns an outcome

**Files:**
- Modify: `src/lib/speech.ts`
- Modify: `src/lib/speech.test.ts`

**Interfaces:**
- Produces: `export type SpeakOutcome = "api" | "native" | "failed"`; `speak(...)` now returns `Promise<SpeakOutcome>`. Task 2's controller consumes it.

- [ ] **Step 1: Add outcome tests to `src/lib/speech.test.ts`**

Append inside the existing file (it already mocks `expo-audio`/`expo-file-system`/`expo-speech` and defines `okResponse()`):

```ts
describe("speak — outcome", () => {
  it("returns 'api' when the Worker audio plays", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => okResponse());
    expect(await speak("beautiful")).toBe("api");
  });

  it("returns 'native' when the API fails but native speech succeeds", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => {
      throw new Error("network down");
    });
    expect(await speak("beautiful")).toBe("native");
  });

  it("returns 'failed' when both the API and native speech fail", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => {
      throw new Error("network down");
    });
    (Speech.speak as jest.Mock).mockImplementationOnce(() => {
      throw new Error("no tts engine");
    });
    expect(await speak("beautiful")).toBe("failed");
  });
});
```

- [ ] **Step 2: Run the speech tests, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/speech.test.ts 2>&1 | tail -12
```
Expected: FAIL — `speak` currently returns `undefined`, so `toBe("api"|"native"|"failed")` fails.

- [ ] **Step 3: Change `src/lib/speech.ts`**

Add the type, make `nativeSpeak` return success, and return the outcome from `speak`:

```ts
export type SpeakOutcome = "api" | "native" | "failed";
```

Replace `nativeSpeak`:
```ts
function nativeSpeak(text: string, rate: number, lang: string): boolean {
  try {
    Speech.stop();
    Speech.speak(text, { language: nativeLocale(lang), rate, pitch: 1.05 });
    return true;
  } catch {
    return false;
  }
}
```

Replace the `speak` signature + body tail:
```ts
export async function speak(text: string, rate = 0.85, lang = "en"): Promise<SpeakOutcome> {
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
    return "api";
  } catch {
    return nativeSpeak(text, rate, lang) ? "native" : "failed";
  }
}
```

- [ ] **Step 4: Run the speech tests, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/speech.test.ts 2>&1 | tail -6
```
Expected: all speech tests pass (the prior 9 + the 3 new outcome tests). The prior fallback tests still pass — they don't assert the return value.

- [ ] **Step 5: Full typecheck + suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0 (the 4 other `speak(...)` callers ignore the return, which is assignable to their `() => void` handlers); jest fully green.

- [ ] **Step 6: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/lib/speech.ts src/lib/speech.test.ts
git commit -m "feat: speak() returns 'api' | 'native' | 'failed' outcome"
```

---

## Task 2: `audioController` state machine + `useAudio` / `useReduceMotion` hooks

**Files:**
- Create: `src/lib/audioController.ts`
- Create: `src/lib/audioController.test.ts`
- Create: `src/hooks/useAudio.ts`
- Create: `src/hooks/useReduceMotion.ts`

**Interfaces:**
- Consumes: `speak`, `SpeakOutcome` (Task 1).
- Produces: `AudioStatus = "idle" | "loading" | "playing" | "error"`; `playingWindowMs(text)`; `createAudioController(onStatus, speakFn?)` → `{ request(text, rate?), dispose() }`; `useAudio()` → `{ status, request, reset }`; `useReduceMotion()` → `boolean`. Task 3's components consume `AudioStatus` + `useReduceMotion`; Task 4 uses `useAudio`.

- [ ] **Step 1: Write the failing controller test** `src/lib/audioController.test.ts`

```ts
import { createAudioController, playingWindowMs, type AudioStatus } from "./audioController";

describe("playingWindowMs", () => {
  it("is at least 900ms and grows with text length", () => {
    expect(playingWindowMs("hi")).toBe(900);
    expect(playingWindowMs("a".repeat(20))).toBe(1800);
  });
});

describe("createAudioController", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

  function setup(outcome: "api" | "native" | "failed") {
    const statuses: AudioStatus[] = [];
    const speakFn = jest.fn(async () => outcome);
    const c = createAudioController((s) => statuses.push(s), speakFn);
    return { statuses, speakFn, c };
  }

  it("goes loading -> playing -> idle on an api outcome", async () => {
    const { statuses, c } = setup("api");
    await c.request("beautiful");
    expect(statuses).toEqual(["loading", "playing"]);
    jest.advanceTimersByTime(playingWindowMs("beautiful"));
    expect(statuses).toEqual(["loading", "playing", "idle"]);
  });

  it("treats a native fallback as playing, not error", async () => {
    const { statuses, c } = setup("native");
    await c.request("hi");
    expect(statuses).toEqual(["loading", "playing"]);
  });

  it("goes to error when speak returns failed", async () => {
    const { statuses, c } = setup("failed");
    await c.request("hi");
    expect(statuses).toEqual(["loading", "error"]);
  });

  it("a new request supersedes the previous one", async () => {
    const { statuses, speakFn, c } = setup("api");
    await c.request("first");
    await c.request("second");
    expect(statuses).toEqual(["loading", "playing", "loading", "playing"]);
    expect(speakFn).toHaveBeenCalledTimes(2);
  });

  it("dispose clears the pending idle timer", async () => {
    const { statuses, c } = setup("api");
    await c.request("hi");
    c.dispose();
    jest.advanceTimersByTime(5000);
    expect(statuses).toEqual(["loading", "playing"]); // no late idle
  });
});
```

- [ ] **Step 2: Run it, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/audioController.test.ts 2>&1 | tail -8
```
Expected: FAIL — `./audioController` does not exist.

- [ ] **Step 3: Implement `src/lib/audioController.ts`**

```ts
import { speak, type SpeakOutcome } from "@/lib/speech";

export type AudioStatus = "idle" | "loading" | "playing" | "error";

export function playingWindowMs(text: string): number {
  return Math.max(900, text.length * 90);
}

export function createAudioController(
  onStatus: (status: AudioStatus) => void,
  speakFn: (text: string, rate?: number) => Promise<SpeakOutcome> = speak,
) {
  let reqId = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  function request(text: string, rate = 0.85): Promise<void> {
    clearTimer();
    const id = ++reqId;
    onStatus("loading");
    return speakFn(text, rate)
      .then((outcome) => {
        if (id !== reqId) return;
        if (outcome === "failed") {
          onStatus("error");
          return;
        }
        onStatus("playing");
        timer = setTimeout(() => {
          if (id === reqId) onStatus("idle");
        }, playingWindowMs(text));
      })
      .catch(() => {
        if (id === reqId) onStatus("error");
      });
  }

  function dispose(): void {
    clearTimer();
    reqId++;
  }

  return { request, dispose };
}
```

- [ ] **Step 4: Run it, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/lib/audioController.test.ts 2>&1 | tail -6
```
Expected: all controller tests pass.

- [ ] **Step 5: Create `src/hooks/useAudio.ts`**

```ts
import { useEffect, useRef, useState } from "react";
import { createAudioController, type AudioStatus } from "@/lib/audioController";

export function useAudio() {
  const [status, setStatus] = useState<AudioStatus>("idle");
  const ref = useRef<ReturnType<typeof createAudioController> | null>(null);
  if (ref.current === null) {
    ref.current = createAudioController(setStatus);
  }
  useEffect(() => () => ref.current?.dispose(), []);

  const request = (text: string, rate?: number) => {
    void ref.current!.request(text, rate);
  };
  const reset = () => {
    ref.current!.dispose();
    setStatus("idle");
  };
  return { status, request, reset };
}
```

- [ ] **Step 6: Create `src/hooks/useReduceMotion.ts`**

```ts
import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (active) setReduce(v);
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
  return reduce;
}
```

- [ ] **Step 7: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0; jest green (adds the controller tests).

- [ ] **Step 8: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/lib/audioController.ts src/lib/audioController.test.ts src/hooks/useAudio.ts src/hooks/useReduceMotion.ts
git commit -m "feat: audioController state machine + useAudio/useReduceMotion hooks"
```

---

## Task 3: `AudioStatusText`, `ListenButton`, `PlayChip` components

**Files:**
- Create: `src/components/AudioStatusText.tsx`
- Create: `src/components/AudioStatusText.test.ts`
- Create: `src/components/ListenButton.tsx`
- Create: `src/components/PlayChip.tsx`

**Interfaces:**
- Consumes: `AudioStatus` (Task 2), `useReduceMotion` (Task 2), `Icon`, `theme`/`palette`.
- Produces: `AudioStatusText`, `ListenButton`, `PlayChip` (default-size 120 / 40) + the pure `audioStatusCopy`. Task 4 renders all three.

- [ ] **Step 1: Write the failing copy test** `src/components/AudioStatusText.test.ts`

```ts
import { audioStatusCopy } from "./AudioStatusText";

describe("audioStatusCopy", () => {
  it("uses the idle text when idle", () => {
    expect(audioStatusCopy("idle", "Tap to hear it").text).toBe("Tap to hear it");
  });
  it("shows the loading and playing lines", () => {
    expect(audioStatusCopy("loading", "x").text).toBe("Getting the sound…");
    expect(audioStatusCopy("playing", "x").text).toBe("Listen carefully…");
  });
  it("shows the two-line error copy", () => {
    expect(audioStatusCopy("error", "x").text).toBe("Couldn't get the sound.\nTap to try again.");
  });
});
```

- [ ] **Step 2: Run it, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/components/AudioStatusText.test.ts 2>&1 | tail -8
```
Expected: FAIL — module/`audioStatusCopy` not found.

- [ ] **Step 3: Create `src/components/AudioStatusText.tsx`**

```tsx
import { Text, StyleSheet } from "react-native";
import { theme } from "@/theme/tokens";
import type { AudioStatus } from "@/lib/audioController";

export function audioStatusCopy(status: AudioStatus, idleText: string): { text: string; color: string } {
  switch (status) {
    case "loading":
      return { text: "Getting the sound…", color: theme.color.brand };
    case "playing":
      return { text: "Listen carefully…", color: theme.color.brand };
    case "error":
      return { text: "Couldn't get the sound.\nTap to try again.", color: theme.color.tryAgain };
    default:
      return { text: idleText, color: theme.color.textMuted };
  }
}

export function AudioStatusText({ status, idleText = "Tap to hear it" }: { status: AudioStatus; idleText?: string }) {
  const { text, color } = audioStatusCopy(status, idleText);
  return (
    <Text accessibilityLiveRegion="polite" style={[styles.text, { color }]}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: theme.font.body.bold, fontSize: 15, textAlign: "center", minHeight: 44, marginTop: 6 },
});
```

- [ ] **Step 4: Run the copy test, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx jest src/components/AudioStatusText.test.ts 2>&1 | tail -6
```
Expected: the 3 copy tests pass.

- [ ] **Step 5: Create `src/components/ListenButton.tsx`**

```tsx
import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/components/Icon";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { theme, palette } from "@/theme/tokens";
import type { AudioStatus } from "@/lib/audioController";

export function ListenButton({ status, onPress, label, size = 120 }: {
  status: AudioStatus; onPress: () => void; label: string; size?: number;
}) {
  const reduceMotion = useReduceMotion();
  const loading = status === "loading";
  const playing = status === "playing";
  const error = status === "error";
  const iconName = error ? "rotate-ccw" : "volume-2";
  const iconColor = error ? theme.color.tryAgain : loading ? theme.color.brand : "#fff";

  return (
    <View style={{ width: size, height: size, marginVertical: 8, alignItems: "center", justifyContent: "center" }}>
      {loading && <SpinArc reduceMotion={reduceMotion} />}
      {playing && <PulseRings size={size} reduceMotion={reduceMotion} />}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={loading ? "Getting the sound" : label}
        accessibilityState={{ busy: loading, disabled: loading }}
        disabled={loading}
        onPress={loading ? undefined : onPress}
        style={({ pressed }) => [
          styles.btn,
          { width: size, height: size, borderRadius: theme.radius.pill },
          error
            ? { backgroundColor: theme.color.card, borderWidth: 3, borderColor: theme.color.tryAgain }
            : loading
            ? { backgroundColor: palette.purple50, borderWidth: 3, borderColor: palette.purple100 }
            : { backgroundColor: theme.color.brand },
          pressed && !loading && { transform: [{ translateY: 3 }] },
        ]}
      >
        <Icon name={iconName} size={Math.round(size * 0.42)} color={iconColor} />
      </Pressable>
    </View>
  );
}

function SpinArc({ reduceMotion }: { reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute", top: -9, left: -9, right: -9, bottom: -9,
        borderRadius: theme.radius.pill, borderWidth: 5,
        borderColor: palette.purple100, borderTopColor: theme.color.brand,
        transform: [{ rotate }],
      }}
    />
  );
}

function PulseRings({ size, reduceMotion }: { size: number; reduceMotion: boolean }) {
  const rings = useRef([new Animated.Value(0), new Animated.Value(0)]).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loops = rings.map((v, i) =>
      Animated.loop(Animated.sequence([
        Animated.delay(i * 450),
        Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ])),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [reduceMotion, rings]);
  return (
    <>
      {rings.map((v, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute", top: 0, left: 0, width: size, height: size,
            borderRadius: theme.radius.pill, borderWidth: 3, borderColor: theme.color.brand,
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
          }}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  btn: { alignItems: "center", justifyContent: "center" },
});
```

- [ ] **Step 6: Create `src/components/PlayChip.tsx`**

```tsx
import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet } from "react-native";
import { Icon } from "@/components/Icon";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { theme, palette } from "@/theme/tokens";
import type { AudioStatus } from "@/lib/audioController";

export function PlayChip({ status, onPress, label, size = 40 }: {
  status: AudioStatus; onPress: () => void; label: string; size?: number;
}) {
  const reduceMotion = useReduceMotion();
  const loading = status === "loading";
  const error = status === "error";
  const playing = status === "playing";
  const iconName = error ? "rotate-ccw" : playing ? "volume-2" : "play";
  const iconColor = error ? theme.color.tryAgain : theme.color.brand;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={loading ? "Getting the sound" : label}
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={loading ? undefined : onPress}
      style={[
        styles.chip,
        { width: size, height: size, borderRadius: theme.radius.pill },
        error
          ? { backgroundColor: theme.color.tryAgainTint, borderWidth: 2, borderColor: theme.color.tryAgain }
          : { backgroundColor: palette.purple100 },
      ]}
    >
      {loading ? (
        <ChipSpinner size={size} reduceMotion={reduceMotion} />
      ) : (
        <Icon name={iconName} size={Math.round(size * 0.5)} color={iconColor} />
      )}
    </Pressable>
  );
}

function ChipSpinner({ size, reduceMotion }: { size: number; reduceMotion: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 800, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
  const d = Math.round(size * 0.5);
  return (
    <Animated.View
      style={{
        width: d, height: d, borderRadius: theme.radius.pill, borderWidth: 3,
        borderColor: palette.purple200, borderTopColor: theme.color.brand,
        transform: [{ rotate }],
      }}
    />
  );
}

const styles = StyleSheet.create({
  chip: { alignItems: "center", justifyContent: "center" },
});
```

- [ ] **Step 7: Typecheck + full suite**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc 0; jest green (adds the copy test).

- [ ] **Step 8: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/components/AudioStatusText.tsx src/components/AudioStatusText.test.ts src/components/ListenButton.tsx src/components/PlayChip.tsx
git commit -m "feat: ListenButton/PlayChip/AudioStatusText audio-state components"
```

---

## Task 4: Wire PracticeScreen

**Files:**
- Modify: `src/screens/PracticeScreen.tsx`

**Interfaces:**
- Consumes: `useAudio` (Task 2); `ListenButton`, `PlayChip`, `AudioStatusText` (Task 3).

- [ ] **Step 1: Rewrite `src/screens/PracticeScreen.tsx`**

```tsx
import { useEffect } from "react";
import { Text, View, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Screen } from "@/components/Screen";
import { Card } from "@/components/Card";
import { Badge } from "@/components/Badge";
import { Icon } from "@/components/Icon";
import { IconButton } from "@/components/IconButton";
import { ListenButton } from "@/components/ListenButton";
import { PlayChip } from "@/components/PlayChip";
import { AudioStatusText } from "@/components/AudioStatusText";
import { useAudio } from "@/hooks/useAudio";
import { TopBar } from "./TopBar";
import { useSession } from "@/state/SessionContext";
import { theme } from "@/theme/tokens";

export function PracticeScreen() {
  const router = useRouter();
  const { week, index, setIndex } = useSession();
  const item = week.words[index];
  const last = week.words.length - 1;
  const word = useAudio();
  const sentence = useAudio();

  // Reset the audio feedback when navigating to a different word.
  useEffect(() => {
    word.reset();
    sentence.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  return (
    <Screen>
      <TopBar mode="practice" onMode={(m) => { setIndex(0); router.replace(m === "test" ? "/test" : "/practice"); }}
        onBack={() => router.replace("/home")} />

      <View style={styles.body}>
        <Badge tone="brand">Word {index + 1} of {week.words.length}</Badge>
        <AudioStatusText status={word.status} />
        <ListenButton status={word.status} label={`Listen to ${item.word}`}
          onPress={() => word.request(item.word)} />
        <Text style={styles.word}>{item.word}</Text>
        {item.sentence ? (
          <Card tone="tint" pad="md" elevation="none" style={styles.sentence}>
            <PlayChip status={sentence.status} label="Hear the sentence"
              onPress={() => sentence.request(item.sentence!)} />
            <Text style={styles.sentenceText}>{item.sentence}</Text>
          </Card>
        ) : null}
      </View>

      <View style={styles.nav}>
        <IconButton tone="soft" label="Previous word" disabled={index === 0} onPress={() => setIndex(Math.max(0, index - 1))}>
          <Icon name="chevron-left" size={26} color={theme.color.brand} />
        </IconButton>
        <View style={{ flexDirection: "row", gap: 7 }}>
          {week.words.map((_, i) => (
            <View key={i} style={{ width: i === index ? 12 : 9, height: i === index ? 12 : 9, borderRadius: 999,
              backgroundColor: i === index ? theme.color.brand : theme.color.border }} />
          ))}
        </View>
        <IconButton tone="soft" label="Next word" disabled={index === last} onPress={() => setIndex(Math.min(last, index + 1))}>
          <Icon name="chevron-right" size={26} color={theme.color.brand} />
        </IconButton>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24, gap: 8 },
  word: { fontFamily: theme.font.display.bold, fontSize: theme.text.word, color: theme.color.textStrong, letterSpacing: theme.tracking.word, textAlign: "center" },
  sentence: { marginTop: 14, width: "100%", flexDirection: "row", alignItems: "center", gap: 12 },
  sentenceText: { flex: 1, fontFamily: theme.font.body.semibold, fontSize: 15, color: theme.color.textBody },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 28, paddingTop: 12, paddingBottom: 30 },
});
```
(The old `styles.hint` and `styles.playBtn` are removed — `AudioStatusText` and `PlayChip` replace them. `speak` is no longer imported here.)

- [ ] **Step 2: Typecheck + full suite + no other screens changed**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
git status --porcelain "src/screens/*.tsx" | grep -v "PracticeScreen" || echo "only PracticeScreen changed"
```
Expected: tsc 0; jest fully green; only `PracticeScreen.tsx` changed among screens.

- [ ] **Step 3: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add src/screens/PracticeScreen.tsx
git commit -m "feat: Practice screen shows loading/playing states on its listen controls"
```

- [ ] **Step 4: [HUMAN] Verify on a device / simulator**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx expo start
```
On Practice: tap the hero button → spinning arc + "Getting the sound…" while it fetches, then the pulse + "Listen carefully…" as it plays, then back to idle. The sentence chip shows its small spinner. Force the error state with an unreachable Worker:
```bash
EXPO_PUBLIC_TTS_URL="https://invalid.example.invalid" npx expo start
```
(Because the native fallback is kept, the device voice will usually still speak — so `error` typically appears only if native speech is also unavailable, e.g. on a simulator with no TTS voice. Confirm the loading/playing states either way.) Also toggle **Reduce Motion** in accessibility settings and confirm the arc/pulse stop while the text still changes.

---

## Self-Review (completed by plan author)

**Spec coverage:** States `idle/loading/playing/error` with fallback preserved (§2, §4) → Task 1 outcome + Task 2 controller (`failed`→error only). Scope = Practice hero + chip (§2) → Task 4. `speak` returns `"api"|"native"|"failed"` (§5) → Task 1. Components with exact colors/copy + reduce-motion + a11y (§6) → Task 3 + `useReduceMotion` (Task 2). `useAudio` + text-length playing window (§4) → Task 2. PracticeScreen wiring, other screens untouched (§7) → Task 4 + its Step 2 check. Testing = framework-free controller + pure copy helper, no render lib (§8) → Tasks 2–3, honoring the app's convention. Deviations (idle ledge dropped; rare error) noted (§7, §10) → carried into Task 4 [HUMAN] note. ✓

**Placeholder scan:** No TBD/TODO. Every code step is complete; every command states expected output. The `…` and `\n` in copy are the exact required characters. The only unexecuted step is the [HUMAN] device verification, with full commands. ✓

**Type/name consistency:** `SpeakOutcome` (Task 1) is imported by `audioController` (Task 2). `AudioStatus` (Task 2) is imported by `useAudio` and all three components (Tasks 2–3). `createAudioController(onStatus, speakFn?)`, `playingWindowMs`, `useAudio() → {status, request, reset}`, `useReduceMotion() → boolean` are defined in Task 2 and consumed with identical shapes in the tests and Task 4. `audioStatusCopy(status, idleText)` is defined and tested in Task 3. The color tokens (`palette.purple50/100/200`, `theme.color.brand/card/tryAgain/tryAgainTint/textMuted`) and icon names (`volume-2`/`play`/`rotate-ccw`) all exist (verified against `tokens.ts` and `Icon.tsx`). ✓

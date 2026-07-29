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

function nativeSpeak(text: string, rate: number, lang: string): boolean {
  try {
    Speech.stop();
    Speech.speak(text, { language: nativeLocale(lang), rate, pitch: 1.05 });
    return true;
  } catch {
    return false;
  }
}

// --- public API ---

export type SpeakOutcome = "api" | "native" | "failed";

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

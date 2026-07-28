import * as Speech from "expo-speech";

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

export function speak(text: string, rate = 0.85): void {
  try {
    Speech.stop();
    Speech.speak(text, { language: "en-GB", rate, pitch: 1.05 });
  } catch {
    // TTS is best-effort; never throw into the UI.
  }
}

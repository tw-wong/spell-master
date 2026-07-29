import { speak, type SpeakOutcome } from "@/lib/speech";

export type AudioStatus = "idle" | "loading" | "playing" | "error";

export function playingWindowMs(text: string): number {
  return Math.max(900, text.length * 90);
}

export function createAudioController(
  onStatus: (status: AudioStatus) => void,
  speakFn: (text: string, rate?: number, lang?: string) => Promise<SpeakOutcome> = speak,
) {
  let reqId = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  function request(text: string, rate = 0.85, lang = "en"): Promise<void> {
    clearTimer();
    const id = ++reqId;
    onStatus("loading");
    return speakFn(text, rate, lang)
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

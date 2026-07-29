import { useEffect, useRef, useState } from "react";
import { createAudioController, type AudioStatus } from "@/lib/audioController";

export function useAudio() {
  const [status, setStatus] = useState<AudioStatus>("idle");
  const ref = useRef<ReturnType<typeof createAudioController> | null>(null);
  if (ref.current === null) {
    ref.current = createAudioController(setStatus);
  }
  useEffect(() => () => ref.current?.dispose(), []);

  const request = (text: string, rate?: number, lang?: string) => {
    void ref.current!.request(text, rate, lang);
  };
  const reset = () => {
    ref.current!.dispose();
    setStatus("idle");
  };
  return { status, request, reset };
}

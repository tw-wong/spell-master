export const MAX_TEXT_LENGTH = 200;
export const SPEAKING_RATE = 0.85;

export const VOICES: Record<string, { languageCode: string; name: string }> = {
  en: { languageCode: "en-US", name: "en-US-Neural2-C" },
  zh: { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-A" },
  ms: { languageCode: "ms-MY", name: "ms-MY-Wavenet-A" },
};

export type ValidatedParams =
  | { ok: true; text: string; lang: string }
  | { ok: false; error: string };

export function validateParams(text: string | null, lang: string | null): ValidatedParams {
  const cleanText = (text ?? "").trim();
  if (!cleanText || cleanText.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `text is required, max ${MAX_TEXT_LENGTH} chars` };
  }
  const cleanLang = (lang ?? "").trim() || "en";
  if (!Object.hasOwn(VOICES, cleanLang)) {
    return { ok: false, error: `lang must be one of: ${Object.keys(VOICES).join(", ")}` };
  }
  return { ok: true, text: cleanText, lang: cleanLang };
}

export function buildSynthesisRequest(text: string, lang: string) {
  return {
    input: { text },
    voice: VOICES[lang],
    audioConfig: { audioEncoding: "MP3", speakingRate: SPEAKING_RATE },
  };
}

export function decodeBase64Audio(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export function toAudioBytes(result: unknown): Uint8Array | null {
  if (result instanceof Uint8Array) return result;
  if (result instanceof ArrayBuffer) return new Uint8Array(result);
  if (
    result &&
    typeof result === "object" &&
    "audio" in result &&
    typeof (result as { audio: unknown }).audio === "string"
  ) {
    return decodeBase64Audio((result as { audio: string }).audio);
  }
  return null;
}

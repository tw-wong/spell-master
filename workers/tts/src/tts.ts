export const MAX_TEXT_LENGTH = 200;
export const ALLOWED_LANGS: readonly string[] = ["en"];

export type ValidatedParams =
  | { ok: true; text: string; lang: string }
  | { ok: false; error: string };

export function validateParams(text: string | null, lang: string | null): ValidatedParams {
  const cleanText = (text ?? "").trim();
  if (!cleanText) return { ok: false, error: "Missing required parameter: text" };
  if (cleanText.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `text must be ${MAX_TEXT_LENGTH} characters or fewer` };
  }
  const cleanLang = (lang ?? "").trim() || "en";
  if (!ALLOWED_LANGS.includes(cleanLang)) {
    return { ok: false, error: `Unsupported lang: ${cleanLang}` };
  }
  return { ok: true, text: cleanText, lang: cleanLang };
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

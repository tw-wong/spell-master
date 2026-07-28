import { describe, it, expect } from "vitest";
import {
  validateParams,
  buildSynthesisRequest,
  decodeBase64Audio,
  VOICES,
  MAX_TEXT_LENGTH,
  SPEAKING_RATE,
} from "./tts";

describe("validateParams", () => {
  it("accepts text and defaults lang to en", () => {
    expect(validateParams("beautiful", null)).toEqual({ ok: true, text: "beautiful", lang: "en" });
  });

  it("trims surrounding whitespace", () => {
    expect(validateParams("  beautiful  ", "en")).toEqual({ ok: true, text: "beautiful", lang: "en" });
  });

  it("accepts each supported language", () => {
    for (const lang of Object.keys(VOICES)) {
      expect(validateParams("hi", lang)).toEqual({ ok: true, text: "hi", lang });
    }
  });

  it("rejects missing text with the combined message", () => {
    expect(validateParams(null, "en")).toEqual({ ok: false, error: "text is required, max 200 chars" });
  });

  it("rejects whitespace-only text", () => {
    expect(validateParams("   ", "en").ok).toBe(false);
  });

  it("accepts text at exactly the limit", () => {
    expect(validateParams("a".repeat(MAX_TEXT_LENGTH), "en").ok).toBe(true);
  });

  it("rejects over-limit text with the same combined message", () => {
    expect(validateParams("a".repeat(MAX_TEXT_LENGTH + 1), "en")).toEqual({
      ok: false,
      error: "text is required, max 200 chars",
    });
  });

  it("rejects an unsupported lang listing the allowed set", () => {
    expect(validateParams("hi", "jp")).toEqual({
      ok: false,
      error: "lang must be one of: en, zh, ms",
    });
  });

  it("rejects inherited object keys as lang", () => {
    for (const bad of ["constructor", "toString", "hasOwnProperty"]) {
      expect(validateParams("hi", bad)).toEqual({
        ok: false,
        error: "lang must be one of: en, zh, ms",
      });
    }
  });

  it("uses a 0.85 speaking rate", () => {
    expect(SPEAKING_RATE).toBe(0.85);
  });
});

describe("buildSynthesisRequest", () => {
  it("maps each lang to its Google voice with MP3 + 0.85 rate", () => {
    expect(buildSynthesisRequest("beautiful", "en")).toEqual({
      input: { text: "beautiful" },
      voice: { languageCode: "en-US", name: "en-US-Neural2-C" },
      audioConfig: { audioEncoding: "MP3", speakingRate: SPEAKING_RATE },
    });
    expect(buildSynthesisRequest("你好", "zh").voice).toEqual({
      languageCode: "cmn-CN",
      name: "cmn-CN-Wavenet-A",
    });
    expect(buildSynthesisRequest("selamat", "ms").voice).toEqual({
      languageCode: "ms-MY",
      name: "ms-MY-Wavenet-A",
    });
  });
});

describe("decodeBase64Audio", () => {
  it("decodes base64 to the original bytes", () => {
    const original = "ID3-fake-mp3";
    const bytes = decodeBase64Audio(btoa(original));
    expect(Array.from(bytes)).toEqual(Array.from(original, (c) => c.charCodeAt(0)));
  });

  it("round-trips high bytes outside the ASCII range", () => {
    const original = [0x00, 0x7f, 0x80, 0xff];
    const bytes = decodeBase64Audio(btoa(String.fromCharCode(...original)));
    expect(Array.from(bytes)).toEqual(original);
  });
});

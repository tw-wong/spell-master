import { describe, it, expect } from "vitest";
import { validateParams, decodeBase64Audio, toAudioBytes, MAX_TEXT_LENGTH } from "./tts";

describe("validateParams", () => {
  it("accepts text and defaults lang to en", () => {
    expect(validateParams("Thursday", null)).toEqual({ ok: true, text: "Thursday", lang: "en" });
  });

  it("trims surrounding whitespace", () => {
    expect(validateParams("  Thursday  ", "en")).toEqual({ ok: true, text: "Thursday", lang: "en" });
  });

  it("rejects missing text", () => {
    expect(validateParams(null, "en")).toEqual({ ok: false, error: "Missing required parameter: text" });
  });

  it("rejects whitespace-only text", () => {
    expect(validateParams("   ", "en").ok).toBe(false);
  });

  it("accepts text at exactly the limit", () => {
    expect(validateParams("a".repeat(MAX_TEXT_LENGTH), "en").ok).toBe(true);
  });

  it("rejects text over the limit", () => {
    const res = validateParams("a".repeat(MAX_TEXT_LENGTH + 1), "en");
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toMatch(/200/);
  });

  it("rejects an unsupported lang", () => {
    const res = validateParams("Thursday", "fr");
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.error).toMatch(/fr/);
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
    const b64 = btoa(String.fromCharCode(...original));
    const bytes = decodeBase64Audio(b64);
    expect(Array.from(bytes)).toEqual(original);
  });
});

describe("toAudioBytes", () => {
  it("returns a Uint8Array as-is", () => {
    const input = new Uint8Array([0x00, 0x7f, 0x80, 0xff]);
    const result = toAudioBytes(input);
    expect(result).toBe(input);
    expect(Array.from(result ?? [])).toEqual([0x00, 0x7f, 0x80, 0xff]);
  });

  it("wraps an ArrayBuffer in a Uint8Array", () => {
    const buf = new Uint8Array([0x01, 0x02, 0x03]).buffer;
    const result = toAudioBytes(buf);
    expect(result).toBeInstanceOf(Uint8Array);
    expect(Array.from(result ?? [])).toEqual([0x01, 0x02, 0x03]);
  });

  it("base64-decodes an object with a string audio property", () => {
    const original = "ID3-fake-mp3";
    const result = toAudioBytes({ audio: btoa(original) });
    expect(Array.from(result ?? [])).toEqual(Array.from(original, (c) => c.charCodeAt(0)));
  });

  it("returns null for null", () => {
    expect(toAudioBytes(null)).toBeNull();
  });

  it("returns null for undefined", () => {
    expect(toAudioBytes(undefined)).toBeNull();
  });

  it("returns null for an object with a non-string audio property", () => {
    expect(toAudioBytes({ audio: 123 })).toBeNull();
  });

  it("returns null for a plain string", () => {
    expect(toAudioBytes("audio-data")).toBeNull();
  });

  it("returns null for a number", () => {
    expect(toAudioBytes(42)).toBeNull();
  });
});

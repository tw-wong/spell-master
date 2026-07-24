import { describe, it, expect } from "vitest";
import { validateParams, decodeBase64Audio, MAX_TEXT_LENGTH } from "./tts";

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
});

jest.mock("expo-speech");

import { buildTtsUrl, toPlaybackRate, nativeLocale } from "./speech";

describe("buildTtsUrl", () => {
  it("URL-encodes the text and includes the lang", () => {
    const url = buildTtsUrl("eat ice cream", "en");
    expect(url).toContain("/tts?");
    expect(url).toContain("text=eat%20ice%20cream");
    expect(url).toContain("lang=en");
  });

  it("passes non-en langs through and encodes non-ASCII text", () => {
    const url = buildTtsUrl("你好", "zh");
    expect(url).toContain("lang=zh");
    expect(url).toContain("text=%E4%BD%A0%E5%A5%BD");
  });
});

describe("toPlaybackRate", () => {
  it("plays normal speed at the default rate", () => {
    expect(toPlaybackRate(0.85)).toBe(1.0);
    expect(toPlaybackRate(1.0)).toBe(1.0);
  });

  it("slows down for the 'slower' rate", () => {
    expect(toPlaybackRate(0.55)).toBe(0.6);
    expect(toPlaybackRate(0.5)).toBe(0.6);
  });
});

describe("nativeLocale", () => {
  it("maps supported langs and defaults unknown to en-GB", () => {
    expect(nativeLocale("en")).toBe("en-GB");
    expect(nativeLocale("zh")).toBe("zh-CN");
    expect(nativeLocale("ms")).toBe("ms-MY");
    expect(nativeLocale("xx")).toBe("en-GB");
  });
});

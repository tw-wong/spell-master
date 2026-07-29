const mockPlayer = {
  shouldCorrectPitch: false,
  setPlaybackRate: jest.fn(),
  play: jest.fn(),
  pause: jest.fn(),
  remove: jest.fn(),
};
// NOTE: createAudioPlayer/setAudioModeAsync are defined inline in the factory
// (rather than as outer consts referenced by the factory) because
// babel-plugin-jest-hoist forbids a jest.mock() factory from closing over an
// out-of-scope variable unless its name is prefixed with "mock". Defining
// them here and importing the mocked bindings below (same pattern already
// used for expo-speech) keeps every assertion identical.
jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(() => mockPlayer),
  setAudioModeAsync: jest.fn(async () => {}),
}));

const writeMock = jest.fn();
// NOTE: a plain `function` declaration (not a `class`) is used here because
// function declarations are fully hoisted by the JS engine itself (body and
// all). babel-plugin-jest-hoist physically relocates the jest.mock() call
// below to the very top of the file, above this declaration's textual
// position — with a `class` (which is TDZ'd / only var-hoisted as an empty
// binding under this preset's transpilation target) the factory would
// capture `undefined` for `File`; a hoisted function avoids that.
interface MockFileInstance {
  uri: string;
  write: jest.Mock;
}
function MockFile(this: MockFileInstance, _dir: unknown, _name: string) {
  this.uri = "file:///cache/tts.mp3";
  this.write = writeMock;
}
jest.mock("expo-file-system", () => ({ File: MockFile, Paths: { cache: "file:///cache" } }));

jest.mock("expo-speech", () => ({ speak: jest.fn(), stop: jest.fn() }));

import * as Speech from "expo-speech";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { buildTtsUrl, toPlaybackRate, nativeLocale, speak } from "./speech";

function okResponse() {
  return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPlayer.shouldCorrectPitch = false;
});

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

describe("speak — API path", () => {
  it("fetches, writes the file, and plays without native speech", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => okResponse());
    await speak("beautiful");
    expect(createAudioPlayer).toHaveBeenCalledWith({ uri: "file:///cache/tts.mp3" });
    expect(writeMock).toHaveBeenCalledTimes(1);
    expect(mockPlayer.play).toHaveBeenCalledTimes(1);
    expect(Speech.speak).not.toHaveBeenCalled();
  });

  it("plays normal speed by default and slower for the reduced rate", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => okResponse());
    await speak("beautiful");
    expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(1.0);
    await speak("beautiful", 0.55);
    expect(mockPlayer.setPlaybackRate).toHaveBeenLastCalledWith(0.6);
  });
});

describe("speak — fallback", () => {
  it("falls back to native when the API returns non-OK", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => ({
      ok: false,
      status: 502,
      arrayBuffer: async () => new ArrayBuffer(0),
    }));
    await speak("beautiful");
    expect(createAudioPlayer).not.toHaveBeenCalled();
    expect(Speech.speak).toHaveBeenCalledWith("beautiful", {
      language: "en-GB",
      rate: 0.85,
      pitch: 1.05,
    });
  });

  it("falls back to native when fetch throws (network/timeout)", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => {
      throw new Error("network down");
    });
    await speak("beautiful", 0.55);
    expect(Speech.speak).toHaveBeenCalledWith("beautiful", {
      language: "en-GB",
      rate: 0.55,
      pitch: 1.05,
    });
  });
});

describe("speak — outcome", () => {
  it("returns 'api' when the Worker audio plays", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => okResponse());
    expect(await speak("beautiful")).toBe("api");
  });

  it("returns 'native' when the API fails but native speech succeeds", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => {
      throw new Error("network down");
    });
    expect(await speak("beautiful")).toBe("native");
  });

  it("returns 'failed' when both the API and native speech fail", async () => {
    (global as unknown as { fetch: jest.Mock }).fetch = jest.fn(async () => {
      throw new Error("network down");
    });
    (Speech.speak as jest.Mock).mockImplementationOnce(() => {
      throw new Error("no tts engine");
    });
    expect(await speak("beautiful")).toBe("failed");
  });
});

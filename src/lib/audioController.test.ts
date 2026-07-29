// audioController.ts imports the real `speak` from "@/lib/speech" as its
// default speakFn (every test below injects its own mock speakFn instead,
// so the real implementation is never invoked) — but the module-level
// import chain still pulls in expo-audio/expo-file-system/expo-speech,
// which crash under jest unless mocked, same as in speech.test.ts.
jest.mock("expo-audio", () => ({
  createAudioPlayer: jest.fn(),
  setAudioModeAsync: jest.fn(async () => {}),
}));
jest.mock("expo-file-system", () => ({ File: jest.fn(), Paths: { cache: "file:///cache" } }));
jest.mock("expo-speech", () => ({ speak: jest.fn(), stop: jest.fn() }));

import { createAudioController, playingWindowMs, type AudioStatus } from "./audioController";

describe("playingWindowMs", () => {
  it("is at least 900ms and grows with text length", () => {
    expect(playingWindowMs("hi")).toBe(900);
    expect(playingWindowMs("a".repeat(20))).toBe(1800);
  });
});

describe("createAudioController", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

  function setup(outcome: "api" | "native" | "failed") {
    const statuses: AudioStatus[] = [];
    const speakFn = jest.fn(async () => outcome);
    const c = createAudioController((s) => statuses.push(s), speakFn);
    return { statuses, speakFn, c };
  }

  it("goes loading -> playing -> idle on an api outcome", async () => {
    const { statuses, c } = setup("api");
    await c.request("beautiful");
    expect(statuses).toEqual(["loading", "playing"]);
    jest.advanceTimersByTime(playingWindowMs("beautiful"));
    expect(statuses).toEqual(["loading", "playing", "idle"]);
  });

  it("treats a native fallback as playing, not error", async () => {
    const { statuses, c } = setup("native");
    await c.request("hi");
    expect(statuses).toEqual(["loading", "playing"]);
  });

  it("goes to error when speak returns failed", async () => {
    const { statuses, c } = setup("failed");
    await c.request("hi");
    expect(statuses).toEqual(["loading", "error"]);
  });

  it("a new request supersedes the previous one", async () => {
    const { statuses, speakFn, c } = setup("api");
    await c.request("first");
    await c.request("second");
    expect(statuses).toEqual(["loading", "playing", "loading", "playing"]);
    expect(speakFn).toHaveBeenCalledTimes(2);
  });

  it("dispose clears the pending idle timer", async () => {
    const { statuses, c } = setup("api");
    await c.request("hi");
    c.dispose();
    jest.advanceTimersByTime(5000);
    expect(statuses).toEqual(["loading", "playing"]); // no late idle
  });

  it("ignores a stale in-flight request that resolves after a newer one", async () => {
    const statuses: AudioStatus[] = [];
    let resolveFirst!: (o: "api") => void;
    const speakFn = jest
      .fn()
      .mockImplementationOnce(() => new Promise<"api">((r) => { resolveFirst = r; }))
      .mockImplementationOnce(async () => "api");
    const c = createAudioController((s) => statuses.push(s), speakFn);

    const first = c.request("first"); // loading (id 1); speakFn stays pending
    const second = c.request("second"); // loading (id 2); resolves -> playing
    await second;
    resolveFirst("api"); // the stale first request resolves late — must be ignored
    await first;

    expect(statuses).toEqual(["loading", "loading", "playing"]); // first never emits "playing"
    expect(speakFn).toHaveBeenCalledTimes(2);
  });

  it("goes to error when speak rejects", async () => {
    const statuses: AudioStatus[] = [];
    const speakFn = jest.fn(async () => {
      throw new Error("boom");
    });
    const c = createAudioController((s) => statuses.push(s), speakFn);
    await c.request("hi");
    expect(statuses).toEqual(["loading", "error"]);
  });

  it("passes the language through to speak", async () => {
    const statuses: AudioStatus[] = [];
    const speakFn = jest.fn(async () => "api" as const);
    const c = createAudioController((s) => statuses.push(s), speakFn);
    await c.request("你好", 0.85, "zh");
    expect(speakFn).toHaveBeenCalledWith("你好", 0.85, "zh");
  });
});

import { audioStatusCopy } from "./AudioStatusText";

describe("audioStatusCopy", () => {
  it("uses the idle text when idle", () => {
    expect(audioStatusCopy("idle", "Tap to hear it").text).toBe("Tap to hear it");
  });
  it("shows the loading and playing lines", () => {
    expect(audioStatusCopy("loading", "x").text).toBe("Getting the sound…");
    expect(audioStatusCopy("playing", "x").text).toBe("Listen carefully…");
  });
  it("shows the two-line error copy", () => {
    expect(audioStatusCopy("error", "x").text).toBe("Couldn't get the sound.\nTap to try again.");
  });
});

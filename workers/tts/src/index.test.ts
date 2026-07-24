import { describe, it, expect, vi, afterEach } from "vitest";
import worker from "./index";

const AUDIO = btoa("ID3-fake-mp3");

function envWith(run: (model: string, input: unknown) => Promise<unknown>) {
  return { AI: { run } } as unknown as Parameters<typeof worker.fetch>[1];
}
const okEnv = () => envWith(async () => ({ audio: AUDIO }));
const req = (path: string, method = "GET") => new Request(`https://tts.test${path}`, { method });

describe("worker fetch", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("GET /health returns ok", async () => {
    const res = await worker.fetch(req("/health"), okEnv());
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("unknown path returns 404", async () => {
    const res = await worker.fetch(req("/nope"), okEnv());
    expect(res.status).toBe(404);
  });

  it("non-GET returns 405", async () => {
    const res = await worker.fetch(req("/tts", "POST"), okEnv());
    expect(res.status).toBe(405);
  });

  it("missing text returns 400", async () => {
    let callCount = 0;
    const env = envWith(async () => {
      callCount += 1;
      return { audio: AUDIO };
    });
    const res = await worker.fetch(req("/tts"), env);
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Type")).toBe("application/json");
    expect((await res.json() as { error: string }).error).toMatch(/text/i);
    expect(callCount).toBe(0);
  });

  it("over-long text returns 400", async () => {
    const res = await worker.fetch(req(`/tts?text=${"a".repeat(201)}`), okEnv());
    expect(res.status).toBe(400);
  });

  it("unsupported lang returns 400", async () => {
    const res = await worker.fetch(req("/tts?text=Thursday&lang=fr"), okEnv());
    expect(res.status).toBe(400);
  });

  it("happy path returns audio/mpeg with the decoded bytes", async () => {
    const res = await worker.fetch(req("/tts?text=Thursday"), okEnv());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(new TextDecoder().decode(await res.arrayBuffer())).toBe("ID3-fake-mp3");
  });

  it("passes the validated text and lang to the model", async () => {
    let seenModel: unknown = null;
    let seenInput: unknown = null;
    const res = await worker.fetch(
      req("/tts?text=%20Thursday%20&lang=en"),
      envWith(async (model, input) => { seenModel = model; seenInput = input; return { audio: AUDIO }; }),
    );
    expect(res.status).toBe(200);
    expect(seenModel).toBe("@cf/myshell-ai/melotts");
    expect(seenInput).toMatchObject({ prompt: "Thursday", lang: "en" });
  });

  it("returns 502 when the model throws", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await worker.fetch(
      req("/tts?text=Thursday"),
      envWith(async () => { throw new Error("model down"); }),
    );
    expect(res.status).toBe(502);
    expect(res.headers.get("Content-Type")).toBe("application/json");
    const body = await res.json() as { error: string };
    expect(body).toEqual({ error: "TTS generation failed" });
    expect(body.error).not.toContain("model down");
    expect(errorSpy).toHaveBeenCalled();
  });

  it("handles a raw Uint8Array model result as audio/mpeg", async () => {
    const rawBytes = new Uint8Array([0x00, 0x7f, 0x80, 0xff]);
    const res = await worker.fetch(
      req("/tts?text=Thursday"),
      envWith(async () => rawBytes),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(Array.from(new Uint8Array(await res.arrayBuffer()))).toEqual([0x00, 0x7f, 0x80, 0xff]);
  });

  it("returns 502 when the model result has no audio", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await worker.fetch(
      req("/tts?text=Thursday"),
      envWith(async () => ({})),
    );
    expect(res.status).toBe(502);
    expect(errorSpy).toHaveBeenCalled();
  });
});

import { describe, it, expect } from "vitest";
import worker from "./index";

const AUDIO = btoa("ID3-fake-mp3");

function envWith(run: (model: string, input: unknown) => Promise<unknown>) {
  return { AI: { run } } as unknown as Parameters<typeof worker.fetch>[1];
}
const okEnv = () => envWith(async () => ({ audio: AUDIO }));
const req = (path: string, method = "GET") => new Request(`https://tts.test${path}`, { method });

describe("worker fetch", () => {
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
    const res = await worker.fetch(req("/tts"), okEnv());
    expect(res.status).toBe(400);
    expect((await res.json() as { error: string }).error).toMatch(/text/i);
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
    let seen: unknown = null;
    const res = await worker.fetch(
      req("/tts?text=%20Thursday%20&lang=en"),
      envWith(async (_model, input) => { seen = input; return { audio: AUDIO }; }),
    );
    expect(res.status).toBe(200);
    expect(seen).toMatchObject({ prompt: "Thursday", lang: "en" });
  });

  it("returns 502 when the model throws", async () => {
    const res = await worker.fetch(
      req("/tts?text=Thursday"),
      envWith(async () => { throw new Error("model down"); }),
    );
    expect(res.status).toBe(502);
  });

  it("returns 502 when the model result has no audio", async () => {
    const res = await worker.fetch(
      req("/tts?text=Thursday"),
      envWith(async () => ({})),
    );
    expect(res.status).toBe(502);
  });
});

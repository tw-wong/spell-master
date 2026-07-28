import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "./index";

const AUDIO_TEXT = "ID3-fake-mp3";
const AUDIO_B64 = btoa(AUDIO_TEXT);
const ENV = { GCP_TTS_KEY: "test-key" };

function makeCtx() {
  return { waitUntil: vi.fn(), passThroughOnException: vi.fn() } as unknown as ExecutionContext;
}
function stubCaches(match: unknown = undefined) {
  const put = vi.fn().mockResolvedValue(undefined);
  const matchFn = vi.fn().mockResolvedValue(match);
  vi.stubGlobal("caches", { default: { match: matchFn, put } });
  return { put, match: matchFn };
}
function stubFetchOk(audioB64 = AUDIO_B64) {
  const fetchFn = vi.fn().mockImplementation(
    async () =>
      new Response(JSON.stringify({ audioContent: audioB64 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchFn);
  return fetchFn;
}
const req = (path: string, method = "GET") => new Request(`https://tts.test${path}`, { method });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("worker fetch", () => {
  it("GET /health returns ok", async () => {
    stubCaches();
    const res = await worker.fetch(req("/health"), ENV, makeCtx());
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("ok");
  });

  it("non-GET returns 405", async () => {
    stubCaches();
    const res = await worker.fetch(req("/tts?text=hi", "POST"), ENV, makeCtx());
    expect(res.status).toBe(405);
  });

  it("unknown path returns 404", async () => {
    stubCaches();
    const res = await worker.fetch(req("/nope"), ENV, makeCtx());
    expect(res.status).toBe(404);
  });

  it("missing text returns 400", async () => {
    stubCaches();
    const res = await worker.fetch(req("/tts?lang=en"), ENV, makeCtx());
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/text/i);
  });

  it("over-long text returns 400", async () => {
    stubCaches();
    const res = await worker.fetch(req(`/tts?text=${"a".repeat(201)}`), ENV, makeCtx());
    expect(res.status).toBe(400);
  });

  it("unsupported lang returns 400", async () => {
    stubCaches();
    const res = await worker.fetch(req("/tts?text=hi&lang=jp"), ENV, makeCtx());
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/lang/i);
  });

  it("happy path returns audio/mpeg with decoded bytes, CORS and cache headers", async () => {
    stubCaches();
    stubFetchOk();
    const res = await worker.fetch(req("/tts?text=beautiful&lang=en"), ENV, makeCtx());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(new TextDecoder().decode(await res.arrayBuffer())).toBe(AUDIO_TEXT);
  });

  it("sends the API key and the correct en body to Google", async () => {
    stubCaches();
    const fetchFn = stubFetchOk();
    await worker.fetch(req("/tts?text=beautiful&lang=en"), ENV, makeCtx());
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(String(calledUrl)).toContain("key=test-key");
    expect(JSON.parse(init.body as string)).toMatchObject({
      input: { text: "beautiful" },
      voice: { languageCode: "en-US", name: "en-US-Neural2-C" },
      audioConfig: { audioEncoding: "MP3", speakingRate: 0.85 },
    });
  });

  it("routes zh and ms to the correct voices", async () => {
    stubCaches();
    const fetchFn = stubFetchOk();
    await worker.fetch(req("/tts?text=%E4%BD%A0%E5%A5%BD&lang=zh"), ENV, makeCtx());
    await worker.fetch(req("/tts?text=selamat&lang=ms"), ENV, makeCtx());
    const zhBody = JSON.parse((fetchFn.mock.calls[0][1] as RequestInit).body as string);
    const msBody = JSON.parse((fetchFn.mock.calls[1][1] as RequestInit).body as string);
    expect(zhBody.voice.name).toBe("cmn-CN-Wavenet-A");
    expect(msBody.voice.name).toBe("ms-MY-Wavenet-A");
  });

  it("returns 502 when Google responds not-ok, without leaking upstream detail", async () => {
    stubCaches();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("google secret detail", { status: 403 })));
    const res = await worker.fetch(req("/tts?text=hi&lang=en"), ENV, makeCtx());
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).not.toContain("secret");
    expect(errorSpy).toHaveBeenCalled();
  });

  it("returns 502 when the fetch throws (e.g. timeout)", async () => {
    stubCaches();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timed out")));
    const res = await worker.fetch(req("/tts?text=hi&lang=en"), ENV, makeCtx());
    expect(res.status).toBe(502);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("returns 502 when Google 200 has no audioContent", async () => {
    stubCaches();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 200, headers: { "Content-Type": "application/json" } }),
    ));
    const res = await worker.fetch(req("/tts?text=hi&lang=en"), ENV, makeCtx());
    expect(res.status).toBe(502);
    expect(errorSpy).toHaveBeenCalled();
  });

  it("returns a cache hit without calling Google", async () => {
    const cached = new Response("cached-bytes", { headers: { "Content-Type": "audio/mpeg" } });
    stubCaches(cached);
    const fetchFn = stubFetchOk();
    const res = await worker.fetch(req("/tts?text=beautiful&lang=en"), ENV, makeCtx());
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("cached-bytes");
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("stores a cache miss via ctx.waitUntil", async () => {
    const { put } = stubCaches();
    stubFetchOk();
    const ctx = makeCtx();
    await worker.fetch(req("/tts?text=beautiful&lang=en"), ENV, ctx);
    expect(ctx.waitUntil).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledTimes(1);
  });
});

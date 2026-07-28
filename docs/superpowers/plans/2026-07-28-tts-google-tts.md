# TTS Worker → Google Cloud TTS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-point the existing `workers/tts` Cloudflare Worker from Workers AI (`@cf/myshell-ai/melotts`) to Google Cloud Text-to-Speech, supporting English, Mandarin, and Malay, with edge caching, CORS, and real MP3 output.

**Architecture:** The Worker keeps its shape — pure helpers in `src/tts.ts`, the request handler in `src/index.ts`, vitest tests, all in the standalone `workers/tts` package. Instead of an `env.AI` binding it makes a plain HTTPS `fetch` to Google's REST API keyed by the `GCP_TTS_KEY` secret, checks `caches.default` first, and stores successful results at the edge.

**Tech Stack:** Cloudflare Workers, Google Cloud Text-to-Speech REST API, wrangler, TypeScript, vitest.

## Global Constraints

- **Do NOT restructure the repo.** Only `workers/tts/` changes, plus one line added to the repo-root `.gitignore` (to ignore `.dev.vars`). The Expo app is untouched and stays green.
- **Node:** prefix every shell command with `source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && `.
- **git identity** is already `tw-wong` — plain `git commit`, no `Co-Authored-By` trailer.
- **API contract (exact):** `GET /tts?text=<text>&lang=<en|zh|ms>` → `200 audio/mpeg` with `Cache-Control: public, max-age=31536000, immutable` and `Access-Control-Allow-Origin: *`; `GET /health` → `200` `ok` (`text/plain`); non-GET → `405`; other path → `404`; invalid input → `400`; Google failure/timeout → `502`. Error bodies are `{ "error": "<message>" }` as `application/json`.
- **Error strings (exact, matching the source snippet):** empty **or** over-length text → the single message `text is required, max 200 chars`; bad lang → `` `lang must be one of: ${Object.keys(VOICES).join(", ")}` `` (i.e. `lang must be one of: en, zh, ms`).
- **Voices (exact):** `en → {languageCode:"en-US", name:"en-US-Neural2-C"}`, `zh → {languageCode:"cmn-CN", name:"cmn-CN-Wavenet-A"}`, `ms → {languageCode:"ms-MY", name:"ms-MY-Wavenet-A"}`. `speakingRate: 0.85` on every request. `audioEncoding: "MP3"`.
- **Secret:** the key is read from `env.GCP_TTS_KEY` (a Wrangler secret in prod, `.dev.vars` in dev). `.dev.vars` must be gitignored; a committed `.dev.vars.example` documents it.
- **compatibility_date stays `2026-07-24`.**
- **Heavy step is the human's:** `wrangler dev`/`deploy` need the real key and hit Google — [HUMAN].

---

## Task 1: Pure helpers for Google TTS (`src/tts.ts`) — TDD

**Files:**
- Modify (rewrite): `workers/tts/src/tts.ts`
- Modify (rewrite): `workers/tts/src/tts.test.ts`

**Interfaces:**
- Produces: `MAX_TEXT_LENGTH = 200`; `SPEAKING_RATE = 0.85`; `VOICES` (the map above); `validateParams(text: string | null, lang: string | null): { ok: true; text: string; lang: string } | { ok: false; error: string }`; `buildSynthesisRequest(text: string, lang: string): object`; `decodeBase64Audio(b64: string): Uint8Array`. Task 2's handler imports `validateParams`, `buildSynthesisRequest`, `decodeBase64Audio`.
- **Leave `toAudioBytes` in `src/tts.ts` exactly as it is** — the current `src/index.ts` still imports it and must keep compiling. It (and the old handler that uses it) are replaced in Task 2. Do not delete it here.

- [ ] **Step 1: Rewrite the test** `workers/tts/src/tts.test.ts`

```ts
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
```

- [ ] **Step 2: Run the tts tests, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run src/tts.test.ts
```
Expected: FAIL — `VOICES`, `SPEAKING_RATE`, `buildSynthesisRequest` are not exported yet, and the error strings differ.

- [ ] **Step 3: Rewrite `workers/tts/src/tts.ts`**

Keep `toAudioBytes` at the bottom untouched (Task 2 removes it). Replace the rest:

```ts
export const MAX_TEXT_LENGTH = 200;
export const SPEAKING_RATE = 0.85;

export const VOICES: Record<string, { languageCode: string; name: string }> = {
  en: { languageCode: "en-US", name: "en-US-Neural2-C" },
  zh: { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-A" },
  ms: { languageCode: "ms-MY", name: "ms-MY-Wavenet-A" },
};

export type ValidatedParams =
  | { ok: true; text: string; lang: string }
  | { ok: false; error: string };

export function validateParams(text: string | null, lang: string | null): ValidatedParams {
  const cleanText = (text ?? "").trim();
  if (!cleanText || cleanText.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `text is required, max ${MAX_TEXT_LENGTH} chars` };
  }
  const cleanLang = (lang ?? "").trim() || "en";
  if (!(cleanLang in VOICES)) {
    return { ok: false, error: `lang must be one of: ${Object.keys(VOICES).join(", ")}` };
  }
  return { ok: true, text: cleanText, lang: cleanLang };
}

export function buildSynthesisRequest(text: string, lang: string) {
  return {
    input: { text },
    voice: VOICES[lang],
    audioConfig: { audioEncoding: "MP3", speakingRate: SPEAKING_RATE },
  };
}

export function decodeBase64Audio(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
```

**Do not remove `toAudioBytes`** — leave the existing function definition in place below these. (It becomes unreferenced only after Task 2 rewrites `index.ts`; removing it now would break `index.ts`'s import and the typecheck.)

- [ ] **Step 4: Run the tts tests, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run src/tts.test.ts
```
Expected: all `tts.test.ts` tests pass (12 assertions across the describes).

- [ ] **Step 5: Confirm the whole package still typechecks and the old handler suite still passes**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npm run typecheck && npx vitest run 2>&1 | tail -6
```
Expected: `typecheck` exits 0 (the untouched `index.ts` still imports `toAudioBytes`, which still exists); the full suite passes — the still-present old `index.test.ts` remains green because the new `validateParams` is behaviour-compatible for every input it uses (en valid, `fr`/`jp` invalid, missing/over-long text invalid, no-lang defaults to en).

- [ ] **Step 6: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add workers/tts/src/tts.ts workers/tts/src/tts.test.ts
git commit -m "feat: Google TTS pure helpers (VOICES, validateParams, buildSynthesisRequest)"
```

---

## Task 2: Google TTS handler (`src/index.ts`) + tests + wrangler.toml

**Files:**
- Modify (rewrite): `workers/tts/src/index.ts`
- Modify (rewrite): `workers/tts/src/index.test.ts`
- Modify: `workers/tts/src/tts.ts` (remove the now-dead `toAudioBytes`)
- Modify: `workers/tts/wrangler.toml` (remove the `[ai]` binding)

**Interfaces:**
- Consumes: `validateParams`, `buildSynthesisRequest`, `decodeBase64Audio` from `./tts` (Task 1).
- Produces: default-exported `{ fetch(request, env, ctx) }` with `Env { GCP_TTS_KEY: string }`.

- [ ] **Step 1: Rewrite the handler test** `workers/tts/src/index.test.ts`

```ts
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
  const fetchFn = vi.fn().mockResolvedValue(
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
```

- [ ] **Step 2: Run the handler tests, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run src/index.test.ts
```
Expected: FAIL — the old melotts handler has no caching/CORS, returns `audio/wav`, and reads `env.AI`.

- [ ] **Step 3: Rewrite `workers/tts/src/index.ts`**

```ts
import { validateParams, buildSynthesisRequest, decodeBase64Audio } from "./tts";

export interface Env {
  GCP_TTS_KEY: string;
}

const GOOGLE_TTS_URL = "https://texttospeech.googleapis.com/v1/text:synthesize";

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method !== "GET") return jsonError(405, "Method not allowed");

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("ok", { headers: { "Content-Type": "text/plain" } });
    }
    if (url.pathname !== "/tts") return jsonError(404, "Not found");

    const params = validateParams(url.searchParams.get("text"), url.searchParams.get("lang"));
    if (!params.ok) return jsonError(400, params.error);

    const cache = caches.default;
    const cacheKey = new Request(url.toString());
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    let gres: Response;
    try {
      gres = await fetch(`${GOOGLE_TTS_URL}?key=${env.GCP_TTS_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSynthesisRequest(params.text, params.lang)),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      console.error("Google TTS request failed", err);
      return jsonError(502, "TTS upstream error");
    }

    if (!gres.ok) {
      console.error("Google TTS error", gres.status, await gres.text());
      return jsonError(502, "TTS upstream error");
    }

    const { audioContent } = await gres.json<{ audioContent?: string }>();
    if (!audioContent) {
      console.error("Google TTS returned no audioContent");
      return jsonError(502, "TTS upstream error");
    }

    const response = new Response(decodeBase64Audio(audioContent), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });

    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  },
} satisfies ExportedHandler<Env>;
```

- [ ] **Step 4: Remove the now-dead `toAudioBytes` from `workers/tts/src/tts.ts`**

Delete the entire `export function toAudioBytes(...) { ... }` block (it is no longer imported by anything). Leave `validateParams`, `buildSynthesisRequest`, `decodeBase64Audio`, and the constants intact.

- [ ] **Step 5: Remove the `[ai]` binding from `workers/tts/wrangler.toml`**

The file must end up as exactly:
```toml
name = "spell-master-tts"
main = "src/index.ts"
compatibility_date = "2026-07-24"
```
(Delete the `[ai]` block and its `binding = "AI"` line. Do not add an `[vars]` or secret entry — the key is a Wrangler secret / `.dev.vars`.)

- [ ] **Step 6: Run the full Worker suite + typecheck, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run && npm run typecheck
```
Expected: all tests pass (tts.test.ts + the 14 index.test.ts cases); `typecheck` exits 0. There must be no reference to `toAudioBytes`, `env.AI`, or `audio/wav` left anywhere (`grep -rn "toAudioBytes\|env.AI\|audio/wav" src` returns nothing).

- [ ] **Step 7: Confirm the Expo app is unaffected**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: root tsc exits 0; root jest still 35/35 (the Worker is excluded from both).

- [ ] **Step 8: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add workers/tts/src/index.ts workers/tts/src/index.test.ts workers/tts/src/tts.ts workers/tts/wrangler.toml
git commit -m "feat: Google Cloud TTS handler with edge caching, CORS, 3 languages"
```

---

## Task 3: Secret scaffolding + README

**Files:**
- Create: `workers/tts/.dev.vars` (gitignored — created locally, not committed)
- Create: `workers/tts/.dev.vars.example` (committed)
- Modify: repo-root `.gitignore` (ignore `.dev.vars`)
- Modify (rewrite): `workers/tts/README.md`

- [ ] **Step 1: Ignore `.dev.vars` in the repo-root `.gitignore`**

Under the existing `# Cloudflare Worker` section (which already has `.wrangler/`), add:
```
.dev.vars
```
(Pattern with no slash matches `workers/tts/.dev.vars`; it does NOT match `.dev.vars.example`, so the example stays committable.)

- [ ] **Step 2: Create `workers/tts/.dev.vars.example`** (committed template)

```
GCP_TTS_KEY=AIzaSy...
```

- [ ] **Step 3: Create `workers/tts/.dev.vars`** (local secret file; gitignored)

```
GCP_TTS_KEY=AIzaSy...
```
The repo owner replaces the placeholder with a real key before running `wrangler dev`.

- [ ] **Step 4: Verify `.dev.vars` is ignored and `.dev.vars.example` is not**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git check-ignore workers/tts/.dev.vars && echo ".dev.vars IGNORED (good)"
git check-ignore workers/tts/.dev.vars.example || echo ".dev.vars.example NOT ignored (good)"
```
Expected: the first prints the path + `IGNORED (good)`; the second prints `NOT ignored (good)`.

- [ ] **Step 5: Rewrite `workers/tts/README.md`**

````markdown
# Spell Master — TTS Worker

A Cloudflare Worker that turns text into MP3 speech using **Google Cloud
Text-to-Speech**. Used by the Spell Master app to speak words and dictation
sentences in English, Mandarin Chinese, and Malay.

## API

| Route | Response |
| --- | --- |
| `GET /tts?text=<text>&lang=<en\|zh\|ms>` | `200` `audio/mpeg` — MP3 bytes (cached, CORS-open) |
| `GET /health` | `200` `ok` |

- `text` — required, trimmed, 1–200 characters.
- `lang` — optional, defaults to `en`. One of: `en`, `zh`, `ms`.

Errors return JSON `{ "error": "..." }`: `400` invalid input, `404` unknown path,
`405` non-GET, `502` upstream (Google) error.

Successful responses are cached at the edge (`Cache-Control: public, max-age=31536000, immutable`)
and sent with `Access-Control-Allow-Origin: *`.

## The API key

The Worker reads a Google Cloud API key from `GCP_TTS_KEY`.

- **Production:** set once as a Wrangler secret — `npx wrangler secret put GCP_TTS_KEY`.
- **Local:** put it in `workers/tts/.dev.vars` (gitignored). Copy the template:
  ```bash
  cp .dev.vars.example .dev.vars   # then edit in your real key
  ```

The key needs the **Cloud Text-to-Speech API** enabled, billing on, and **no
HTTP-referrer restriction** (referrer limits block server-side `?key=` calls).

## Local development

Google TTS is a plain HTTPS call, so `--remote` is **not** required:

```bash
npm install
npm run dev            # wrangler dev
```

```bash
# English
curl "http://localhost:8787/tts?text=beautiful&lang=en" --output en.mp3

# Chinese
curl --get "http://localhost:8787/tts" --data-urlencode "text=你好" --data-urlencode "lang=zh" --output zh.mp3

# Malay
curl --get "http://localhost:8787/tts" --data-urlencode "text=selamat pagi" --data-urlencode "lang=ms" --output ms.mp3

afplay en.mp3 && afplay zh.mp3 && afplay ms.mp3   # macOS

# Error cases
curl -i "http://localhost:8787/tts?lang=en"              # 400: missing text
curl -i "http://localhost:8787/tts?text=hello&lang=jp"   # 400: unsupported lang
```

## Deploy

```bash
npm run deploy         # wrangler deploy
```

## Tests

```bash
npm test               # vitest — helper + handler unit tests (fetch/caches faked, no key needed)
npm run typecheck
```

## Notes

- Returns real MP3 from Google (`audioEncoding: MP3`).
- `speakingRate` is `0.85` on every request — a touch slower, clearer for young spellers.
- Standalone package: its own `package.json`/`node_modules`, excluded from the Expo
  app's tsconfig and jest config.
````

- [ ] **Step 6: Commit** (note: `.dev.vars` is gitignored, so it will not be staged — that is intended)

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add .gitignore workers/tts/.dev.vars.example workers/tts/README.md
git status --porcelain workers/tts   # confirm .dev.vars is NOT listed
git commit -m "docs: TTS Worker README + .dev.vars scaffolding for Google TTS"
```

- [ ] **Step 7: [HUMAN] Verify all three languages against real Google TTS**

```bash
cd workers/tts
# put a real key in .dev.vars first
npm run dev
# in another terminal:
curl "http://localhost:8787/tts?text=beautiful&lang=en" --output en.mp3 && afplay en.mp3
curl --get "http://localhost:8787/tts" --data-urlencode "text=你好" --data-urlencode "lang=zh" --output zh.mp3 && afplay zh.mp3
curl --get "http://localhost:8787/tts" --data-urlencode "text=selamat pagi" --data-urlencode "lang=ms" --output ms.mp3 && afplay ms.mp3
curl -i "http://localhost:8787/tts?lang=en"              # expect 400
curl -i "http://localhost:8787/tts?text=hello&lang=jp"   # expect 400
```
Then deploy: `npm run deploy` (the `GCP_TTS_KEY` secret is already set in the account).

---

## Self-Review (completed by plan author)

**Spec coverage:** Engine swap to Google via `fetch` (§2) → Task 2. Voices + speakingRate 0.85 + MP3 (§2/§3) → Task 1 `buildSynthesisRequest` + tests. API contract incl. /health, 405, 404, 400, 502, cache + CORS headers (§4) → Task 2 handler + tests. Pure helpers incl. exact error strings and `toAudioBytes` removal (§5) → Task 1 (add) + Task 2 Step 4 (remove). `wrangler.toml` drops `[ai]` (§5) → Task 2 Step 5. `.dev.vars` gitignored + `.dev.vars.example` committed (§5) → Task 3. Testing by faking fetch/caches/ctx/env incl. cache hit/miss (§6) → Task 2 tests. Local run without `--remote` + deploy + curls (§7) → Task 3 README + Step 7. Key-restriction risk (§8) → README + Task 3 Step 7 [HUMAN]. ✓ No gaps.

**Placeholder scan:** No TBD/TODO. Every code step has complete file contents; every command states expected output. The two `AIzaSy...` values are the intentional secret placeholder. The only unexecuted step is the [HUMAN] verification, which carries full commands and expected results. ✓

**Type/name consistency:** `validateParams`, `buildSynthesisRequest`, `decodeBase64Audio`, `VOICES`, `MAX_TEXT_LENGTH`, `SPEAKING_RATE` are defined in Task 1 and imported/asserted with identical names and shapes in Task 2's handler and both test files. `Env { GCP_TTS_KEY: string }` and the `fetch(request, env, ctx)` signature match between the handler and every `worker.fetch(req, ENV, ctx)` test call. The voice strings, the two error messages, the cache/CORS header values, and `speakingRate: 0.85` are byte-identical across the Global Constraints, Task 1, Task 2, and the README. The sequencing (keep `toAudioBytes` in Task 1, remove in Task 2) keeps `npm run typecheck` green at both task boundaries. ✓

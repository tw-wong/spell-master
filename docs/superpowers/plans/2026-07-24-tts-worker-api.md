# TTS Worker API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone Cloudflare Worker at `workers/tts/` that turns text into MP3 audio via Workers AI's managed MeloTTS model, exposed as `GET /tts?text=…&lang=en`.

**Architecture:** A self-contained Worker package (its own `package.json`/`tsconfig`/`node_modules`) added at the repo root next to `src/`. Pure helpers (validation + base64 decode) are unit-tested with vitest; the `fetch` handler is tested by calling it directly with a fake `AI` binding. The Expo app is untouched apart from excluding `workers/` from the root tsconfig and jest.

**Tech Stack:** Cloudflare Workers, Workers AI (`@cf/myshell-ai/melotts`), wrangler, TypeScript, vitest.

## Global Constraints

- **Do NOT restructure the repo.** The Expo app stays at the root. Only `workers/` is added, plus two small isolation edits (root `tsconfig.json`, root `package.json` jest config).
- **Node:** prefix commands with `source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && ` (the repo standard).
- **Git identity** is `tw-wong` in repo config — plain `git commit`. Branch `feature/tts-worker`.
- API contract: `GET /tts?text=<text>&lang=<lang>` → `200 audio/mpeg`; `GET /health` → `200 ok`; other paths `404`; non-GET `405`; invalid input `400`; model failure `502`. Error bodies are `{ "error": "<message>" }` as `application/json`.
- Limits: `text` required, trimmed, **1–200 chars**; `lang` defaults to `"en"`, allow-list `["en"]`.
- **No caching, no auth** in v1.
- **Workers AI does not run in local-only dev** — use `wrangler dev --remote`.
- Deployment is **manual `wrangler deploy`**, documented in `workers/tts/README.md`. No CI.
- Steps marked **[HUMAN]** require the user's Cloudflare account and cannot be done by an agent.

---

## Task 1: Scaffold the Worker package, isolate it from the app, and verify the voice

**Files:**
- Create: `workers/tts/package.json`, `workers/tts/tsconfig.json`, `workers/tts/wrangler.toml`, `workers/tts/src/index.ts`
- Modify: `tsconfig.json` (root), `package.json` (root, jest config), `.gitignore` (root)

**Interfaces:**
- Produces: the `workers/tts` package with an `Env { AI: Ai }` binding and a minimal `fetch` handler that calls `@cf/myshell-ai/melotts` and returns `audio/mpeg`. Later tasks replace `src/index.ts` with the full handler.

- [ ] **Step 1: Create `workers/tts/package.json`**

```json
{
  "name": "spell-master-tts",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wrangler dev --remote",
    "deploy": "wrangler deploy",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  }
}
```

- [ ] **Step 2: Install the Worker's dev dependencies (inside `workers/tts`)**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts
npm install -D wrangler @cloudflare/workers-types typescript vitest
```
Expected: installs without error and populates `workers/tts/node_modules` + `devDependencies`.

- [ ] **Step 3: Create `workers/tts/tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "Bundler",
    "lib": ["ES2022"],
    "types": ["@cloudflare/workers-types"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": false
  },
  "include": ["src/**/*.ts"]
}
```

- [ ] **Step 4: Create `workers/tts/wrangler.toml`**

```toml
name = "spell-master-tts"
main = "src/index.ts"
compatibility_date = "2026-07-24"

[ai]
binding = "AI"
```

- [ ] **Step 5: Create a minimal `workers/tts/src/index.ts` for the spike**

```ts
export interface Env {
  AI: Ai;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const text = url.searchParams.get("text") ?? "On Thursday, I go swimming.";
    const result = (await env.AI.run("@cf/myshell-ai/melotts", {
      prompt: text,
      lang: "en",
    })) as { audio: string };
    const bytes = Uint8Array.from(atob(result.audio), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { "Content-Type": "audio/mpeg" } });
  },
};
```

- [ ] **Step 6: Exclude `workers/` from the ROOT tsconfig**

In the repo-root `tsconfig.json`, add a top-level `"exclude"` key alongside `"include"`:
```json
  "exclude": ["workers", "node_modules"]
```
(Leave `extends`, `compilerOptions` and `include` exactly as they are.)

- [ ] **Step 7: Exclude `workers/` from the ROOT jest config**

In the repo-root `package.json`, inside the existing `"jest"` object, add:
```json
    "testPathIgnorePatterns": ["/node_modules/", "/workers/"],
```
(Keep `preset`, `testMatch` and `transformIgnorePatterns` as they are.)

- [ ] **Step 8: Ignore wrangler build output**

Append to the repo-root `.gitignore`:
```
# Cloudflare Worker
.wrangler/
```
(`node_modules/` is already ignored and matches `workers/tts/node_modules`.)

- [ ] **Step 9: Verify the Worker typechecks and the app is unaffected**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npm run typecheck
cd /Users/tengwai.wong/Repo/repo_tw/spell-master && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: Worker typecheck exits 0; root tsc exits 0; root jest still 35/35 passing (the Worker is ignored).

- [ ] **Step 10: Commit the scaffold**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add workers/tts/package.json workers/tts/package-lock.json workers/tts/tsconfig.json workers/tts/wrangler.toml workers/tts/src/index.ts tsconfig.json package.json .gitignore
git commit -m "feat: scaffold Cloudflare TTS Worker + isolate it from the Expo app"
```

- [ ] **Step 11: [HUMAN] Authenticate wrangler (one-time)**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts
npx wrangler login
```
Requires a Cloudflare account with Workers AI enabled.

- [ ] **Step 12: [HUMAN] SPIKE — generate a sample and listen to the voice**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts
npm run dev            # wrangler dev --remote  (AI bindings need --remote)
# in another terminal:
curl "http://localhost:8787/?text=On%20Thursday,%20I%20go%20swimming." --output sample.mp3
open sample.mp3
```
Expected: a playable MP3 of the sentence.

**STOP and decide before continuing:** listen to `sample.mp3`.
- Voice acceptable → continue to Task 2 unchanged.
- Accent wrong / unusable → the model is the only thing that changes. Swap the call in
  `src/index.ts` (and later in Task 3) to `@cf/openai/tts`, whose input is
  `{ prompt: text, voice: "<voice>" }`, re-run this spike, and note the chosen model +
  params so Task 3 uses them. The API contract in this plan does not change.

---

## Task 2: Pure helpers — validation + base64 decode (TDD)

**Files:**
- Create: `workers/tts/src/tts.ts`
- Test: `workers/tts/src/tts.test.ts`

**Interfaces:**
- Produces: `MAX_TEXT_LENGTH = 200`; `ALLOWED_LANGS = ["en"]`; `validateParams(text: string | null, lang: string | null): { ok: true; text: string; lang: string } | { ok: false; error: string }`; `decodeBase64Audio(b64: string): Uint8Array`. Task 3 imports both functions.

- [ ] **Step 1: Write the failing test** `workers/tts/src/tts.test.ts`

```ts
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
```

- [ ] **Step 2: Run it, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run src/tts.test.ts
```
Expected: FAIL — cannot resolve `./tts`.

- [ ] **Step 3: Implement `workers/tts/src/tts.ts`**

```ts
export const MAX_TEXT_LENGTH = 200;
export const ALLOWED_LANGS: readonly string[] = ["en"];

export type ValidatedParams =
  | { ok: true; text: string; lang: string }
  | { ok: false; error: string };

export function validateParams(text: string | null, lang: string | null): ValidatedParams {
  const cleanText = (text ?? "").trim();
  if (!cleanText) return { ok: false, error: "Missing required parameter: text" };
  if (cleanText.length > MAX_TEXT_LENGTH) {
    return { ok: false, error: `text must be ${MAX_TEXT_LENGTH} characters or fewer` };
  }
  const cleanLang = (lang ?? "").trim() || "en";
  if (!ALLOWED_LANGS.includes(cleanLang)) {
    return { ok: false, error: `Unsupported lang: ${cleanLang}` };
  }
  return { ok: true, text: cleanText, lang: cleanLang };
}

export function decodeBase64Audio(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
```

- [ ] **Step 4: Run it, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run src/tts.test.ts
```
Expected: 8 tests passing.

- [ ] **Step 5: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add workers/tts/src/tts.ts workers/tts/src/tts.test.ts
git commit -m "feat: TTS param validation + base64 audio decode helpers"
```

---

## Task 3: Full Worker handler (routing, validation, errors) + handler tests

**Files:**
- Modify (replace): `workers/tts/src/index.ts`
- Test: `workers/tts/src/index.test.ts`

**Interfaces:**
- Consumes: `validateParams`, `decodeBase64Audio` from `./tts` (Task 2).
- Produces: default-exported `{ fetch(request: Request, env: Env): Promise<Response> }` with `Env { AI: Ai }`.

> If the Task 1 spike selected a different model, use that model id and its input params in Step 3 instead of `@cf/myshell-ai/melotts` / `{ prompt, lang }`.

- [ ] **Step 1: Write the failing handler test** `workers/tts/src/index.test.ts`

```ts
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
```

- [ ] **Step 2: Run it, expect FAIL**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npx vitest run src/index.test.ts
```
Expected: FAIL (the minimal spike handler has no routing — `/health` does not return `ok`).

- [ ] **Step 3: Replace `workers/tts/src/index.ts` with the full handler**

```ts
import { validateParams, decodeBase64Audio } from "./tts";

export interface Env {
  AI: Ai;
}

const MODEL = "@cf/myshell-ai/melotts";

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "GET") return jsonError(405, "Method not allowed");

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("ok", { headers: { "Content-Type": "text/plain" } });
    }
    if (url.pathname !== "/tts") return jsonError(404, "Not found");

    const params = validateParams(url.searchParams.get("text"), url.searchParams.get("lang"));
    if (!params.ok) return jsonError(400, params.error);

    try {
      const result = (await env.AI.run(MODEL, {
        prompt: params.text,
        lang: params.lang,
      })) as { audio?: string };

      if (!result || typeof result.audio !== "string") {
        return jsonError(502, "TTS generation failed");
      }

      return new Response(decodeBase64Audio(result.audio), {
        headers: { "Content-Type": "audio/mpeg" },
      });
    } catch {
      return jsonError(502, "TTS generation failed");
    }
  },
};
```

- [ ] **Step 4: Run the full Worker test suite, expect PASS**

```bash
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts && npm test && npm run typecheck
```
Expected: 18 tests passing (8 helper + 10 handler); typecheck exits 0.

- [ ] **Step 5: Confirm the app is still unaffected**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
source ~/.nvm/nvm.sh && nvm use 20.19.6 >/dev/null && npx tsc --noEmit && npx jest 2>&1 | tail -4
```
Expected: tsc exits 0; jest 35/35.

- [ ] **Step 6: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add workers/tts/src/index.ts workers/tts/src/index.test.ts
git commit -m "feat: TTS Worker handler with routing, validation and error handling"
```

---

## Task 4: README with dev + deploy steps, and live verification

**Files:**
- Create: `workers/tts/README.md`

- [ ] **Step 1: Create `workers/tts/README.md`**

````markdown
# Spell Master — TTS Worker

A Cloudflare Worker that turns text into MP3 speech using Workers AI
(`@cf/myshell-ai/melotts`). Used by the Spell Master app to speak words and
dictation sentences.

## API

| Route | Response |
| --- | --- |
| `GET /tts?text=<text>&lang=en` | `200` `audio/mpeg` — MP3 bytes |
| `GET /health` | `200` `ok` |

- `text` — required, trimmed, 1–200 characters.
- `lang` — optional, defaults to `en`. Allowed: `en`.

Errors return JSON `{ "error": "..." }`: `400` invalid input, `404` unknown path,
`405` non-GET, `502` speech generation failed.

No authentication and no caching in v1.

## Setup

```bash
cd workers/tts
npm install
npx wrangler login      # one-time; needs a Cloudflare account with Workers AI
```

## Local development

Workers AI bindings run on Cloudflare, **not** locally — you must use `--remote`:

```bash
npm run dev             # wrangler dev --remote
curl "http://localhost:8787/tts?text=Thursday&lang=en" --output sample.mp3
open sample.mp3
```

## Deploy

```bash
npm run deploy          # wrangler deploy
```

Then verify the deployed Worker (replace `<worker-url>` with the URL wrangler prints):

```bash
curl "<worker-url>/health"
curl "<worker-url>/tts?text=Thursday&lang=en" --output test.mp3
open test.mp3
```

## Tests

```bash
npm test                # vitest — helper + handler unit tests (no Cloudflare account needed)
npm run typecheck
```

## Notes

- Changing the voice/model means changing `MODEL` and its input params in
  `src/index.ts`; the HTTP contract is unaffected.
- This Worker is a standalone package: it has its own `package.json` and
  `node_modules`, and is excluded from the Expo app's tsconfig and jest config.
````

- [ ] **Step 2: Commit the README**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add workers/tts/README.md
git commit -m "docs: TTS Worker README with dev and deploy steps"
```

- [ ] **Step 3: [HUMAN] Deploy and verify live**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/workers/tts
npm run deploy
```
Then, using the URL wrangler prints:
```bash
curl "<worker-url>/health"                                          # expect: ok
curl "<worker-url>/tts?text=Thursday&lang=en" --output test.mp3     # expect: playable MP3
curl -i "<worker-url>/tts"                                          # expect: 400 + {"error":"Missing required parameter: text"}
curl -i "<worker-url>/nope"                                         # expect: 404
```
Record the deployed URL — the later mobile-integration task will need it.

---

## Self-Review (completed by plan author)

**Spec coverage:** Layout `workers/tts/*` (§3) → Task 1. API contract incl. `/health`, 404/405/400/502 and JSON error shape (§4) → Task 3. Implementation outline — `validateParams`, `decodeBase64Audio`, `env.AI.run(melotts, {prompt, lang})`, base64→`audio/mpeg`, defensive missing-audio check (§5) → Tasks 2, 3. Isolation from the Expo app — root tsconfig `exclude` + jest `testPathIgnorePatterns` (§6) → Task 1 Steps 6–7. Testing — helper TDD + handler tests with a fake AI binding, vitest (§7) → Tasks 2, 3. Deployment documented in README, manual `wrangler deploy`, `--remote` note (§8) → Task 4. Prereqs/risks — wrangler login, `--remote`, accent spike with `@cf/openai/tts` fallback (§9) → Task 1 Steps 11–12 (and the note on Task 3). Out of scope (§10) → nothing in the plan adds caching, auth, mobile changes or a restructure. ✓ No gaps.

**Placeholder scan:** No TBD/TODO. Every code step contains complete file contents; every command states its expected output. The two conditional branches (spike model swap; `<worker-url>` substitution) give explicit instructions and concrete alternatives rather than deferring work. ✓

**Type consistency:** `Env { AI: Ai }` identical in Tasks 1 and 3. `validateParams`/`decodeBase64Audio`/`MAX_TEXT_LENGTH` defined in Task 2 are imported with the same names and signatures in Task 3 and asserted with the same shapes (`{ ok, text, lang }` / `{ ok, error }`) in both test files. The model id `@cf/myshell-ai/melotts` and its `{ prompt, lang }` input match Task 1's spike, Task 3's handler and the README. Route/status expectations are identical across the spec, Task 3 tests and the README table. ✓

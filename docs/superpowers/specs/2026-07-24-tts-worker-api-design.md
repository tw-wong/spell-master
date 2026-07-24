# TTS API on Cloudflare Workers AI — Design

**Date:** 2026-07-24
**Owner:** TW
**Branch:** `feature/tts-worker`

---

## 1. Goal

Replace the app's device-native speech with an **AI text-to-speech API** the app can
call. This spec covers **the API only** — a standalone Cloudflare Worker in this repo
that turns text into MP3 audio using Cloudflare Workers AI's managed MeloTTS model
(`@cf/myshell-ai/melotts`). Mobile integration is explicitly deferred.

## 2. Decisions (agreed)

| Decision | Choice |
|---|---|
| Repo layout | **No restructure.** Add `workers/` at the repo root, next to `src/`. The Expo app stays where it is. |
| Request shape | **`GET /tts?text=…&lang=en`** returning `audio/mpeg` (a directly playable, URL-addressable endpoint) |
| Caching | **None in v1** — call the model on every request |
| Protection | **Open**, with input limits only (max text length + `lang` allow-list). No auth. |
| Deployment | **Manual `wrangler deploy`**, with the steps documented in the Worker's README. No CI in this task. |
| Max text length | **200 characters** |

## 3. Layout

```
spell-master/
  src/ app.json data/ …           ← Expo app (UNCHANGED)
  workers/
    tts/
      src/index.ts                ← Worker entry: routing + AI call
      src/tts.ts                  ← pure helpers (validation, base64 → bytes)
      src/tts.test.ts             ← unit tests
      wrangler.toml
      package.json                ← wrangler + vitest (isolated from the app)
      tsconfig.json               ← @cloudflare/workers-types
      README.md                   ← dev + deploy steps
```

The Worker is a **standalone package** with its own `package.json`/`tsconfig.json` and
its own `node_modules`; it is not added to the Expo app's dependencies and the repo
does not become a workspace monorepo.

## 4. API contract

| Route | Response |
|---|---|
| `GET /tts?text=<text>&lang=<lang>` | `200` `audio/mpeg` — MP3 bytes |
| `GET /health` | `200` `text/plain` — `ok` |
| any other path | `404` JSON |
| non-GET method | `405` JSON |

- `text` **required**, trimmed, 1–200 chars → else `400`.
- `lang` optional, defaults to `"en"`; must be in the allow-list `["en"]` → else `400`.
- Model/runtime failure → `502` JSON (details logged, not leaked to the client).
- Error body shape: `{ "error": "<message>" }` with `Content-Type: application/json`.

## 5. Implementation outline

`src/tts.ts` (pure, unit-tested):
- `MAX_TEXT_LENGTH = 200`, `ALLOWED_LANGS = ["en"]`.
- `validateParams(text: string | null, lang: string | null): { ok: true; text: string; lang: string } | { ok: false; error: string }`
  — trims, enforces required/length/allow-list, applies the `"en"` default.
- `decodeBase64Audio(b64: string): Uint8Array` — `Uint8Array.from(atob(b64), c => c.charCodeAt(0))`.

`src/index.ts`:
- `export interface Env { AI: Ai }`.
- `fetch(request, env)`: method check → route (`/health`, `/tts`, else 404) → `validateParams`
  → `await env.AI.run("@cf/myshell-ai/melotts", { prompt: text, lang })` → decode
  `result.audio` (base64) → `new Response(bytes, { headers: { "Content-Type": "audio/mpeg" } })`.
- Defensive: if the model result has no `audio` string, return `502`.
- The whole AI call is wrapped in `try/catch` → `502`.

`wrangler.toml`:
```toml
name = "spell-master-tts"
main = "src/index.ts"
compatibility_date = "2026-07-24"

[ai]
binding = "AI"
```

## 6. Isolation from the Expo app (required)

The repo root's `tsconfig.json` includes `**/*.ts` and jest's `testMatch` is
`**/*.test.ts` — without changes, both would pull in the Worker and fail (Workers
globals vs React-Native types). Therefore:

- Root `tsconfig.json`: add `"exclude": ["workers", "node_modules"]`.
- Root `package.json` jest config: add `"testPathIgnorePatterns": ["/node_modules/", "/workers/"]`.

These are the **only** changes outside `workers/`.

## 7. Testing

- **Unit (TDD)** `workers/tts/src/tts.test.ts` for the pure helpers: missing text, blank/whitespace
  text, text at 200 and 201 chars, default lang, disallowed lang, and base64 → bytes round-trip.
- **Handler tests** in the same file: call the exported `fetch` directly with a **fake `AI`
  binding** (`{ AI: { run: async () => ({ audio: <base64> }) } }`) and assert:
  `/health` → 200; unknown path → 404; `POST` → 405; missing text → 400; over-long text → 400;
  bad lang → 400; happy path → 200 + `audio/mpeg` + expected bytes; AI throwing → 502.
- Runner: **vitest**, run from `workers/tts` (`npm test`). No workerd required.
  (`@cloudflare/vitest-pool-workers` is a possible later upgrade for real-binding tests.)

## 8. Deployment (manual) — documented in `workers/tts/README.md`

The README must contain, verbatim, the steps to:
1. `cd workers/tts && npm install`
2. `npx wrangler login` (one-time, requires a Cloudflare account with Workers AI)
3. Local run against the real model: `npx wrangler dev --remote`
   — **`--remote` is required**: Workers AI bindings execute on Cloudflare and do not
   run in purely local dev.
4. Deploy: `npx wrangler deploy`
5. Verify: `curl "<worker-url>/health"` and
   `curl "<worker-url>/tts?text=Thursday&lang=en" --output test.mp3`

## 9. Prerequisites & risks

1. **Cloudflare account + `wrangler login` are the user's to do** — the API cannot be
   deployed or model-tested without them.
2. **Workers AI needs `--remote` in dev** (see §8).
3. **Accent risk (verify first):** the app currently speaks **en-GB**. MeloTTS's English
   accent options may not include British. **Task 1 of the plan is a spike**: generate a
   sample, listen, and confirm the voice is acceptable *before* building the rest. If it
   isn't, fall back to `@cf/openai/tts` (which takes a `voice` parameter) or accept en-US.
   Only the model id and its input params change — the API contract is unaffected.

## 10. Out of scope

- Caching (edge/R2), authentication, rate limiting.
- Mobile app integration (replacing `expo-speech`) — a later task.
- Moving the Expo app into `app/`, `packages/shared/`, workspaces.
- CI/CD for the Worker (GitHub Actions / Workers Builds).

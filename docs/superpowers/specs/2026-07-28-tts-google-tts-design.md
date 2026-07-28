# TTS Worker → Google Cloud TTS — Design

**Date:** 2026-07-28
**Owner:** TW
**Branch:** `feature/tts-google-tts`

---

## 1. Goal

Re-point the existing `workers/tts` Cloudflare Worker from Cloudflare Workers AI
(`@cf/myshell-ai/melotts`) to **Google Cloud Text-to-Speech**. Google speaks all
three target languages well (English, Mandarin Chinese, Malay) and returns real MP3,
removing the reasons the Worker previously needed WAV handling and a separate
self-hosted Chinese service.

This spec covers **the Worker only**. Mobile app integration remains deferred.

## 2. Decisions (agreed)

| Decision | Choice |
|---|---|
| Engine | **Google Cloud TTS** REST API, keyed by the `GCP_TTS_KEY` secret. (The stray "MeloTTS-Chinese" note in the request was a leftover; confirmed Google for all three languages.) |
| Languages | **en, zh, ms** — a voice map, each with a `languageCode` + `name`. |
| Endpoints | Keep **`GET /health`** and the **405 method guard** from the current Worker (not in the raw snippet). |
| Speed | **`speakingRate: 0.85` globally**, on every request. |
| Caching | **Edge cache** (`caches.default`) keyed by the request URL; only successful `/tts` responses cached. |
| CORS | `Access-Control-Allow-Origin: *` on success (per the snippet). |
| Output | `audio/mpeg` — **real MP3** from Google (`audioEncoding: MP3`). |
| Secret (dev) | `workers/tts/.dev.vars` holds `GCP_TTS_KEY` locally; **gitignored**. A committed `.dev.vars.example` documents it. |

## 3. Voices

```
en → { languageCode: "en-US",  name: "en-US-Neural2-C" }
zh → { languageCode: "cmn-CN", name: "cmn-CN-Wavenet-A" }
ms → { languageCode: "ms-MY",  name: "ms-MY-Wavenet-A" }
```

## 4. API contract

| Route | Response |
|---|---|
| `GET /tts?text=<text>&lang=<en\|zh\|ms>` | `200` `audio/mpeg` — MP3 bytes; `Cache-Control: public, max-age=31536000, immutable`; `Access-Control-Allow-Origin: *` |
| `GET /health` | `200` `text/plain` — `ok` |
| non-GET method | `405` JSON |
| any other path | `404` JSON |
| missing / empty / >200-char `text` | `400` JSON |
| `lang` not in `{en, zh, ms}` | `400` JSON |
| Google upstream failure / timeout | `502` JSON (status + body logged server-side, never leaked) |

- `text` **required**, trimmed, 1–200 chars.
- `lang` optional, defaults to `"en"`; must be a key of the voice map.
- Error body: `{ "error": "<message>" }`, `Content-Type: application/json`.

## 5. Implementation outline

### `src/tts.ts` (pure, unit-tested)
- `MAX_TEXT_LENGTH = 200`.
- `VOICES: Record<string, { languageCode: string; name: string }>` — the map in §3.
- `SPEAKING_RATE = 0.85`.
- `validateParams(text, lang): { ok: true; text: string; lang: string } | { ok: false; error: string }`
  — trims, applies the `"en"` default, checks `lang in VOICES`. Error strings match the
  snippet **exactly**, including its single combined text message:
  - empty **or** over-length `text` → the one message `text is required, max 200 chars`
    (the snippet's `!text || text.length > MAX` is a single check; do not split it into
    two distinct messages).
  - `lang` not in the map → `lang must be one of: en, zh, ms`
    (built as `` `lang must be one of: ${Object.keys(VOICES).join(", ")}` ``).
- `buildSynthesisRequest(text, lang): object` — returns the Google request body
  `{ input: { text }, voice: VOICES[lang], audioConfig: { audioEncoding: "MP3", speakingRate: SPEAKING_RATE } }`.
- `decodeBase64Audio(b64): Uint8Array` — `Uint8Array.from(atob(b64), c => c.charCodeAt(0))` (reused).
- **Removed:** `toAudioBytes` — Google always returns base64 in `audioContent`, so the
  WAV/raw-bytes normalizer is dead.

### `src/index.ts`
- `export interface Env { GCP_TTS_KEY: string }` (drops `AI`).
- `fetch(request, env, ctx)`:
  1. Method guard → `405`.
  2. Route: `/health` → `ok`; `/tts` → continue; else `404`.
  3. `validateParams` → `400` on failure.
  4. **Cache check:** `caches.default.match(new Request(url))` → hit returns the cached
     response (no Google call).
  5. **Miss → Google:** `POST https://texttospeech.googleapis.com/v1/text:synthesize?key=${env.GCP_TTS_KEY}`
     with `buildSynthesisRequest(text, lang)` as the body and `AbortSignal.timeout(10_000)`.
  6. `!res.ok` → log status + body, return `502`.
  7. Decode `audioContent` (base64) → bytes → `Response` with `audio/mpeg`,
     the 1-year immutable `Cache-Control`, and the CORS header.
  8. `ctx.waitUntil(cache.put(cacheKey, response.clone()))` — store without blocking.
- Same `jsonError(status, message)` helper as today for the JSON error paths.

### `wrangler.toml`
- Remove the `[ai] binding = "AI"` block. Keep `name`, `main`, `compatibility_date`.
- The secret is not declared here — it is a Wrangler secret (prod) / `.dev.vars` (dev).

### `.dev.vars` (gitignored) and `.dev.vars.example` (committed)
```
GCP_TTS_KEY=AIzaSy...
```
`.dev.vars` is added to the Worker's ignore rules so a real key is never committed.

## 6. Testing

Vitest, run from `workers/tts`. The handler now depends on three Workers globals and a
secret, all faked:
- `globalThis.fetch` stubbed to return a fake Google `Response` (`{ audioContent: <base64> }`).
- `globalThis.caches` stubbed to `{ default: { match, put } }`.
- `ctx` faked as `{ waitUntil: (p) => {} }`; `env` as `{ GCP_TTS_KEY: "test-key" }`.

**Pure helpers:** `validateParams` (required, >200, default lang en, unsupported lang,
each of en/zh/ms accepted); `buildSynthesisRequest` (correct voice per language,
`speakingRate: 0.85`, the input text); `decodeBase64Audio` (round-trip incl. high bytes).

**Handler:** `/health` → 200 `ok`; non-GET → 405; unknown path → 404; missing text → 400;
over-long text → 400; bad lang → 400; happy path (en) → 200 `audio/mpeg` + decoded bytes
+ CORS + `Cache-Control` headers, and the Google call carried the key and the right body;
zh and ms → the correct voice reached Google; Google `!ok` → 502 (and the client body does
not leak upstream detail); **cache hit** → cached response returned and `fetch` NOT called;
**cache miss** → `cache.put` invoked via `ctx.waitUntil`.

## 7. Local run & deploy (README)

- **Local:** create `workers/tts/.dev.vars` with a real `GCP_TTS_KEY`, then
  `npm run dev` (`wrangler dev` — Google TTS is a plain HTTPS call, so `--remote` is
  **no longer required**; local dev works). Verify with the en/zh/ms curls and the two
  error-case curls.
- **Deploy:** the secret is already set (`wrangler secret put GCP_TTS_KEY`); `npm run deploy`.

## 8. Prerequisites & risks

1. **The API key must be usable server-side:** Text-to-Speech API enabled, billing on,
   and **no HTTP-referrer restriction** (referrer limits block `?key=` calls from a
   Worker). The user verifies with `wrangler dev` + curls — this is the one thing tests
   cannot check (they fake `fetch`).
2. **Cost:** Neural2/Wavenet voices bill per character; the edge cache (1-year immutable)
   makes repeat requests free after the first.
3. **`compatibility_date` stays `2026-07-24`** — `caches.default`, `AbortSignal.timeout`,
   and `atob` are all available under it.

## 9. Out of scope

- Mobile app integration (replacing `expo-speech`, or pointing it at this Worker).
- GCP billing/quota management and key rotation.
- Adding Chinese/Malay word content to the app itself.
- Per-language `speakingRate` tuning beyond the global 0.85.

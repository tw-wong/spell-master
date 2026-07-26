# Spell Master — TTS Worker

A Cloudflare Worker that turns text into MP3 speech using Workers AI
(`@cf/myshell-ai/melotts`). Used by the Spell Master app to speak words and
dictation sentences.

## API

| Route | Response |
| --- | --- |
| `GET /tts?text=<text>&lang=en` | `200` `audio/wav` — WAV bytes |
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
curl "http://localhost:8787/tts?text=Thursday&lang=en" --output sample.wav
open sample.wav
```

## Deploy

```bash
npm run deploy          # wrangler deploy
```

Then verify the deployed Worker (replace `<worker-url>` with the URL wrangler prints):

```bash
curl "<worker-url>/health"
curl "<worker-url>/tts?text=Thursday&lang=en" --output test.wav
open test.wav
```

## Tests

```bash
npm test                # vitest — helper + handler unit tests (no Cloudflare account needed)
npm run typecheck
```

## Notes

- The endpoint returns `audio/wav` (16-bit PCM WAV), because that is what
  `melotts` produces — not MP3. The mobile client must play it as WAV.
- Changing the voice/model means changing `MODEL` and its input params in
  `src/index.ts`; the HTTP contract is unaffected.
- This Worker is a standalone package: it has its own `package.json` and
  `node_modules`, and is excluded from the Expo app's tsconfig and jest config.

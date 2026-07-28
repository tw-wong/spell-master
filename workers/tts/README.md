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

All commands below run from the `workers/tts` directory:

```bash
cd workers/tts
```

- **Production:** set once as a Wrangler secret (run `npx wrangler login` first if you
  haven't) — `npx wrangler secret put GCP_TTS_KEY`.
- **Local:** put it in `.dev.vars` (gitignored). Copy the template:
  ```bash
  cp .dev.vars.example .dev.vars   # then edit in your real key
  ```

The key needs the **Cloud Text-to-Speech API** enabled, billing on, and **no
HTTP-referrer restriction** (referrer limits block server-side `?key=` calls).

## Local development

Google TTS is a plain HTTPS call, so `--remote` is **not** required:

```bash
cd workers/tts        # if not already there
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

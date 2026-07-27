---
title: Spell Master TTS ZH
sdk: docker
app_port: 7860
---

# Spell Master — Chinese TTS Service (tts-zh)

Chinese TTS backend for Spell Master (MeloTTS-Chinese). A FastAPI service that turns
Chinese text into WAV audio, packaged as a Docker Hugging Face Space. It exists
because Cloudflare's hosted `melotts` cannot actually speak Chinese.

## API

| Route | Response |
| --- | --- |
| `GET /tts?text=<text>` | `200` `audio/wav` — WAV bytes |
| `GET /health` | `200` `{"status":"ok","model_loaded":<bool>}` |

- `text` — required, trimmed, 1–200 characters.
- Invalid text → `400` `{"detail":"..."}`.
- No `lang` parameter — the language is always Chinese.

## Run locally (Docker)

Docker is the supported path: it matches the Space exactly and avoids installing
MeloTTS + unidic natively (heavy and fragile on macOS).

```bash
cd services/tts-zh
docker build -t tts-zh .          # first build is slow: compiles deps + bakes in the ZH weights
docker run --rm -p 7860:7860 tts-zh
```

Wait for startup — the model warms during boot, so the first request is not delayed.
Then, in another terminal:

```bash
curl "http://localhost:7860/health"        # {"status":"ok","model_loaded":true}
curl "http://localhost:7860/tts?text=%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C" --output zh.wav
open zh.wav
```

## Tests

Light unit tests — no model download, no network:

```bash
cd services/tts-zh
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
pytest
```

## Notes

- Returns `audio/wav` (PCM WAV) from MeloTTS.
- Very short inputs (≤ 2 characters) are synthesized at 0.85× speed — short words
  otherwise play back too fast for a young speller to follow.
- MeloTTS is pinned to a commit SHA in `requirements.txt` for reproducible builds.
- `app.py` lazy-imports MeloTTS and loads the model only at container startup, so the
  unit tests run without it.
- Standalone service: its own dependencies, isolated from the Expo app and the
  Cloudflare Worker.
- Deploying to Hugging Face Spaces is a later step.

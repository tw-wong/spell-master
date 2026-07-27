# Chinese TTS Service (tts-zh) — Design

**Date:** 2026-07-27
**Owner:** TW
**Branch:** `feature/tts-zh-service`

---

## 1. Goal

Cloudflare's hosted `melotts` cannot actually speak Chinese (verified live: it
runs its English voice over Han characters). This service fills that gap: a
**self-hosted MeloTTS-Chinese API**, packaged as a Docker Hugging Face Space, that
turns Chinese text into WAV audio.

This spec covers **the service only** — a standalone FastAPI app under
`services/tts-zh/`, developed and run locally. HF Space deployment and the eventual
Cloudflare Worker proxy are explicitly deferred.

## 2. Decisions (agreed)

| Decision | Choice |
|---|---|
| Repo layout | **No restructure.** Add `services/tts-zh/` at the repo root, beside `src/` and `workers/`. The Expo app and the Worker are unchanged. |
| API style | **FastAPI-native** (not the Worker's contract). The Worker will later proxy to this API; that proxy is out of scope now. |
| Request shape | `GET /tts?text=<text>` → `audio/wav`. Language is implicitly `ZH` — no `lang` param. |
| Model load | **Eager at startup** via a FastAPI `lifespan` handler, so the first real request never pays the load. |
| `/health` | Returns `{"status": "ok", "model_loaded": <bool>}` — reports readiness without forcing a load. |
| MeloTTS dependency | **Pinned to a commit SHA** for reproducibility. |
| Testing | **Light tests, model faked** — pure validation + routes via `TestClient`, model dependency-overridden. No model download in tests/CI. |
| Local run | **Docker** (`docker build` + `docker run`) — identical to the Space. |
| Text limit | Required, **1–200 characters** (matches the Worker). |

## 3. Layout

```
spell-master/
  src/ workers/ …                  ← Expo app + CF Worker (UNCHANGED)
  services/
    tts-zh/
      app.py                       ← FastAPI app: routes + validation + synthesizer wiring
      requirements.txt             ← runtime deps (installed into the image)
      requirements-dev.txt         ← pytest + httpx (NOT in the image)
      Dockerfile                   ← HF Spaces Docker SDK
      README.md                    ← HF Space YAML header + local Docker run steps
      tests/
        test_app.py                ← pytest, model faked
```

The service is a **standalone package** with its own dependencies. It is not added
to the Expo app or the Worker, and it shares no runtime code with them.

## 4. API contract

| Route | Response |
|---|---|
| `GET /tts?text=<text>` | `200` `audio/wav` — WAV bytes (16-bit PCM) |
| `GET /health` | `200` `{"status": "ok", "model_loaded": <bool>}` |
| missing / empty / >200-char `text` | `400` `{"detail": "<message>"}` (FastAPI default shape) |

- `text` is a **required** query parameter (FastAPI returns `422` automatically if
  the param is entirely absent; an empty or whitespace-only or over-long value is a
  deliberate `400` from our validation).
- Errors use FastAPI's native `{"detail": ...}` shape (not the Worker's `{"error": ...}`).
- No auth, no caching, no CORS (the future caller is the server-side Worker proxy,
  not a browser).

## 5. Implementation outline

### `app.py`

Structured so the module imports **without** MeloTTS installed and **without**
loading the model — that is what makes the light tests possible.

**Validation (pure, unit-tested):**
```python
MAX_TEXT_LENGTH = 200

def validate_text(text: str) -> str:
    cleaned = (text or "").strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="text is required")
    if len(cleaned) > MAX_TEXT_LENGTH:
        raise HTTPException(status_code=400, detail=f"text must be {MAX_TEXT_LENGTH} characters or fewer")
    return cleaned
```

**Synthesizer (lazy, faked in tests):**
- A `Synthesizer` protocol/shape: `synthesize(text: str) -> tuple[np.ndarray, int]`
  returning `(audio_array, sample_rate)`.
- `build_synthesizer()` — **lazy-imports** `from melo.api import TTS` inside the
  function, builds `TTS(language="ZH", device="cpu")`, picks the first speaker id
  (`next(iter(model.hps.data.spk2id.values()))`), and returns a wrapper whose
  `synthesize` calls `model.tts_to_file(text, speaker_id, output_path=None)` and
  returns `(audio, model.hps.data.sampling_rate)`.
- A module-level singleton holds the built synthesizer; `get_synthesizer()` returns
  it (building on first use). A module flag records whether it is built, read by
  `/health` **without** triggering a build.

**Lifespan (eager warm):**
```python
@asynccontextmanager
async def lifespan(app):
    get_synthesizer()   # warm the singleton at container startup
    yield
```
`app = FastAPI(lifespan=lifespan)`.

**Routes:**
- `GET /health` → `{"status": "ok", "model_loaded": is_model_loaded()}` (never builds).
- `GET /tts` → `validate_text(text)` → `synth = Depends(get_synthesizer)` →
  `audio, sr = synth.synthesize(text)` → `soundfile.write(buf, audio, sr, format="WAV")`
  → `Response(buf.getvalue(), media_type="audio/wav")`.

### `requirements.txt` (runtime)
```
fastapi
uvicorn[standard]
git+https://github.com/myshell-ai/MeloTTS.git@209145371cff8fc3bd60d7be902ea69cbdb7965a
soundfile
```

### `requirements-dev.txt`
```
fastapi
uvicorn[standard]
soundfile
numpy
pytest
httpx
```
Deliberately **does not** pull in `requirements.txt` (which would drag in MeloTTS).
The dev/test env installs only the light set: `fastapi`, `soundfile`, `numpy` are
the real code the tests exercise (the faked synthesizer returns a real numpy array
that the route encodes to WAV for real), plus `pytest` + `httpx` for `TestClient`.
Only the model itself is faked.

### `Dockerfile` (as provided, SHA-pinned via requirements.txt)
Python 3.10-slim; non-root user 1000 with a writable `$HOME`; installs
`requirements.txt`; pre-downloads `unidic` and the MeloTTS-ZH weights into the image;
`EXPOSE 7860`; `uvicorn app:app --host 0.0.0.0 --port 7860`.

### `README.md`
HF Space YAML front-matter (`title`, `sdk: docker`, `app_port: 7860`) + a
description, followed by **local Docker run** instructions and a **tests** section.

## 6. Testing

`tests/test_app.py`, `pytest` + `fastapi.testclient.TestClient`:

- **`validate_text`** (pure): accepts normal text; trims; rejects empty,
  whitespace-only, and 201-char; accepts exactly 200.
- **Routes**, with `app.dependency_overrides[get_synthesizer] = lambda: FakeSynth()`
  where `FakeSynth.synthesize` returns a small real `np.ndarray` + a sample rate:
  - `GET /health` → 200, body has `status == "ok"` and a boolean `model_loaded`.
  - `GET /tts?text=你好` → 200, `Content-Type: audio/wav`, and the body is a valid
    WAV (starts with `RIFF`/`WAVE`) — proves the real soundfile encoding path.
  - `GET /tts?text=` (empty) → 400; `GET /tts?text=<201 chars>` → 400.
- **Critical:** tests instantiate `TestClient(app)` **without** the `with`
  context-manager form, so the `lifespan` handler never runs and the real model is
  never loaded. `app.dependency_overrides` covers the request-time `Depends`;
  it does **not** cover the direct `get_synthesizer()` call inside `lifespan`, which
  is exactly why the lifespan path must stay untriggered in tests.

Runner: `pip install -r requirements-dev.txt && pytest` from `services/tts-zh/`.
No model, no network.

## 7. Local run (documented in README)

```bash
cd services/tts-zh
docker build -t tts-zh .
docker run --rm -p 7860:7860 tts-zh
# first boot downloads/loads weights (already baked into the image); wait for startup
curl "http://localhost:7860/health"                                  # {"status":"ok","model_loaded":true}
curl "http://localhost:7860/tts?text=%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C" --output zh.wav
open zh.wav
```
(The container listens on 7860; `/health`'s `model_loaded` flips to `true` once the
lifespan warm completes.)

## 8. Prerequisites & risks

1. **Docker is required** to run locally; installing MeloTTS + unidic natively on
   macOS is heavy and fragile, so the image is the supported path.
2. **MeloTTS API surface (verify during implementation):** the internals in
   `build_synthesizer()` assume `TTS(language="ZH", device="cpu")`,
   `model.hps.data.spk2id` (dict of name→id), `model.hps.data.sampling_rate`, and
   that `model.tts_to_file(text, speaker_id, output_path=None)` **returns** the audio
   array. These will be confirmed against the pinned MeloTTS source
   (`@2091453`) before the synthesizer is finalized. The **API contract and the
   tests do not depend on these** — only `build_synthesizer()` does — so a surprise
   there is contained to one function.
3. **First Docker build is slow** (compiles native deps, downloads weights). Expected
   and one-time per image.
4. **CPU inference** only; latency is fine for short spelling/dictation sentences.

## 9. Out of scope

- The **Cloudflare Worker proxy** that will call this API (next task).
- **HF Space deployment** (push + Space config) — dev and local run only for now.
- Auth, caching, rate limiting, CORS, GPU, streaming.
- Any change to the Expo app or the existing `workers/tts` Worker.

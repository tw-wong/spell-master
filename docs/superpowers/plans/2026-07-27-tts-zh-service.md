# Chinese TTS Service (tts-zh) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone FastAPI service at `services/tts-zh/` that turns Chinese text into WAV audio via MeloTTS-Chinese, packaged as a Docker Hugging Face Space, developed and run locally.

**Architecture:** A self-contained Python package (its own deps) added at the repo root beside `src/` and `workers/`. `app.py` is structured so it imports without MeloTTS and without loading the model — pure validation and the FastAPI routes are unit-tested with the synthesizer dependency-overridden by a fake, while the real model loads only at container startup. Packaging (requirements, Dockerfile, README) is a second, separately reviewable deliverable.

**Tech Stack:** Python, FastAPI, uvicorn, MyShell MeloTTS (installed from git, SHA-pinned), soundfile, pytest.

## Global Constraints

- **Do NOT restructure the repo.** The Expo app and the `workers/tts` Worker stay exactly where they are. Only `services/tts-zh/` is added. **No root config changes are needed** — the JS toolchain never sees Python (root `tsconfig.json` compiles `**/*.ts`; jest matches `**/*.test.ts(x)`), so `.py` files are invisible to both. Do not edit the root `tsconfig.json`, root `package.json`, or root `.gitignore`.
- **API contract (FastAPI-native):** `GET /tts?text=<text>` → `200 audio/wav`; `GET /health` → `200 {"status":"ok","model_loaded":<bool>}`; empty / whitespace-only / >200-char `text` → `400 {"detail":"<message>"}` (FastAPI's native error shape). No `lang` param (ZH is implied). No auth, caching, or CORS.
- **Text limit:** required, trimmed, **1–200 characters**.
- **MeloTTS pinned** to commit `209145371cff8fc3bd60d7be902ea69cbdb7965a` in `requirements.txt`.
- **Verified MeloTTS API** (against the pinned SHA — use exactly this): `TTS(language="ZH", device="cpu")`; the first speaker id is `next(iter(model.hps.data.spk2id.values()))`; the sample rate is `model.hps.data.sampling_rate`; `model.tts_to_file(text, speaker_id, output_path=None)` **returns** the audio numpy array.
- **Python:** use the machine's `python3` (3.11) for the local test venv. The Docker image uses `python:3.10-slim` — that is the deploy runtime, not the test runtime.
- **git identity** is already configured (`tw-wong`) — plain `git commit`, no `Co-Authored-By` trailer.
- **Heavy steps are the human's:** the full `docker build` (compiles native deps, downloads the ZH weights — minutes and gigabytes) and `docker run` are documented, not run by an implementer. Steps marked **[HUMAN]** are for the repo owner.

---

## Task 1: FastAPI app + light tests (the tested service)

**Files:**
- Create: `services/tts-zh/app.py`
- Create: `services/tts-zh/tests/test_app.py`
- Create: `services/tts-zh/requirements-dev.txt`
- Create: `services/tts-zh/.gitignore`

**Interfaces:**
- Produces: `validate_text(text: str) -> str` (raises `HTTPException(400)`); `get_synthesizer()` (FastAPI dependency returning a synthesizer singleton, built lazily); `is_model_loaded() -> bool`; module global `_synthesizer`; `app` (the `FastAPI` instance). Task 2's Dockerfile runs `uvicorn app:app`.

- [ ] **Step 1: Create `services/tts-zh/.gitignore`** (before any venv exists, so it is never staged)

```
.venv/
__pycache__/
*.pyc
.pytest_cache/
```

- [ ] **Step 2: Create `services/tts-zh/requirements-dev.txt`**

The light test env — deliberately does **not** include MeloTTS.
```
fastapi
uvicorn[standard]
soundfile
numpy
pytest
httpx
```

- [ ] **Step 3: Create the test venv and install the dev deps**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/services/tts-zh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
```
Expected: installs `fastapi`, `soundfile`, `numpy`, `pytest`, `httpx` (and deps) with no errors. Keep this venv activated for the following steps.

- [ ] **Step 4: Write the failing test** `services/tts-zh/tests/test_app.py`

```python
import numpy as np
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

import app as app_module
from app import app, get_synthesizer, validate_text


class FakeSynth:
    sampling_rate = 22050

    def synthesize(self, text):
        # a short, valid float32 audio array — encoded to WAV for real by the route
        return np.zeros(2205, dtype=np.float32), self.sampling_rate


@pytest.fixture
def client():
    app.dependency_overrides[get_synthesizer] = lambda: FakeSynth()
    # Plain TestClient(app), NOT `with TestClient(app)`: the lifespan handler
    # (which loads the real model via a direct get_synthesizer() call that
    # dependency_overrides does NOT intercept) must never run in tests.
    c = TestClient(app)
    yield c
    app.dependency_overrides.clear()


# --- validate_text (pure) ---

def test_validate_accepts_and_trims():
    assert validate_text("  你好  ") == "你好"


def test_validate_rejects_empty():
    with pytest.raises(HTTPException) as e:
        validate_text("")
    assert e.value.status_code == 400


def test_validate_rejects_whitespace():
    with pytest.raises(HTTPException) as e:
        validate_text("   ")
    assert e.value.status_code == 400


def test_validate_accepts_at_limit():
    assert validate_text("a" * 200) == "a" * 200


def test_validate_rejects_over_limit():
    with pytest.raises(HTTPException) as e:
        validate_text("a" * 201)
    assert e.value.status_code == 400


# --- routes ---

def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert isinstance(body["model_loaded"], bool)


def test_health_reports_loaded(client, monkeypatch):
    monkeypatch.setattr(app_module, "_synthesizer", object())
    r = client.get("/health")
    assert r.json()["model_loaded"] is True


def test_tts_happy_path(client):
    r = client.get("/tts", params={"text": "你好世界"})
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/wav"
    assert r.content[:4] == b"RIFF"
    assert r.content[8:12] == b"WAVE"


def test_tts_empty_400(client):
    r = client.get("/tts", params={"text": ""})
    assert r.status_code == 400


def test_tts_over_limit_400(client):
    r = client.get("/tts", params={"text": "a" * 201})
    assert r.status_code == 400
```

- [ ] **Step 5: Run the tests, expect FAIL**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/services/tts-zh
python -m pytest -q
```
Expected: collection error / FAIL — `ModuleNotFoundError: No module named 'app'` (app.py does not exist yet).

- [ ] **Step 6: Implement `services/tts-zh/app.py`**

```python
import io
from contextlib import asynccontextmanager

import soundfile as sf
from fastapi import Depends, FastAPI, HTTPException, Query, Response

MAX_TEXT_LENGTH = 200


# --- validation (pure) ---

def validate_text(text: str) -> str:
    cleaned = (text or "").strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="text is required")
    if len(cleaned) > MAX_TEXT_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"text must be {MAX_TEXT_LENGTH} characters or fewer",
        )
    return cleaned


# --- synthesizer (lazy singleton; the real model is built only in production) ---

_synthesizer = None


class MeloSynthesizer:
    def __init__(self) -> None:
        from melo.api import TTS  # lazy import: keeps app.py importable without MeloTTS

        self._model = TTS(language="ZH", device="cpu")
        self._speaker_id = next(iter(self._model.hps.data.spk2id.values()))
        self.sampling_rate = self._model.hps.data.sampling_rate

    def synthesize(self, text: str):
        audio = self._model.tts_to_file(text, self._speaker_id, output_path=None)
        return audio, self.sampling_rate


def get_synthesizer():
    global _synthesizer
    if _synthesizer is None:
        _synthesizer = MeloSynthesizer()
    return _synthesizer


def is_model_loaded() -> bool:
    return _synthesizer is not None


# --- app ---

@asynccontextmanager
async def lifespan(app: FastAPI):
    get_synthesizer()  # warm the model at startup, before traffic arrives
    yield


app = FastAPI(lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok", "model_loaded": is_model_loaded()}


@app.get("/tts")
def tts(text: str = Query(...), synth=Depends(get_synthesizer)):
    cleaned = validate_text(text)
    audio, sample_rate = synth.synthesize(cleaned)
    buf = io.BytesIO()
    sf.write(buf, audio, sample_rate, format="WAV")
    return Response(buf.getvalue(), media_type="audio/wav")
```

- [ ] **Step 7: Run the tests, expect PASS**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/services/tts-zh
python -m pytest -q
```
Expected: `10 passed`.

- [ ] **Step 8: Commit** (stage only source — never the venv)

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add services/tts-zh/app.py services/tts-zh/tests/test_app.py services/tts-zh/requirements-dev.txt services/tts-zh/.gitignore
git status --porcelain services/tts-zh   # confirm .venv/ and __pycache__ are NOT listed
git commit -m "feat: tts-zh FastAPI app (validation, ZH synthesizer, routes) + tests"
```

---

## Task 2: Packaging — requirements, Dockerfile, README

**Files:**
- Create: `services/tts-zh/requirements.txt`
- Create: `services/tts-zh/Dockerfile`
- Create: `services/tts-zh/README.md`

**Interfaces:**
- Consumes: `app:app` (Task 1). The Dockerfile pre-builds `TTS(language="ZH", device="cpu")` into the image, matching `MeloSynthesizer.__init__`.

- [ ] **Step 1: Create `services/tts-zh/requirements.txt`** (runtime — MeloTTS SHA-pinned)

```
fastapi
uvicorn[standard]
git+https://github.com/myshell-ai/MeloTTS.git@209145371cff8fc3bd60d7be902ea69cbdb7965a
soundfile
```

- [ ] **Step 2: Create `services/tts-zh/Dockerfile`**

```dockerfile
FROM python:3.10-slim

RUN apt-get update && apt-get install -y build-essential git && rm -rf /var/lib/apt/lists/*

# HF Spaces runs as user 1000; give it a writable home for model caches
RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user PATH=/home/user/.local/bin:$PATH
WORKDIR /app

COPY --chown=user requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Pre-download unidic + MeloTTS-Chinese weights into the image
RUN python -m unidic download
RUN python -c "from melo.api import TTS; TTS(language='ZH', device='cpu')"

COPY --chown=user app.py .

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
```

- [ ] **Step 3: Create `services/tts-zh/README.md`**

Write the file with the content below. (Its Space config lives in the YAML front-matter; HF reads it from this file's header.)

````markdown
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
- MeloTTS is pinned to a commit SHA in `requirements.txt` for reproducible builds.
- `app.py` lazy-imports MeloTTS and loads the model only at container startup, so the
  unit tests run without it.
- Standalone service: its own dependencies, isolated from the Expo app and the
  Cloudflare Worker.
- Deploying to Hugging Face Spaces is a later step.
````

- [ ] **Step 4: Verify the packaging is internally consistent** (no Docker build — that is [HUMAN])

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master/services/tts-zh
grep -q "209145371cff8fc3bd60d7be902ea69cbdb7965a" requirements.txt && echo "SHA pinned OK"
grep -q 'CMD \["uvicorn", "app:app"' Dockerfile && echo "Dockerfile entrypoint OK"
grep -q "app_port: 7860" README.md && grep -q "sdk: docker" README.md && echo "HF header OK"
```
Expected: all three `OK` lines print. Confirm by reading that the Dockerfile's
`TTS(language='ZH', device='cpu')` pre-build call matches `MeloSynthesizer.__init__`
in `app.py`, and that the README's API table matches Task 1's routes.

- [ ] **Step 5: Commit**

```bash
cd /Users/tengwai.wong/Repo/repo_tw/spell-master
git add services/tts-zh/requirements.txt services/tts-zh/Dockerfile services/tts-zh/README.md
git commit -m "feat: tts-zh packaging — SHA-pinned requirements, Dockerfile, README"
```

- [ ] **Step 6: [HUMAN] Build and run the container to verify end-to-end**

```bash
cd services/tts-zh
docker build -t tts-zh .                 # slow, one-time: native deps + ZH weights
docker run --rm -p 7860:7860 tts-zh
```
Then, in another terminal:
```bash
curl "http://localhost:7860/health"                                             # model_loaded:true
curl "http://localhost:7860/tts?text=%E4%BD%A0%E5%A5%BD%E4%B8%96%E7%95%8C" --output zh.wav
open zh.wav                                                                      # confirm it speaks Mandarin
curl -i "http://localhost:7860/tts?text="                                       # 400 {"detail":"text is required"}
```

---

## Self-Review (completed by plan author)

**Spec coverage:** Layout `services/tts-zh/*` (§3) → Tasks 1–2. API contract incl. `/health` model_loaded, 400 `{"detail":...}`, no lang (§4) → Task 1 routes + tests. Implementation outline — `validate_text`, lazy `MeloSynthesizer`, `get_synthesizer`, `is_model_loaded`, `lifespan` warm (§5) → Task 1 Step 6. requirements/requirements-dev split, Dockerfile, README with HF header + local run + tests (§5) → Task 1 Steps 1–2, Task 2. Testing — pure validation + routes with faked synth, tests avoid the lifespan context (§6) → Task 1 Steps 4–7. Local Docker run (§7) → Task 2 README + Step 6. Pinned SHA + verified MeloTTS surface (§8.2) → Global Constraints + Task 2 Step 1. Out of scope — Worker proxy, HF deploy, auth/CORS (§9) → nothing in the plan adds them. ✓ No gaps.

**Placeholder scan:** No TBD/TODO. Every code step contains complete file contents; every command states expected output. The only unexecuted steps are the two [HUMAN] Docker builds, which carry full commands and expected responses. ✓

**Type/name consistency:** `get_synthesizer`, `validate_text`, `is_model_loaded`, `_synthesizer`, and `app` are defined in Task 1 Step 6 and used with the same names in the Task 1 tests (Step 4) and the Task 2 Dockerfile (`app:app`). The faked `synthesize(text) -> (np.ndarray, int)` in the test matches `MeloSynthesizer.synthesize`'s shape, which matches the route's `audio, sample_rate = synth.synthesize(...)` unpacking. The MeloTTS calls (`TTS(language="ZH", device="cpu")`, `spk2id`, `sampling_rate`, `tts_to_file(..., output_path=None)`) are identical across app.py, the Dockerfile pre-build, and the verified-API constraint. The pinned SHA is byte-identical in the Global Constraints, requirements.txt, and Task 2 Step 4's grep. ✓

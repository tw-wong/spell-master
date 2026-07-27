import io
from contextlib import asynccontextmanager

import soundfile as sf
from fastapi import Depends, FastAPI, HTTPException, Query, Response

MAX_TEXT_LENGTH = 200

# Short words play back too fast for a young speller to follow, so slow them
# slightly. Length is measured in characters (each Han character counts as one).
SHORT_TEXT_MAX_LEN = 2
SHORT_TEXT_SPEED = 0.85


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


def synthesis_speed(text: str) -> float:
    return SHORT_TEXT_SPEED if len(text) <= SHORT_TEXT_MAX_LEN else 1.0


# --- synthesizer (lazy singleton; the real model is built only in production) ---

_synthesizer = None


class MeloSynthesizer:
    def __init__(self) -> None:
        from melo.api import TTS  # lazy import: keeps app.py importable without MeloTTS

        self._model = TTS(language="ZH", device="cpu")
        self._speaker_id = next(iter(self._model.hps.data.spk2id.values()))
        self.sampling_rate = self._model.hps.data.sampling_rate

    def synthesize(self, text: str):
        audio = self._model.tts_to_file(
            text, self._speaker_id, output_path=None, speed=synthesis_speed(text)
        )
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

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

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

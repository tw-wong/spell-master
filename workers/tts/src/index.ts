import { validateParams, toAudioBytes } from "./tts";

export interface Env {
  AI: Ai;
}

const MODEL = "@cf/myshell-ai/melotts";

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method !== "GET") return jsonError(405, "Method not allowed");

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("ok", { headers: { "Content-Type": "text/plain" } });
    }
    if (url.pathname !== "/tts") return jsonError(404, "Not found");

    const params = validateParams(url.searchParams.get("text"), url.searchParams.get("lang"));
    if (!params.ok) return jsonError(400, params.error);

    try {
      const result = await env.AI.run(MODEL, {
        prompt: params.text,
        lang: params.lang,
      });

      const audio = toAudioBytes(result);
      if (!audio) {
        console.error("TTS model returned no audio", result);
        return jsonError(502, "TTS generation failed");
      }

      // melotts returns WAV (RIFF/PCM) audio, not MP3.
      return new Response(audio, {
        headers: { "Content-Type": "audio/wav" },
      });
    } catch (err) {
      console.error("TTS model invocation failed", err);
      return jsonError(502, "TTS generation failed");
    }
  },
};

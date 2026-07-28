import { validateParams, buildSynthesisRequest, decodeBase64Audio } from "./tts";

export interface Env {
  GCP_TTS_KEY: string;
}

const GOOGLE_TTS_URL = "https://texttospeech.googleapis.com/v1/text:synthesize";

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method !== "GET") return jsonError(405, "Method not allowed");

    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return new Response("ok", { headers: { "Content-Type": "text/plain" } });
    }
    if (url.pathname !== "/tts") return jsonError(404, "Not found");

    const params = validateParams(url.searchParams.get("text"), url.searchParams.get("lang"));
    if (!params.ok) return jsonError(400, params.error);

    const cache = caches.default;
    const cacheKey = new Request(url.toString());
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    let gres: Response;
    try {
      gres = await fetch(`${GOOGLE_TTS_URL}?key=${env.GCP_TTS_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSynthesisRequest(params.text, params.lang)),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (err) {
      console.error("Google TTS request failed", err);
      return jsonError(502, "TTS upstream error");
    }

    if (!gres.ok) {
      console.error("Google TTS error", gres.status, await gres.text());
      return jsonError(502, "TTS upstream error");
    }

    const { audioContent } = await gres.json<{ audioContent?: string }>();
    if (!audioContent) {
      console.error("Google TTS returned no audioContent");
      return jsonError(502, "TTS upstream error");
    }

    const response = new Response(decodeBase64Audio(audioContent), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });

    ctx.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  },
} satisfies ExportedHandler<Env>;

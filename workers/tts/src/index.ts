export interface Env {
  AI: Ai;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const text = url.searchParams.get("text") ?? "On Thursday, I go swimming.";
    const result = (await env.AI.run("@cf/myshell-ai/melotts", {
      prompt: text,
      lang: "en",
    })) as { audio: string };
    const bytes = Uint8Array.from(atob(result.audio), (c) => c.charCodeAt(0));
    return new Response(bytes, { headers: { "Content-Type": "audio/mpeg" } });
  },
};

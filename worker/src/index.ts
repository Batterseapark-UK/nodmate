import { isAuthorized } from "./auth.ts";
import { corsHeaders } from "./cors.ts";
import { NodmateDesk } from "./desk.ts";
import type { Env } from "./env.ts";

export { NodmateDesk };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return withCors(request, Response.json({ ok: true }));
    }
    if (!(await isAuthorized(request, env.NODMATE_TOKEN))) {
      return withCors(request, Response.json({ error: "Unauthorized." }, { status: 401 }));
    }
    const stub = env.DESK.get(env.DESK.idFromName("nodmate"));
    return withCors(request, await stub.fetch(request));
  },
};

function withCors(request: Request, response: Response): Response {
  const headers = corsHeaders(request);
  const next = new Headers(response.headers);
  headers.forEach((value, key) => next.set(key, value));
  return new Response(response.body, { status: response.status, headers: next });
}

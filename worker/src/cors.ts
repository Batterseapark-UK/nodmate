const PAGES_ORIGIN = "https://batterseapark-uk.github.io";

export function allowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (origin === PAGES_ORIGIN) return origin;
  try {
    const url = new URL(origin);
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
    const web = url.protocol === "http:" || url.protocol === "https:";
    if (local && web) return origin;
  } catch {
    return null;
  }
  return null;
}

export function corsHeaders(request: Request): Headers {
  const headers = new Headers();
  const allow = allowedOrigin(request.headers.get("origin"));
  if (allow) {
    headers.set("access-control-allow-origin", allow);
    headers.set("vary", "Origin");
  }
  headers.set("access-control-allow-headers", "authorization, content-type, accept, mcp-session-id");
  headers.set("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
  return headers;
}

export function presentedToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) {
    const token = header.slice(7).trim();
    if (token) return token;
  }
  const url = new URL(request.url);
  const mcp = url.pathname === "/mcp" || url.pathname.startsWith("/mcp/");
  if (!mcp) return null;
  const query = url.searchParams.get("token")?.trim();
  return query || null;
}

export async function tokenMatches(presented: string, expected: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode("nodmate-token-compare"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const [left, right] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(presented)),
    crypto.subtle.sign("HMAC", key, encoder.encode(expected)),
  ]);
  const a = new Uint8Array(left);
  const b = new Uint8Array(right);
  let diff = a.length === b.length ? 0 : 1;
  const length = Math.max(a.length, b.length);
  for (let i = 0; i < length; i += 1) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0 && presented.length === expected.length;
}

export async function isAuthorized(request: Request, expected: string | undefined): Promise<boolean> {
  if (!expected) return false;
  const presented = presentedToken(request);
  if (!presented) return false;
  return tokenMatches(presented, expected);
}

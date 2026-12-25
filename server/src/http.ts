import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { ParseError, parseDecision, parseNewRequest } from "./parse.ts";
import { RequestStore, StoreError, clampWait } from "./store.ts";
import { handleMcpRequest } from "./mcp.ts";
import type { RequestRecord } from "./types.ts";

export interface ApiOptions {
  token?: string;
  corsOrigin?: string;
  mcp?: boolean;
}

export function createApiServer(store: RequestStore, options: ApiOptions = {}): Server {
  return createServer(async (req, res) => {
    try {
      await route(store, options, req, res);
    } catch (error) {
      const status = error instanceof StoreError ? error.status : error instanceof ParseError ? 400 : 500;
      const message = error instanceof Error ? error.message : "Something went wrong.";
      send(res, status, { error: message }, allowOrigin(req, options));
    }
  });
}

async function route(store: RequestStore, options: ApiOptions, req: IncomingMessage, res: ServerResponse) {
  if (!options.token && !fromThisMachine(req)) {
    send(res, 403, { error: "Set NODMATE_TOKEN to allow requests from other hosts or origins." });
    return;
  }
  const origin = allowOrigin(req, options);
  res.setHeader("access-control-allow-origin", origin);
  res.setHeader("access-control-allow-headers", "authorization, content-type, accept, mcp-session-id");
  res.setHeader("access-control-allow-methods", "GET, POST, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) {
    if (options.mcp === false) {
      send(res, 404, { error: "MCP is off." }, origin);
      return;
    }
    if (!authorized(req, options.token)) {
      send(res, 401, { error: "Unauthorized." }, origin);
      return;
    }
    await handleMcpRequest(store, req, res);
    return;
  }

  if (!authorized(req, options.token)) {
    send(res, 401, { error: "Unauthorized." }, origin);
    return;
  }

  const waitMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/wait$/);
  const decisionMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/decision$/);
  const oneMatch = url.pathname.match(/^\/api\/requests\/([^/]+)$/);

  if (req.method === "POST" && url.pathname === "/api/requests") {
    const created = store.create(parseNewRequest(await readJson(req)));
    send(res, 201, { id: created.id }, origin);
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/requests") {
    send(res, 200, { requests: store.list() }, origin);
    return;
  }

  if (req.method === "GET" && waitMatch?.[1]) {
    const timeout = clampWait(Number(url.searchParams.get("timeout") ?? "30000"));
    const record = await store.wait(decodeURIComponent(waitMatch[1]), timeout);
    send(res, 200, record, origin);
    return;
  }

  if (req.method === "POST" && decisionMatch?.[1]) {
    const record = store.decide(decodeURIComponent(decisionMatch[1]), parseDecision(await readJson(req)));
    void deliverCallback(record);
    send(res, 200, record, origin);
    return;
  }

  if (req.method === "GET" && oneMatch?.[1]) {
    const record = store.get(decodeURIComponent(oneMatch[1]));
    if (!record) throw new StoreError(404, "No request with that id.");
    send(res, 200, record, origin);
    return;
  }

  send(res, 404, { error: "Not found." }, origin);
}

function authorized(req: IncomingMessage, token: string | undefined): boolean {
  if (!token) return true;
  return req.headers.authorization === `Bearer ${token}`;
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

// Without a token, only this machine may call: the Host and any browser Origin must be loopback names.
function fromThisMachine(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  return isLoopback(`http://${req.headers.host ?? ""}`) && (origin === undefined || isLoopback(origin));
}

function isLoopback(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && LOOPBACK.has(url.hostname);
  } catch {
    return false;
  }
}

function allowOrigin(req: IncomingMessage, options: ApiOptions): string {
  if (options.corsOrigin) return options.corsOrigin;
  if (!options.token && req.headers.origin) return req.headers.origin;
  return "*";
}

function send(res: ServerResponse, status: number, body: unknown, origin = "*") {
  if (res.headersSent) return;
  res.setHeader("access-control-allow-origin", origin);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > 1_000_000) throw new ParseError("The body is too large.");
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text.trim()) throw new ParseError("Send a JSON object.");
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ParseError("The body is not valid JSON.");
  }
}

async function deliverCallback(record: RequestRecord) {
  if (!record.callbackUrl) return;
  try {
    await fetch(record.callbackUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(record),
    });
  } catch {
    // The decision is already saved. A failed callback does not undo it.
  }
}

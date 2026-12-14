import { ParseError, parseDecision, parseNewRequest } from "../../server/src/parse.ts";
import type { DeskStore } from "../../server/src/mcp-tools.ts";
import type { RequestRecord } from "../../server/src/types.ts";
import { capWait } from "./limits.ts";

export interface HandlerOptions {
  waitUntil?: (promise: Promise<unknown>) => void;
}

export async function handleApi(request: Request, desk: DeskStore & DeskReads, options: HandlerOptions = {}): Promise<Response> {
  const url = new URL(request.url);
  const waitMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/wait$/);
  const decisionMatch = url.pathname.match(/^\/api\/requests\/([^/]+)\/decision$/);
  const oneMatch = url.pathname.match(/^\/api\/requests\/([^/]+)$/);

  if (request.method === "POST" && url.pathname === "/api/requests") {
    const created = await desk.create(parseNewRequest(await request.json()));
    return Response.json({ id: created.id }, { status: 201 });
  }

  if (request.method === "GET" && url.pathname === "/api/requests") {
    return Response.json({ requests: await desk.list() });
  }

  if (request.method === "GET" && waitMatch?.[1]) {
    const asked = Number(url.searchParams.get("timeout") ?? "25000");
    const record = await desk.wait(decodeURIComponent(waitMatch[1]), capWait(asked));
    return Response.json(record);
  }

  if (request.method === "POST" && decisionMatch?.[1]) {
    const record = await desk.decide(decodeURIComponent(decisionMatch[1]), parseDecision(await request.json()));
    if (record.callbackUrl && options.waitUntil) {
      options.waitUntil(deliverCallback(record));
    }
    return Response.json(record);
  }

  if (request.method === "GET" && oneMatch?.[1]) {
    const record = await desk.get(decodeURIComponent(oneMatch[1]));
    if (!record) return Response.json({ error: "No request with that id." }, { status: 404 });
    return Response.json(record);
  }

  return Response.json({ error: "Not found." }, { status: 404 });
}

export interface DeskReads extends DeskStore {
  list(): RequestRecord[] | Promise<RequestRecord[]>;
  get(id: string): RequestRecord | undefined | Promise<RequestRecord | undefined>;
  decide(id: string, input: { decision: "approve" | "deny"; note?: string | null }): RequestRecord | Promise<RequestRecord>;
}

export function errorStatus(error: unknown): { status: number; message: string } {
  if (error instanceof ParseError) return { status: 400, message: error.message };
  if (error instanceof Error && "status" in error && typeof error.status === "number") {
    return { status: error.status, message: error.message };
  }
  return { status: 500, message: "Something went wrong." };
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
    // The decision is already saved.
  }
}

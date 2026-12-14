import { DurableObject } from "cloudflare:workers";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "../../server/src/mcp-tools.ts";
import type { DecisionInput, NewRequest, RequestRecord } from "../../server/src/types.ts";
import { errorStatus, handleApi } from "./handler.ts";
import { capWait } from "./limits.ts";
import type { Env } from "./env.ts";

export class NodmateDesk extends DurableObject<Env> {
  private readonly waiters = new Map<string, Set<(record: RequestRecord) => void>>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS requests (
          id TEXT PRIMARY KEY,
          agent TEXT NOT NULL,
          title TEXT NOT NULL,
          details TEXT NOT NULL,
          kind TEXT NOT NULL,
          callback_url TEXT,
          created_at TEXT NOT NULL,
          status TEXT NOT NULL,
          decision TEXT,
          note TEXT,
          decided_at TEXT
        )
      `);
    });
  }

  async list(): Promise<RequestRecord[]> {
    const rows = this.ctx.storage.sql.exec("SELECT * FROM requests ORDER BY created_at DESC").toArray();
    return rows.map(fromRow);
  }

  async get(id: string): Promise<RequestRecord | undefined> {
    const row = this.ctx.storage.sql.exec("SELECT * FROM requests WHERE id = ?", id).toArray()[0];
    return row ? fromRow(row) : undefined;
  }

  async create(input: NewRequest): Promise<RequestRecord> {
    const record: RequestRecord = {
      id: crypto.randomUUID(),
      agent: input.agent,
      title: input.title,
      details: input.details,
      kind: input.kind,
      callbackUrl: input.callbackUrl ?? null,
      createdAt: new Date().toISOString(),
      status: input.kind === "approval" ? "pending" : "recorded",
      decision: null,
      note: null,
      decidedAt: null,
    };
    this.ctx.storage.sql.exec(
      `INSERT INTO requests (
        id, agent, title, details, kind, callback_url, created_at, status, decision, note, decided_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      record.id,
      record.agent,
      record.title,
      record.details,
      record.kind,
      record.callbackUrl,
      record.createdAt,
      record.status,
      record.decision,
      record.note,
      record.decidedAt,
    );
    this.notify(record);
    return record;
  }

  async decide(id: string, input: DecisionInput): Promise<RequestRecord> {
    const current = await this.get(id);
    if (!current) throw httpError(404, "No request with that id.");
    if (current.kind !== "approval") throw httpError(409, "This request does not need a decision.");
    if (current.status !== "pending") throw httpError(409, "This request is already decided.");
    const note = input.note?.trim() ? input.note.trim() : null;
    const decidedAt = new Date().toISOString();
    this.ctx.storage.sql.exec(
      "UPDATE requests SET status = ?, decision = ?, note = ?, decided_at = ? WHERE id = ?",
      "decided",
      input.decision,
      note,
      decidedAt,
      id,
    );
    const next = await this.get(id);
    if (!next) throw httpError(500, "The decision was not saved.");
    this.notify(next);
    return next;
  }

  async wait(id: string, timeoutMs: number): Promise<RequestRecord> {
    const current = await this.get(id);
    if (!current) throw httpError(404, "No request with that id.");
    if (current.status !== "pending") return current;
    const limit = capWait(timeoutMs);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        cleanup();
        void this.get(id).then((record) => resolve(record ?? current));
      }, limit);
      const done = (record: RequestRecord) => {
        clearTimeout(timer);
        cleanup();
        resolve(record);
      };
      const cleanup = () => {
        this.waiters.get(id)?.delete(done);
      };
      const set = this.waiters.get(id) ?? new Set<(record: RequestRecord) => void>();
      set.add(done);
      this.waiters.set(id, set);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/mcp" || url.pathname.startsWith("/mcp/")) return await this.serveMcp(request);
      return await handleApi(request, this, { waitUntil: (promise) => this.ctx.waitUntil(promise) });
    } catch (error) {
      const { status, message } = errorStatus(error);
      return Response.json({ error: message }, { status });
    }
  }

  private async serveMcp(request: Request): Promise<Response> {
    const mcp = createMcpServer({ store: this });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    await mcp.connect(transport);
    const response = await transport.handleRequest(request);
    if (!response.body) {
      this.ctx.waitUntil(mcp.close());
      return response;
    }
    // Closing the server closes its SSE streams, so wait until this response
    // stream has finished before closing, or the client gets an empty body.
    const [toClient, toDrain] = response.body.tee();
    this.ctx.waitUntil(
      new Response(toDrain).arrayBuffer().then(
        () => mcp.close(),
        () => mcp.close(),
      ),
    );
    return new Response(toClient, response);
  }

  private notify(record: RequestRecord) {
    const set = this.waiters.get(record.id);
    if (!set) return;
    for (const waiter of set) waiter(record);
    this.waiters.delete(record.id);
  }
}

function fromRow(row: Record<string, SqlStorageValue>): RequestRecord {
  return {
    id: text(row.id),
    agent: text(row.agent),
    title: text(row.title),
    details: text(row.details),
    kind: text(row.kind) as RequestRecord["kind"],
    callbackUrl: nullable(row.callback_url),
    createdAt: text(row.created_at),
    status: text(row.status) as RequestRecord["status"],
    decision: nullable(row.decision) as RequestRecord["decision"],
    note: nullable(row.note),
    decidedAt: nullable(row.decided_at),
  };
}

function text(value: SqlStorageValue | undefined): string {
  return value == null ? "" : String(value);
}

function nullable(value: SqlStorageValue | undefined): string | null {
  return value == null ? null : String(value);
}

function httpError(status: number, message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

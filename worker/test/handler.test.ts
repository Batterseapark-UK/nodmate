import { describe, expect, it } from "vitest";
import { ParseError } from "../../server/src/parse.ts";
import type { DecisionInput, NewRequest, RequestRecord } from "../../server/src/types.ts";
import { presentedToken, tokenMatches } from "../src/auth.ts";
import { allowedOrigin } from "../src/cors.ts";
import { errorStatus, handleApi, type DeskReads } from "../src/handler.ts";
import { capWait, WAIT_CAP_MS } from "../src/limits.ts";

class MemoryDesk implements DeskReads {
  records: RequestRecord[] = [];
  lastWait = 0;
  callbacks: RequestRecord[] = [];

  list() {
    return this.records;
  }

  get(id: string) {
    return this.records.find((record) => record.id === id);
  }

  create(input: NewRequest) {
    const record: RequestRecord = {
      id: `id-${this.records.length + 1}`,
      agent: input.agent,
      title: input.title,
      details: input.details,
      kind: input.kind,
      callbackUrl: input.callbackUrl ?? null,
      createdAt: "2026-12-14T12:00:00.000Z",
      status: input.kind === "approval" ? "pending" : "recorded",
      decision: null,
      note: null,
      decidedAt: null,
    };
    this.records.unshift(record);
    return record;
  }

  decide(id: string, input: DecisionInput) {
    const record = this.get(id);
    if (!record) throw Object.assign(new Error("No request with that id."), { status: 404 });
    record.status = "decided";
    record.decision = input.decision;
    record.note = input.note ?? null;
    record.decidedAt = "2026-12-14T12:01:00.000Z";
    return record;
  }

  async wait(id: string, timeoutMs: number) {
    this.lastWait = timeoutMs;
    const record = this.get(id);
    if (!record) throw Object.assign(new Error("No request with that id."), { status: 404 });
    return record;
  }
}

function request(path: string, init: RequestInit = {}) {
  return new Request(`https://nodmate.example${path}`, init);
}

describe("worker limits and access", () => {
  it("caps a long poll at 25 seconds", () => {
    expect(capWait(120_000)).toBe(WAIT_CAP_MS);
    expect(capWait(1000)).toBe(1000);
    expect(WAIT_CAP_MS).toBe(25_000);
  });

  it("allows the pages origin and local dev, and refuses other sites", () => {
    expect(allowedOrigin("https://batterseapark-uk.github.io")).toBe("https://batterseapark-uk.github.io");
    expect(allowedOrigin("http://localhost:5173")).toBe("http://localhost:5173");
    expect(allowedOrigin("http://127.0.0.1:4173")).toBe("http://127.0.0.1:4173");
    expect(allowedOrigin("https://example.com")).toBeNull();
  });

  it("reads a bearer token, and a query token only as a fallback", () => {
    const header = new Request("https://nodmate.example/api/requests", {
      headers: { authorization: "Bearer desk-secret" },
    });
    expect(presentedToken(header)).toBe("desk-secret");
    const query = new Request("https://nodmate.example/mcp?token=desk-secret");
    expect(presentedToken(query)).toBe("desk-secret");
    const apiQuery = new Request("https://nodmate.example/api/requests?token=desk-secret");
    expect(presentedToken(apiQuery)).toBeNull();
  });

  it("compares tokens without accepting a different value", async () => {
    expect(await tokenMatches("desk-secret", "desk-secret")).toBe(true);
    expect(await tokenMatches("desk-secret", "other-secret")).toBe(false);
    expect(await tokenMatches("short", "desk-secret")).toBe(false);
  });
});

describe("worker request handler", () => {
  it("creates an approval, lists it, and caps the wait", async () => {
    const desk = new MemoryDesk();
    const created = await handleApi(
      request("/api/requests", {
        method: "POST",
        body: JSON.stringify({
          agent: "Website",
          title: "Publish the visit page",
          details: "The visit page on the public site is updated.",
          kind: "approval",
        }),
      }),
      desk,
    );
    expect(created.status).toBe(201);
    const body = (await created.json()) as { id: string };
    const waited = await handleApi(request(`/api/requests/${body.id}/wait?timeout=90000`), desk);
    expect(waited.status).toBe(200);
    expect(desk.lastWait).toBe(25_000);
    const list = await handleApi(request("/api/requests"), desk);
    const listed = (await list.json()) as { requests: RequestRecord[] };
    expect(listed.requests).toHaveLength(1);
  });

  it("decides and schedules the callback", async () => {
    const desk = new MemoryDesk();
    const created = await handleApi(
      request("/api/requests", {
        method: "POST",
        body: JSON.stringify({
          agent: "Email",
          title: "Send this email",
          details: "This email goes to the printer.",
          kind: "approval",
          callbackUrl: "https://example.com/hook",
        }),
      }),
      desk,
    );
    const { id } = (await created.json()) as { id: string };
    const seen: Promise<unknown>[] = [];
    const decided = await handleApi(
      request(`/api/requests/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision: "deny", note: "Not yet." }),
      }),
      desk,
      { waitUntil: (promise) => seen.push(promise) },
    );
    expect(decided.status).toBe(200);
    expect(seen).toHaveLength(1);
    const record = (await decided.json()) as { decision: string; note: string };
    expect(record.decision).toBe("deny");
    expect(record.note).toBe("Not yet.");
  });

  it("turns a bad body into a 400", () => {
    expect(errorStatus(new ParseError("kind must be approval, status, or result.")).status).toBe(400);
  });
});

import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createApiServer } from "../server/src/http.ts";
import { createMcpServer } from "../server/src/mcp.ts";
import { RequestStore } from "../server/src/store.ts";
import { createLiveAdapter } from "../src/liveAdapter.ts";
import { toSnapshot } from "../src/liveSnapshot.ts";
import type { RequestRecord } from "../server/src/types.ts";

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key) {
      map.delete(key);
    },
    setItem(key, value) {
      map.set(key, value);
    },
  };
}

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port.");
  return address.port;
}

async function call(port: number, path: string, init: RequestInit = {}, token?: string) {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(`http://127.0.0.1:${port}${path}`, { ...init, headers });
  const body = (await response.json()) as Record<string, unknown>;
  return { status: response.status, body };
}

test("approval can be created, read, and decided", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const server = createApiServer(new RequestStore(file), { mcp: false });
  const port = await listen(server);
  try {
    const created = await call(port, "/api/requests", {
      method: "POST",
      body: JSON.stringify({
        agent: "Website",
        title: "Publish the visit page",
        details: "The visit page on the public site is updated.",
        kind: "approval",
      }),
    });
    assert.equal(created.status, 201);
    const id = created.body.id as string;
    const pending = await call(port, `/api/requests/${id}`);
    assert.equal(pending.body.status, "pending");
    const decided = await call(port, `/api/requests/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "approve", note: "Ship it." }),
    });
    assert.equal(decided.body.decision, "approve");
    assert.equal(decided.body.note, "Ship it.");
    assert.equal(decided.body.status, "decided");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("wait returns when a decision arrives, and times out while pending", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const store = new RequestStore(file);
  const server = createApiServer(store, { mcp: false });
  const port = await listen(server);
  try {
    const created = await call(port, "/api/requests", {
      method: "POST",
      body: JSON.stringify({
        agent: "Email",
        title: "Send this email",
        details: "This email goes to the printer.",
        kind: "approval",
      }),
    });
    const id = created.body.id as string;
    const waiting = call(port, `/api/requests/${id}/wait?timeout=5000`);
    await new Promise((resolve) => setTimeout(resolve, 30));
    await call(port, `/api/requests/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "deny" }),
    });
    const result = await waiting;
    assert.equal(result.body.decision, "deny");

    const slow = await call(port, "/api/requests", {
      method: "POST",
      body: JSON.stringify({
        agent: "Email",
        title: "Another note",
        details: "Nothing is sent yet.",
        kind: "approval",
      }),
    });
    const timed = await call(port, `/api/requests/${slow.body.id as string}/wait?timeout=40`);
    assert.equal(timed.body.status, "pending");
    assert.equal(timed.body.decision, null);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("bearer token is required only when configured, and a webhook is called", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const hits: unknown[] = [];
  const hook = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => {
      hits.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      res.writeHead(204);
      res.end();
    });
  });
  const hookPort = await listen(hook);
  const server = createApiServer(new RequestStore(file), { token: "secret", mcp: false });
  const port = await listen(server);
  try {
    const denied = await call(port, "/api/requests", {
      method: "POST",
      body: JSON.stringify({
        agent: "Notes",
        title: "File the note",
        details: "Today's note is filed.",
        kind: "approval",
      }),
    });
    assert.equal(denied.status, 401);
    const created = await call(
      port,
      "/api/requests",
      {
        method: "POST",
        body: JSON.stringify({
          agent: "Notes",
          title: "File the note",
          details: "Today's note is filed.",
          kind: "approval",
          callbackUrl: `http://127.0.0.1:${hookPort}/hook`,
        }),
      },
      "secret",
    );
    assert.equal(created.status, 201);
    await call(
      port,
      `/api/requests/${created.body.id as string}/decision`,
      { method: "POST", body: JSON.stringify({ decision: "approve" }) },
      "secret",
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal((hits[0] as RequestRecord).decision, "approve");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => hook.close(() => resolve()));
  }
});

async function raw(port: number, path: string, headers: Record<string, string>, method = "GET") {
  return new Promise<{ status: number; allow: string | undefined; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      res.on("end", () =>
        resolve({
          status: res.statusCode ?? 0,
          allow: res.headers["access-control-allow-origin"] as string | undefined,
          body: Buffer.concat(chunks).toString("utf8"),
        }),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

test("without a token, only this machine can reach the server", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const server = createApiServer(new RequestStore(file), { mcp: true });
  const port = await listen(server);
  const host = `127.0.0.1:${port}`;
  try {
    const foreign = await raw(port, "/api/requests", { host, origin: "https://evil.example" });
    assert.equal(foreign.status, 403);
    assert.match(foreign.body, /NODMATE_TOKEN/);
    const preflight = await raw(port, "/api/requests", { host, origin: "https://evil.example" }, "OPTIONS");
    assert.equal(preflight.status, 403);
    const mcp = await raw(port, "/mcp", { host, origin: "https://evil.example" }, "POST");
    assert.equal(mcp.status, 403);
    const rebound = await raw(port, "/api/requests", { host: `evil.example:${port}` });
    assert.equal(rebound.status, 403);
    const desk = await raw(port, "/api/requests", { host, origin: "http://127.0.0.1:5173" });
    assert.equal(desk.status, 200);
    assert.equal(desk.allow, "http://127.0.0.1:5173");
    const named = await raw(port, "/api/requests", { host: `localhost:${port}`, origin: "http://localhost:5173" });
    assert.equal(named.status, 200);
    assert.equal(named.allow, "http://localhost:5173");
    const agent = await raw(port, "/api/requests", { host });
    assert.equal(agent.status, 200);
    assert.equal(agent.allow, "*");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("with a token, other hosts and origins work as before", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const server = createApiServer(new RequestStore(file), { token: "secret", mcp: false });
  const port = await listen(server);
  try {
    const headers = { host: `evil.example:${port}`, origin: "https://desk.example" };
    const denied = await raw(port, "/api/requests", headers);
    assert.equal(denied.status, 401);
    const allowed = await raw(port, "/api/requests", { ...headers, authorization: "Bearer secret" });
    assert.equal(allowed.status, 200);
    assert.equal(allowed.allow, "*");
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("MCP tools post status and wait for a yes", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const store = new RequestStore(file);
  const mcp = createMcpServer({ store });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await mcp.connect(serverTransport);
  const client = new Client({ name: "nodmate-test", version: "1.0.0" });
  await client.connect(clientTransport);
  try {
    const status = await client.callTool({
      name: "post_status",
      arguments: { agent: "Website", title: "Checking the visit page", details: "Reading the current page." },
    });
    const statusBody = JSON.parse(textOf(status)) as { status: string };
    assert.equal(statusBody.status, "recorded");

    const pending = client.callTool({
      name: "request_approval",
      arguments: {
        agent: "Website",
        title: "Publish the visit page",
        details: "The visit page on the public site is updated.",
        timeoutMs: 5000,
      },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    const approval = store.list().find((record) => record.kind === "approval");
    assert.ok(approval);
    store.decide(approval.id, { decision: "approve", note: "Yes" });
    const decided = JSON.parse(textOf(await pending)) as { decision: string; note: string; timedOut: boolean };
    assert.equal(decided.decision, "approve");
    assert.equal(decided.note, "Yes");
    assert.equal(decided.timedOut, false);

    const result = await client.callTool({
      name: "post_result",
      arguments: { agent: "Website", title: "The visit page is updated", details: "It is live." },
    });
    assert.equal(JSON.parse(textOf(result)).status, "recorded");
  } finally {
    await client.close();
    await mcp.close();
  }
});

test("the desk adapter shows a live request and posts the decision after undo closes", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "nodmate-")), "requests.json");
  const server = createApiServer(new RequestStore(file), { mcp: false });
  const port = await listen(server);
  const desk = createLiveAdapter({
    api: `http://127.0.0.1:${port}`,
    pollMs: 0,
    undoMs: 50,
    storage: memory(),
  });
  try {
    await call(port, "/api/requests", {
      method: "POST",
      body: JSON.stringify({
        agent: "LinkedIn",
        title: "Post this to LinkedIn",
        details: "The words go on the LinkedIn page.",
        kind: "approval",
      }),
    });
    await desk.load();
    const snapshot = desk.getState().snapshot;
    assert.equal(snapshot.decisions.length, 1);
    assert.equal(snapshot.agents[0]?.status, "needs_you");
    const id = snapshot.decisions[0]?.id ?? "";
    desk.approve(id);
    assert.equal(desk.getState().snapshot.decisions.length, 0);
    desk.undo();
    assert.equal(desk.getState().snapshot.decisions.length, 1);
    desk.approve(id);
    await new Promise((resolve) => setTimeout(resolve, 120));
    const saved = await call(port, `/api/requests/${id}`);
    assert.equal(saved.body.decision, "approve");
  } finally {
    desk.dispose();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("status and result requests become cards without a decision", () => {
  const now = new Date().toISOString();
  const snapshot = toSnapshot([
    {
      id: "1",
      agent: "Search",
      title: "Waiting for the new address",
      details: "The hosting company has this.",
      kind: "status",
      callbackUrl: null,
      createdAt: now,
      status: "recorded",
      decision: null,
      note: null,
      decidedAt: null,
    },
    {
      id: "2",
      agent: "Notes",
      title: "Today's note is filed",
      details: "The note is in the folder.",
      kind: "result",
      callbackUrl: null,
      createdAt: now,
      status: "recorded",
      decision: null,
      note: null,
      decidedAt: null,
    },
  ]);
  assert.equal(snapshot.decisions.length, 0);
  assert.equal(snapshot.agents.find((agent) => agent.name === "Notes")?.status, "done");
  assert.equal(snapshot.agents.find((agent) => agent.name === "Search")?.status, "working");
});

function textOf(result: unknown): string {
  const content = (result as { content?: Array<{ type?: string; text?: string }> }).content;
  const block = content?.find((item) => item.type === "text" && item.text);
  if (!block?.text) throw new Error("The tool returned no text.");
  return block.text;
}

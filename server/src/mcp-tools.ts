import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { postRequest, waitForDecision, type Remote } from "./remote.ts";
import type { NewRequest, RequestRecord } from "./types.ts";

export interface DeskStore {
  create(input: NewRequest): RequestRecord | Promise<RequestRecord>;
  wait(id: string, timeoutMs: number): Promise<RequestRecord>;
}

type Backend = { store: DeskStore } | { remote: Remote };

export function createMcpServer(backend: Backend): McpServer {
  const mcp = new McpServer({ name: "nodmate", version: "1.0.0" });

  mcp.registerTool(
    "request_approval",
    {
      title: "Request approval",
      description: "Ask the person for a yes or no. Waits until they decide, or until the time runs out.",
      inputSchema: {
        agent: z.string().describe("Name of the agent asking."),
        title: z.string().describe("Short name of the action."),
        details: z.string().describe("Exactly what will happen if they say yes."),
        timeoutMs: z.number().int().positive().optional().describe("How long to wait, in milliseconds."),
        callbackUrl: z.string().optional().describe("Optional http(s) URL called after the decision."),
      },
    },
    async (args) => {
      const timeoutMs = args.timeoutMs ?? 120_000;
      const record = await createAndWait(
        backend,
        {
          agent: args.agent,
          title: args.title,
          details: args.details,
          kind: "approval",
          callbackUrl: args.callbackUrl,
        },
        timeoutMs,
      );
      return jsonText({
        id: record.id,
        status: record.status,
        decision: record.decision,
        note: record.note,
        timedOut: record.status === "pending",
      });
    },
  );

  mcp.registerTool(
    "post_status",
    {
      title: "Post status",
      description: "Tell the desk what the agent is doing now. This does not wait for a decision.",
      inputSchema: {
        agent: z.string(),
        title: z.string(),
        details: z.string(),
      },
    },
    async (args) => {
      const record = await createOnly(backend, { ...args, kind: "status" });
      return jsonText({ id: record.id, status: record.status });
    },
  );

  mcp.registerTool(
    "post_result",
    {
      title: "Post result",
      description: "Tell the desk what the agent finished. This does not wait for a decision.",
      inputSchema: {
        agent: z.string(),
        title: z.string(),
        details: z.string(),
      },
    },
    async (args) => {
      const record = await createOnly(backend, { ...args, kind: "result" });
      return jsonText({ id: record.id, status: record.status });
    },
  );

  return mcp;
}

async function createAndWait(backend: Backend, input: NewRequest, timeoutMs: number): Promise<RequestRecord> {
  if ("store" in backend) {
    const created = await backend.store.create(input);
    return backend.store.wait(created.id, timeoutMs);
  }
  const created = await postRequest(backend.remote, input);
  return waitForDecision(backend.remote, created.id, timeoutMs);
}

async function createOnly(backend: Backend, input: NewRequest): Promise<RequestRecord> {
  if ("store" in backend) return backend.store.create(input);
  return postRequest(backend.remote, input);
}

function jsonText(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}

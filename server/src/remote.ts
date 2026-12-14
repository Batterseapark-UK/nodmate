import type { DecisionName, NewRequest, RequestRecord } from "./types.ts";

export interface Remote {
  api: string;
  token?: string;
}

export async function postRequest(remote: Remote, input: NewRequest): Promise<RequestRecord> {
  const created = await callJson(remote, "/api/requests", {
    method: "POST",
    body: JSON.stringify(input),
  }) as { id: string };
  return getRequest(remote, created.id);
}

export async function getRequest(remote: Remote, id: string): Promise<RequestRecord> {
  return callJson(remote, `/api/requests/${encodeURIComponent(id)}`) as Promise<RequestRecord>;
}

export async function waitForDecision(remote: Remote, id: string, timeoutMs: number): Promise<RequestRecord> {
  return callJson(
    remote,
    `/api/requests/${encodeURIComponent(id)}/wait?timeout=${Math.floor(timeoutMs)}`,
  ) as Promise<RequestRecord>;
}

export async function postDecision(
  remote: Remote,
  id: string,
  decision: DecisionName,
  note?: string,
): Promise<RequestRecord> {
  return callJson(remote, `/api/requests/${encodeURIComponent(id)}/decision`, {
    method: "POST",
    body: JSON.stringify({ decision, note }),
  }) as Promise<RequestRecord>;
}

async function callJson(remote: Remote, path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(init.headers);
  headers.set("content-type", "application/json");
  if (remote.token) headers.set("authorization", `Bearer ${remote.token}`);
  const response = await fetch(join(remote.api, path), { ...init, headers });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(body.error ?? `The desk returned ${response.status}.`);
  return body;
}

function join(api: string, path: string): string {
  return `${api.replace(/\/$/, "")}${path}`;
}

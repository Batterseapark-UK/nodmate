import type { DecisionInput, NewRequest, RequestKind } from "./types.ts";
import { DECISIONS, KINDS } from "./types.ts";

export function parseNewRequest(body: unknown): NewRequest {
  const record = asRecord(body);
  const agent = requiredText(record, "agent");
  const title = requiredText(record, "title");
  const details = requiredText(record, "details");
  const kind = requiredText(record, "kind");
  if (!KINDS.includes(kind as RequestKind)) {
    throw new ParseError("kind must be approval, status, or result.");
  }
  const callbackUrl = optionalText(record, "callbackUrl");
  if (callbackUrl && !isHttpUrl(callbackUrl)) {
    throw new ParseError("callbackUrl must be an http or https URL.");
  }
  return {
    agent,
    title,
    details,
    kind: kind as RequestKind,
    callbackUrl: callbackUrl ?? null,
  };
}

export function parseDecision(body: unknown): DecisionInput {
  const record = asRecord(body);
  const decision = requiredText(record, "decision");
  if (!DECISIONS.includes(decision as DecisionInput["decision"])) {
    throw new ParseError("decision must be approve or deny.");
  }
  const note = optionalText(record, "note");
  return { decision: decision as DecisionInput["decision"], note: note ?? null };
}

export class ParseError extends Error {}

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ParseError("Send a JSON object.");
  }
  return body as Record<string, unknown>;
}

function requiredText(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.trim() === "") {
    throw new ParseError(`${key} is required.`);
  }
  return value.trim();
}

function optionalText(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  if (value == null || value === "") return undefined;
  if (typeof value !== "string") throw new ParseError(`${key} must be text.`);
  return value.trim();
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

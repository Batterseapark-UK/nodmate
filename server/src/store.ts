import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { DecisionInput, NewRequest, RequestRecord } from "./types.ts";

const MAX_WAIT_MS = 600_000;

export class RequestStore {
  private records: RequestRecord[] = [];
  private readonly waiters = new Map<string, Set<(record: RequestRecord) => void>>();

  constructor(private readonly file: string) {
    this.load();
  }

  list(): RequestRecord[] {
    return this.records.map((record) => ({ ...record }));
  }

  get(id: string): RequestRecord | undefined {
    const found = this.records.find((record) => record.id === id);
    return found ? { ...found } : undefined;
  }

  create(input: NewRequest, now = new Date()): RequestRecord {
    const record: RequestRecord = {
      id: crypto.randomUUID(),
      agent: input.agent,
      title: input.title,
      details: input.details,
      kind: input.kind,
      callbackUrl: input.callbackUrl ?? null,
      createdAt: now.toISOString(),
      status: input.kind === "approval" ? "pending" : "recorded",
      decision: null,
      note: null,
      decidedAt: null,
    };
    this.records.unshift(record);
    this.flush();
    this.notify(record.id);
    return { ...record };
  }

  decide(id: string, input: DecisionInput, now = new Date()): RequestRecord {
    const record = this.records.find((item) => item.id === id);
    if (!record) throw new StoreError(404, "No request with that id.");
    if (record.kind !== "approval") throw new StoreError(409, "This request does not need a decision.");
    if (record.status !== "pending") throw new StoreError(409, "This request is already decided.");
    record.status = "decided";
    record.decision = input.decision;
    record.note = input.note?.trim() ? input.note.trim() : null;
    record.decidedAt = now.toISOString();
    this.flush();
    this.notify(id);
    return { ...record };
  }

  wait(id: string, timeoutMs: number): Promise<RequestRecord> {
    const current = this.get(id);
    if (!current) return Promise.reject(new StoreError(404, "No request with that id."));
    if (current.status !== "pending") return Promise.resolve(current);
    const limit = clampWait(timeoutMs);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        cleanup();
        resolve(this.get(id) ?? current);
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

  private notify(id: string) {
    const record = this.get(id);
    const set = this.waiters.get(id);
    if (!record || !set) return;
    for (const waiter of set) waiter(record);
    this.waiters.delete(id);
  }

  private load() {
    try {
      const text = readFileSync(this.file, "utf8");
      const parsed = JSON.parse(text) as { requests?: RequestRecord[] };
      this.records = Array.isArray(parsed.requests) ? parsed.requests : [];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") this.records = [];
    }
  }

  private flush() {
    mkdirSync(dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    writeFileSync(temporary, JSON.stringify({ requests: this.records }, null, 2));
    renameSync(temporary, this.file);
  }
}

export class StoreError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function clampWait(timeoutMs: number): number {
  if (!Number.isFinite(timeoutMs) || timeoutMs < 0) return 30_000;
  return Math.min(Math.floor(timeoutMs), MAX_WAIT_MS);
}

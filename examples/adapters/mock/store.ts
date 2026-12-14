import brand from "../../../brand.json" with { type: "json" };
import type { DeskSnapshot, Locale } from "../../../protocol/types.ts";
import { applyAction, project, toCommitEvent, type Action, type CommitEvent } from "./logic.ts";
import type { LocalText, StoredDesk } from "./model.ts";
import { createSeed } from "./seed.ts";

export const STORAGE_KEY = `${brand.packageName}.v1`;
export const UNDO_MS = 15_000;

export interface UndoNotice {
  notice: string;
  expiresAt: number;
  remainingMs: number;
}

export interface DeskView {
  locale: Locale;
  bigText: boolean;
  memoryOnly: boolean;
  undo: UndoNotice | null;
  snapshot: DeskSnapshot;
}

interface Pending {
  expiresAt: number;
  next: StoredDesk;
  notice: LocalText;
  action: Action;
}

interface BlobShape {
  version: 1;
  committed: StoredDesk;
  pending: Pending | null;
  locale: Locale;
  bigText: boolean;
}

export interface MockAdapterOptions {
  storage?: Storage;
  now?: () => number;
  undoMs?: number;
  baseUrl?: string;
  /** Called when the undo window closes and the choice is final. */
  onCommit?: (event: CommitEvent) => void;
}

export interface NodmateClient {
  subscribe(listener: () => void): () => void;
  getState(): DeskView;
  setLocale(locale: Locale): void;
  setBigText(on: boolean): void;
  approve(decisionId: string): void;
  reject(decisionId: string): void;
  edit(decisionId: string, draft: string): void;
  ask(decisionId: string, instruction: string): void;
  instruct(agentId: string, instruction: string): void;
  undo(): void;
  reset(): void;
  dispose(): void;
  /** Test helper. Closes the undo window now. */
  commitNow(): void;
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function uid(): string {
  return crypto.randomUUID();
}

export function createMockAdapter(options: MockAdapterOptions = {}): NodmateClient {
  const now = options.now ?? (() => Date.now());
  const undoMs = options.undoMs ?? UNDO_MS;
  const baseUrl = options.baseUrl ?? "/desk/";
  const onCommit = options.onCommit;

  let memoryOnly = false;
  let storage: Storage;
  if (options.storage) {
    storage = options.storage;
  } else {
    try {
      const probe = `${STORAGE_KEY}.probe`;
      localStorage.setItem(probe, "1");
      localStorage.removeItem(probe);
      storage = localStorage;
    } catch {
      storage = memoryStorage();
      memoryOnly = true;
    }
  }

  let committed = createSeed();
  let pending: Pending | null = null;
  let locale: Locale = "en";
  let bigText = false;
  let cached: DeskView | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<() => void>();

  load();

  const tick = setInterval(() => emit(), 30_000);

  function load() {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const blob = JSON.parse(raw) as Partial<BlobShape>;
      if (blob.version !== 1 || !blob.committed?.agents || !blob.committed.decisions) return;
      committed = blob.committed;
      locale = blob.locale === "es" ? "es" : "en";
      bigText = Boolean(blob.bigText);
      if (blob.pending && blob.pending.expiresAt > now()) {
        pending = blob.pending;
        arm(blob.pending.expiresAt - now());
      } else if (blob.pending) {
        const event = toCommitEvent(blob.pending.action, blob.pending.next, locale);
        committed = blob.pending.next;
        pending = null;
        if (event) onCommit?.(event);
        persist();
      }
    } catch {
      memoryOnly = true;
    }
  }

  function persist() {
    const blob: BlobShape = { version: 1, committed, pending, locale, bigText };
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(blob));
    } catch {
      memoryOnly = true;
    }
  }

  function emit() {
    cached = null;
    for (const listener of listeners) listener();
  }

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function arm(ms: number) {
    clearTimer();
    timer = setTimeout(() => finalize(true), Math.max(0, ms));
  }

  function finalize(notify: boolean) {
    if (!pending) return;
    const event = toCommitEvent(pending.action, pending.next, locale);
    committed = pending.next;
    pending = null;
    clearTimer();
    persist();
    if (event) onCommit?.(event);
    if (notify) emit();
  }

  function visible(): StoredDesk {
    return pending?.next ?? committed;
  }

  function stage(action: Action) {
    finalize(false);
    const current = committed;
    let nextAction = action;
    if (action.type !== "instruct" && !action.agentId) {
      const decision = current.decisions.find((item) => item.id === action.decisionId);
      if (decision) nextAction = { ...action, agentId: decision.agentId };
    }
    const result = applyAction(current, nextAction);
    if (!result.changed) return;
    pending = {
      expiresAt: now() + undoMs,
      next: result.desk,
      notice: result.notice,
      action: nextAction,
    };
    persist();
    arm(undoMs);
    emit();
  }

  function view(): DeskView {
    if (cached) return cached;
    const at = now();
    cached = {
      locale,
      bigText,
      memoryOnly,
      undo: pending
        ? {
            notice: pending.notice[locale],
            expiresAt: pending.expiresAt,
            remainingMs: Math.max(0, pending.expiresAt - at),
          }
        : null,
      snapshot: project(visible(), locale, at, baseUrl),
    };
    return cached;
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: view,
    setLocale(next) {
      locale = next;
      persist();
      emit();
    },
    setBigText(on) {
      bigText = on;
      persist();
      emit();
    },
    approve(decisionId) {
      stage({ type: "approve", id: uid(), at: new Date(now()).toISOString(), decisionId });
    },
    reject(decisionId) {
      stage({ type: "reject", id: uid(), at: new Date(now()).toISOString(), decisionId });
    },
    edit(decisionId, draft) {
      stage({ type: "edit", id: uid(), at: new Date(now()).toISOString(), decisionId, draft });
    },
    ask(decisionId, instruction) {
      stage({ type: "ask", id: uid(), at: new Date(now()).toISOString(), decisionId, instruction });
    },
    instruct(agentId, instruction) {
      stage({ type: "instruct", id: uid(), at: new Date(now()).toISOString(), agentId, instruction });
    },
    undo() {
      if (!pending) return;
      pending = null;
      clearTimer();
      persist();
      emit();
    },
    reset() {
      pending = null;
      clearTimer();
      committed = createSeed();
      persist();
      emit();
    },
    dispose() {
      clearTimer();
      clearInterval(tick);
    },
    commitNow() {
      finalize(true);
    },
  };
}

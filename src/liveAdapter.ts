import brand from "../brand.json" with { type: "json" };
import type { Locale } from "../protocol/types.ts";
import type { RequestRecord } from "../server/src/types.ts";
import type { DeskView, NodmateClient } from "../examples/adapters/mock/store.ts";
import { UNDO_MS } from "../examples/adapters/mock/store.ts";
import { toSnapshot } from "./liveSnapshot.ts";

const SETTINGS_KEY = `${brand.packageName}.live.v1`;

interface Settings {
  locale: Locale;
  bigText: boolean;
}

interface Staged {
  expiresAt: number;
  requestId: string;
  decision: "approve" | "deny";
  note?: string;
  notice: string;
}

export interface LiveAdapterOptions {
  api: string;
  token?: string;
  storage?: Storage;
  pollMs?: number;
  undoMs?: number;
  now?: () => number;
}

export function createLiveAdapter(options: LiveAdapterOptions): NodmateClient & { load(): Promise<void> } {
  const api = options.api.replace(/\/$/, "");
  const now = options.now ?? (() => Date.now());
  const undoMs = options.undoMs ?? UNDO_MS;
  const pollMs = options.pollMs ?? 2000;
  const storage = options.storage ?? browserStorage();

  let records: RequestRecord[] = [];
  let settings = readSettings(storage);
  let staged: Staged | null = null;
  let cached: DeskView | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let poll: ReturnType<typeof setInterval> | null = null;
  const listeners = new Set<() => void>();

  function emit() {
    cached = null;
    for (const listener of listeners) listener();
  }

  function visible(): RequestRecord[] {
    if (!staged) return records;
    return records.map((record) =>
      record.id === staged?.requestId
        ? {
            ...record,
            status: "decided",
            decision: staged.decision,
            note: staged.note ?? null,
            decidedAt: new Date(now()).toISOString(),
          }
        : record,
    );
  }

  function view(): DeskView {
    if (cached) return cached;
    cached = {
      locale: settings.locale,
      bigText: settings.bigText,
      memoryOnly: false,
      undo: staged
        ? { notice: staged.notice, expiresAt: staged.expiresAt, remainingMs: Math.max(0, staged.expiresAt - now()) }
        : null,
      snapshot: toSnapshot(visible()),
    };
    return cached;
  }

  async function load() {
    const response = await fetch(`${api}/api/requests`, { headers: authHeaders(options.token) });
    if (!response.ok) return;
    const body = (await response.json()) as { requests?: RequestRecord[] };
    records = Array.isArray(body.requests) ? body.requests : [];
    if (staged && records.some((record) => record.id === staged?.requestId && record.status === "decided")) {
      staged = null;
      clearTimer();
    }
    emit();
  }

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  async function postDecision(requestId: string, decision: "approve" | "deny", note?: string) {
    const response = await fetch(`${api}/api/requests/${encodeURIComponent(requestId)}/decision`, {
      method: "POST",
      headers: { ...authHeaders(options.token), "content-type": "application/json" },
      body: JSON.stringify({ decision, note }),
    });
    if (!response.ok) throw new Error("The decision was not saved.");
  }

  function arm(ms: number) {
    clearTimer();
    timer = setTimeout(() => {
      void finalize();
    }, Math.max(0, ms));
  }

  async function finalize() {
    if (!staged) return;
    const current = staged;
    staged = null;
    clearTimer();
    try {
      await postDecision(current.requestId, current.decision, current.note);
      await load();
    } catch {
      if (!staged) {
        staged = current;
        arm(undoMs);
      }
      emit();
    }
  }

  function stage(requestId: string, decision: "approve" | "deny", note: string | undefined, notice: string) {
    const previous = staged;
    staged = { expiresAt: now() + undoMs, requestId, decision, note, notice };
    persist(storage, settings);
    arm(undoMs);
    emit();
    if (previous) void commit(previous);
  }

  async function commit(current: Staged) {
    try {
      await postDecision(current.requestId, current.decision, current.note);
      await load();
    } catch {
      emit();
    }
  }

  const client: NodmateClient & { load(): Promise<void> } = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getState: view,
    setLocale(locale) {
      settings = { ...settings, locale };
      persist(storage, settings);
      emit();
    },
    setBigText(bigText) {
      settings = { ...settings, bigText };
      persist(storage, settings);
      emit();
    },
    approve(decisionId) {
      stage(decisionId, "approve", undefined, "You said yes. Undo if this is not what you want.");
    },
    reject(decisionId) {
      stage(decisionId, "deny", undefined, "You said no. Undo if this is not what you want.");
    },
    edit(decisionId, draft) {
      stage(decisionId, "approve", draft, "You said yes to your edited words. Undo if this is not what you want.");
    },
    ask(decisionId, instruction) {
      stage(decisionId, "deny", instruction, "You asked for a change. Undo if this is not what you want.");
    },
    instruct() {
      // A live agent receives notes on the yes or no. There is no separate steer call.
    },
    undo() {
      if (!staged) return;
      staged = null;
      clearTimer();
      emit();
    },
    reset() {
      // Live requests stay on the server. Reset does not delete them.
    },
    dispose() {
      clearTimer();
      if (poll) clearInterval(poll);
    },
    commitNow() {
      void finalize();
    },
    load,
  };

  void load();
  if (pollMs > 0) poll = setInterval(() => void load(), pollMs);
  return client;
}

function authHeaders(token?: string): Record<string, string> {
  return token ? { authorization: `Bearer ${token}` } : {};
}

function readSettings(storage: Storage): Settings {
  try {
    const parsed = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "") as Partial<Settings>;
    return { locale: parsed.locale === "es" ? "es" : "en", bigText: Boolean(parsed.bigText) };
  } catch {
    return { locale: "en", bigText: false };
  }
}

function persist(storage: Storage, settings: Settings) {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // The desk still works for this visit.
  }
}

function browserStorage(): Storage {
  try {
    const probe = `${SETTINGS_KEY}.probe`;
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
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
}

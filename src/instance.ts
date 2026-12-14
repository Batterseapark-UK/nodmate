import { useSyncExternalStore } from "react";
import { createMockAdapter, type NodmateClient } from "../examples/adapters/mock/store.ts";
import { resolveApi, writeConnection } from "./connection.ts";
import { createLiveAdapter } from "./liveAdapter.ts";

function envApi(): string {
  return typeof import.meta.env.VITE_NODMATE_API === "string" ? import.meta.env.VITE_NODMATE_API.trim() : "";
}

function envToken(): string {
  return typeof import.meta.env.VITE_NODMATE_TOKEN === "string" ? import.meta.env.VITE_NODMATE_TOKEN : "";
}

function makeClient(): NodmateClient {
  const choice = resolveApi(envApi(), envToken());
  if (!choice) return createMockAdapter({ baseUrl: import.meta.env.BASE_URL });
  return createLiveAdapter({ api: choice.api, token: choice.token });
}

const listeners = new Set<() => void>();
let inner = makeClient();
let innerUnsub = inner.subscribe(() => {
  for (const listener of listeners) listener();
});

function swap(next: NodmateClient) {
  const previous = inner.getState();
  innerUnsub();
  inner.dispose();
  inner = next;
  inner.setLocale(previous.locale);
  inner.setBigText(previous.bigText);
  innerUnsub = inner.subscribe(() => {
    for (const listener of listeners) listener();
  });
  for (const listener of listeners) listener();
}

export const desk: NodmateClient = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getState() {
    return inner.getState();
  },
  setLocale(locale) {
    inner.setLocale(locale);
  },
  setBigText(on) {
    inner.setBigText(on);
  },
  approve(id) {
    inner.approve(id);
  },
  reject(id) {
    inner.reject(id);
  },
  edit(id, draft) {
    inner.edit(id, draft);
  },
  ask(id, instruction) {
    inner.ask(id, instruction);
  },
  instruct(agentId, instruction) {
    inner.instruct(agentId, instruction);
  },
  undo() {
    inner.undo();
  },
  reset() {
    inner.reset();
  },
  dispose() {
    inner.dispose();
  },
  commitNow() {
    inner.commitNow();
  },
};

export function connectServer(api: string, token: string) {
  const trimmed = api.trim();
  if (!trimmed) {
    useSampleData();
    return;
  }
  writeConnection({ api: trimmed, token: token.trim(), sample: false });
  swap(createLiveAdapter({ api: trimmed, token: token.trim() || undefined }));
}

export function useSampleData() {
  writeConnection({ api: "", token: "", sample: true });
  swap(createMockAdapter({ baseUrl: import.meta.env.BASE_URL }));
}

export function connectionDraft(): { api: string; token: string } {
  const saved = resolveApi(envApi(), envToken());
  return { api: saved?.api ?? "", token: saved?.token ?? "" };
}

export function useDesk() {
  return useSyncExternalStore(desk.subscribe, desk.getState, desk.getState);
}

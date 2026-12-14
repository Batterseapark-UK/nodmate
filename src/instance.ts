import { useSyncExternalStore } from "react";
import { createMockAdapter } from "../examples/adapters/mock/store.ts";
import { createLiveAdapter } from "./liveAdapter.ts";

const api = typeof import.meta.env.VITE_NODMATE_API === "string" ? import.meta.env.VITE_NODMATE_API.trim() : "";
const token = typeof import.meta.env.VITE_NODMATE_TOKEN === "string" ? import.meta.env.VITE_NODMATE_TOKEN : "";

export const desk = api
  ? createLiveAdapter({ api, token: token || undefined })
  : createMockAdapter({
      baseUrl: import.meta.env.BASE_URL,
    });

export function useDesk() {
  return useSyncExternalStore(desk.subscribe, desk.getState, desk.getState);
}

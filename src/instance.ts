import { useSyncExternalStore } from "react";
import { createMockAdapter } from "../examples/adapters/mock/store.ts";

export const desk = createMockAdapter({
  baseUrl: import.meta.env.BASE_URL,
});

export function useDesk() {
  return useSyncExternalStore(desk.subscribe, desk.getState, desk.getState);
}

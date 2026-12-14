import { useEffect, useState } from "react";

export type RouteName = "desk" | "inbox" | "today" | "activity";

export interface RouteState {
  name: RouteName;
  decisionId?: string;
  agentId?: string;
}

export function parseHash(hash: string): RouteState {
  const raw = (hash || "#/").replace(/^#/, "");
  const [pathPart, queryPart] = raw.split("?");
  const params = new URLSearchParams(queryPart ?? "");
  const agent = params.get("agent");
  const agentId = agent || undefined;
  const parts = (pathPart ?? "").split("/").filter(Boolean);
  const head = parts[0];
  if (head === "inbox") return { name: "inbox", decisionId: parts[1], agentId };
  if (head === "today") return { name: "today", agentId };
  if (head === "activity") return { name: "activity", agentId };
  return { name: "desk", agentId };
}

export function toHash(name: RouteName, agentId?: string, decisionId?: string): string {
  let path = "#/";
  if (name === "inbox") path = decisionId ? `#/inbox/${decisionId}` : "#/inbox";
  else if (name === "today") path = "#/today";
  else if (name === "activity") path = "#/activity";
  if (agentId) path += `?agent=${encodeURIComponent(agentId)}`;
  return path;
}

export function useRoute(): RouteState {
  const [route, setRoute] = useState<RouteState>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export function go(hash: string) {
  if (window.location.hash === hash) return;
  window.location.hash = hash;
}

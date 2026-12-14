import type { NodmateDesk } from "./desk.ts";

export interface Env {
  DESK: DurableObjectNamespace<NodmateDesk>;
  NODMATE_TOKEN?: string;
}

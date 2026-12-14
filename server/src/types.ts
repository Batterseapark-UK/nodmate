export const KINDS = ["approval", "status", "result"] as const;
export type RequestKind = (typeof KINDS)[number];

export const DECISIONS = ["approve", "deny"] as const;
export type DecisionName = (typeof DECISIONS)[number];

export interface RequestRecord {
  id: string;
  agent: string;
  title: string;
  details: string;
  kind: RequestKind;
  callbackUrl: string | null;
  createdAt: string;
  status: "pending" | "decided" | "recorded";
  decision: DecisionName | null;
  note: string | null;
  decidedAt: string | null;
}

export interface NewRequest {
  agent: string;
  title: string;
  details: string;
  kind: RequestKind;
  callbackUrl?: string | null;
}

export interface DecisionInput {
  decision: DecisionName;
  note?: string | null;
}

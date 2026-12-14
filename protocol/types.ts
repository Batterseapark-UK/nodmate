/**
 * Wire types for the desk protocol. The product name is in brand.json.
 * See PROTOCOL.md and nodmate.schema.json.
 */

export type Locale = "en" | "es";

export const AGENT_STATUSES = [
  "needs_you",
  "working",
  "waiting",
  "stuck",
  "quiet",
  "done",
] as const;

export type AgentStatusName = (typeof AGENT_STATUSES)[number];

export interface AgentGoal {
  statement: string;
  target: string;
  /** Calendar date, YYYY-MM-DD. */
  due: string;
}

export interface WaitingOn {
  who: string;
  what: string;
}

/** What an agent is doing, what it needs from the person, and what it finished. */
export interface AgentStatus {
  id: string;
  name: string;
  goal: AgentGoal;
  status: AgentStatusName;
  doing: string;
  needs: string;
  finished: string;
  /** 0 to 1. */
  progress: number;
  /** ISO 8601 date-time. */
  updatedAt: string;
  waitingOn: WaitingOn | null;
}

export type DecisionPreview =
  | { type: "text"; label: string; body: string }
  | { type: "diff"; label: string; removed: string; added: string }
  | { type: "image"; label: string; src: string; alt: string; caption: string };

/** A yes or no the person has to give before the agent acts. */
export interface DecisionRequest {
  id: string;
  agentId: string;
  title: string;
  /** Exactly what will happen if the person says yes. */
  happensIfYes: string;
  yesLabel: string;
  noLabel: string;
  preview: DecisionPreview;
  createdAt: string;
}

export type DecisionOutcome = "approved" | "rejected" | "edited" | "asked";

/** The person's choice, sent after the undo window closes. */
export interface DecisionResult {
  id: string;
  decisionId: string;
  agentId: string;
  outcome: DecisionOutcome;
  /** When the person chose, ISO 8601. */
  at: string;
  summary: string;
  /** Final words when the person edited the draft before saying yes. */
  draft?: string;
  /** Note sent when the person asks the agent to change the draft. */
  instruction?: string;
}

export interface ActivityEvent {
  id: string;
  agentId: string;
  at: string;
  summary: string;
  detail?: string;
}

export interface DeskSnapshot {
  agents: AgentStatus[];
  decisions: DecisionRequest[];
  activity: ActivityEvent[];
}

export interface InstructionInput {
  id: string;
  agentId: string;
  instruction: string;
  at: string;
  summary: string;
}

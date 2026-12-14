import type { AgentStatusName, Locale } from "../../../protocol/types.ts";

export interface LocalText {
  en: string;
  es: string;
}

export type TextValue = LocalText | { text: string };

export type TimeStamp = { offsetMinutes: number } | { iso: string };

export interface StoredGoal {
  statement: LocalText;
  target: LocalText;
  due: string;
}

export interface StoredWaiting {
  who: LocalText;
  what: LocalText;
}

export interface StoredAgent {
  id: string;
  name: LocalText;
  goal: StoredGoal;
  status: AgentStatusName;
  doing: TextValue;
  needs: TextValue;
  finished: TextValue;
  progress: number;
  updatedAt: TimeStamp;
  waitingOn: StoredWaiting | null;
}

export type StoredPreview =
  | { type: "text"; label: LocalText; body: LocalText }
  | { type: "diff"; label: LocalText; removed: LocalText; added: LocalText }
  | { type: "image"; label: LocalText; src: LocalText; alt: LocalText; caption: LocalText };

export interface StoredDecision {
  id: string;
  agentId: string;
  title: LocalText;
  happensIfYes: LocalText;
  yesLabel: LocalText;
  noLabel: LocalText;
  preview: StoredPreview;
  createdAt: TimeStamp;
  doneSummary: LocalText;
  revising: LocalText;
  undoYes: LocalText;
  undoEdit: LocalText;
  undoNo: LocalText;
  undoAsk: LocalText;
  approvedActivity: LocalText;
  editedActivity: LocalText;
  rejectedActivity: LocalText;
}

export interface StoredActivity {
  id: string;
  agentId: string;
  at: TimeStamp;
  summary: TextValue;
  detail?: TextValue;
}

export interface StoredDesk {
  agents: StoredAgent[];
  decisions: StoredDecision[];
  activity: StoredActivity[];
}

export function isUserText(value: TextValue): value is { text: string } {
  return "text" in value;
}

export function resolveText(value: TextValue, locale: Locale): string {
  return isUserText(value) ? value.text : value[locale];
}

export function resolveTime(stamp: TimeStamp, now: number): string {
  if ("iso" in stamp) return stamp.iso;
  return new Date(now + stamp.offsetMinutes * 60_000).toISOString();
}

export const NOTHING_DOING: LocalText = {
  en: "Nothing in progress",
  es: "Nada en curso",
};

export const NOTHING_NEEDS: LocalText = {
  en: "Nothing right now",
  es: "Nada por ahora",
};

export function lt(en: string, es: string): LocalText {
  return { en, es };
}

export function ago(minutes: number): TimeStamp {
  return { offsetMinutes: -minutes };
}

import type {
  ActivityEvent,
  AgentStatus,
  DecisionPreview,
  DecisionRequest,
  DecisionResult,
  DeskSnapshot,
  InstructionInput,
  Locale,
} from "../../../protocol/types.ts";
import {
  NOTHING_DOING,
  NOTHING_NEEDS,
  type LocalText,
  type StoredDesk,
  type StoredPreview,
  resolveText,
  resolveTime,
} from "./model.ts";

export type Action =
  | { type: "approve"; id: string; at: string; decisionId: string; agentId?: string }
  | { type: "reject"; id: string; at: string; decisionId: string; agentId?: string }
  | { type: "edit"; id: string; at: string; decisionId: string; agentId?: string; draft: string }
  | { type: "ask"; id: string; at: string; decisionId: string; agentId?: string; instruction: string }
  | { type: "instruct"; id: string; at: string; agentId: string; instruction: string };

export type CommitEvent =
  | { type: "result"; result: DecisionResult }
  | { type: "instruction"; instruction: InstructionInput };

export function applyAction(
  desk: StoredDesk,
  action: Action,
): { desk: StoredDesk; notice: LocalText; changed: boolean } {
  if (action.type === "instruct") {
    const agent = desk.agents.find((item) => item.id === action.agentId);
    const text = action.instruction.trim();
    if (!agent || !text) {
      return {
        desk,
        changed: false,
        notice: { en: "Write a short instruction first.", es: "Escriba primero una instrucción breve." },
      };
    }
    const hasDecision = desk.decisions.some((item) => item.agentId === agent.id);
    const summary: LocalText = {
      en: `You told ${agent.name.en}: ${text}`,
      es: `Le dijo a ${agent.name.es}: ${text}`,
    };
    return {
      changed: true,
      notice: {
        en: `${agent.name.en} has your instruction.`,
        es: `${agent.name.es} tiene su instrucción.`,
      },
      desk: {
        ...desk,
        agents: desk.agents.map((item) =>
          item.id === agent.id
            ? {
                ...item,
                status: hasDecision ? item.status : "working",
                doing: { text },
                needs: hasDecision ? item.needs : NOTHING_NEEDS,
                updatedAt: { iso: action.at },
              }
            : item,
        ),
        activity: [
          { id: action.id, agentId: agent.id, at: { iso: action.at }, summary },
          ...desk.activity,
        ],
      },
    };
  }

  const decision = desk.decisions.find((item) => item.id === action.decisionId);
  if (!decision) {
    return {
      desk,
      changed: false,
      notice: { en: "That decision is already done.", es: "Esa decisión ya está hecha." },
    };
  }

  if (action.type === "edit" && !action.draft.trim()) {
    return {
      desk,
      changed: false,
      notice: { en: "Write the new words first.", es: "Escriba primero las nuevas palabras." },
    };
  }
  if (action.type === "ask" && !action.instruction.trim()) {
    return {
      desk,
      changed: false,
      notice: { en: "Write a short instruction first.", es: "Escriba primero una instrucción breve." },
    };
  }

  const agent = desk.agents.find((item) => item.id === decision.agentId);
  let notice = decision.undoYes;
  let summary: LocalText = decision.approvedActivity;
  let detail: { text: string } | undefined;

  const agents = desk.agents.map((item) => {
    if (item.id !== decision.agentId) return item;
    if (action.type === "approve" || action.type === "edit") {
      notice = action.type === "edit" ? decision.undoEdit : decision.undoYes;
      summary = action.type === "edit" ? decision.editedActivity : decision.approvedActivity;
      if (action.type === "edit") detail = { text: action.draft.trim() };
      return {
        ...item,
        status: "done" as const,
        progress: 1,
        doing: NOTHING_DOING,
        needs: NOTHING_NEEDS,
        finished: decision.doneSummary,
        waitingOn: null,
        updatedAt: { iso: action.at },
      };
    }
    if (action.type === "reject") {
      notice = decision.undoNo;
      summary = decision.rejectedActivity;
      return {
        ...item,
        status: "working" as const,
        doing: decision.revising,
        needs: NOTHING_NEEDS,
        waitingOn: null,
        updatedAt: { iso: action.at },
      };
    }
    const instruction = action.instruction.trim();
    notice = decision.undoAsk;
    summary = {
      en: `You asked ${agent?.name.en ?? "the agent"} to change it: ${instruction}`,
      es: `Le pidió a ${agent?.name.es ?? "el agente"} que lo cambie: ${instruction}`,
    };
    return {
      ...item,
      status: "working" as const,
      doing: { text: instruction },
      needs: NOTHING_NEEDS,
      waitingOn: null,
      updatedAt: { iso: action.at },
    };
  });

  return {
    changed: true,
    notice,
    desk: {
      ...desk,
      agents,
      decisions: desk.decisions.filter((item) => item.id !== decision.id),
      activity: [
        {
          id: action.id,
          agentId: decision.agentId,
          at: { iso: action.at },
          summary,
          ...(detail ? { detail } : {}),
        },
        ...desk.activity,
      ],
    },
  };
}

export function toCommitEvent(action: Action, next: StoredDesk, locale: Locale): CommitEvent | null {
  const activity = next.activity.find((item) => item.id === action.id);
  const summary = activity ? resolveText(activity.summary, locale) : "";
  if (action.type === "instruct") {
    return {
      type: "instruction",
      instruction: {
        id: action.id,
        agentId: action.agentId,
        instruction: action.instruction.trim(),
        at: action.at,
        summary,
      },
    };
  }
  if (!action.decisionId || !action.agentId) return null;
  const outcome =
    action.type === "approve"
      ? "approved"
      : action.type === "reject"
        ? "rejected"
        : action.type === "edit"
          ? "edited"
          : "asked";
  const result: DecisionResult = {
    id: action.id,
    decisionId: action.decisionId,
    agentId: action.agentId,
    outcome,
    at: action.at,
    summary,
  };
  if (action.type === "edit") result.draft = action.draft.trim();
  if (action.type === "ask") result.instruction = action.instruction.trim();
  return { type: "result", result };
}

function withBase(src: string, baseUrl: string): string {
  if (/^(https?:|data:|blob:)/.test(src)) return src;
  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return base + src.replace(/^\//, "");
}

function projectPreview(preview: StoredPreview, locale: Locale, baseUrl: string): DecisionPreview {
  if (preview.type === "text") {
    return { type: "text", label: resolveText(preview.label, locale), body: resolveText(preview.body, locale) };
  }
  if (preview.type === "diff") {
    return {
      type: "diff",
      label: resolveText(preview.label, locale),
      removed: resolveText(preview.removed, locale),
      added: resolveText(preview.added, locale),
    };
  }
  return {
    type: "image",
    label: resolveText(preview.label, locale),
    src: withBase(resolveText(preview.src, locale), baseUrl),
    alt: resolveText(preview.alt, locale),
    caption: resolveText(preview.caption, locale),
  };
}

export function project(desk: StoredDesk, locale: Locale, now: number, baseUrl: string): DeskSnapshot {
  const needy = new Set(desk.decisions.map((item) => item.agentId));
  const agents: AgentStatus[] = desk.agents.map((agent) => ({
    id: agent.id,
    name: resolveText(agent.name, locale),
    goal: {
      statement: resolveText(agent.goal.statement, locale),
      target: resolveText(agent.goal.target, locale),
      due: agent.goal.due,
    },
    status: needy.has(agent.id) ? "needs_you" : agent.status,
    doing: resolveText(agent.doing, locale),
    needs: resolveText(agent.needs, locale),
    finished: resolveText(agent.finished, locale),
    progress: agent.progress,
    updatedAt: resolveTime(agent.updatedAt, now),
    waitingOn: agent.waitingOn
      ? {
          who: resolveText(agent.waitingOn.who, locale),
          what: resolveText(agent.waitingOn.what, locale),
        }
      : null,
  }));

  const decisions: DecisionRequest[] = desk.decisions
    .map((decision) => ({
      id: decision.id,
      agentId: decision.agentId,
      title: resolveText(decision.title, locale),
      happensIfYes: resolveText(decision.happensIfYes, locale),
      yesLabel: resolveText(decision.yesLabel, locale),
      noLabel: resolveText(decision.noLabel, locale),
      preview: projectPreview(decision.preview, locale, baseUrl),
      createdAt: resolveTime(decision.createdAt, now),
    }))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  const activity: ActivityEvent[] = desk.activity
    .map((event) => {
      const item: ActivityEvent = {
        id: event.id,
        agentId: event.agentId,
        at: resolveTime(event.at, now),
        summary: resolveText(event.summary, locale),
      };
      if (event.detail) item.detail = resolveText(event.detail, locale);
      return item;
    })
    .sort((a, b) => (a.at < b.at ? 1 : -1));

  return { agents, decisions, activity };
}

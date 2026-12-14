import type { ActivityEvent, AgentStatus, AgentStatusName, DecisionRequest, DeskSnapshot } from "../protocol/types.ts";
import type { RequestRecord } from "../server/src/types.ts";

export function toSnapshot(records: RequestRecord[]): DeskSnapshot {
  const byAgent = new Map<string, RequestRecord[]>();
  for (const record of records) {
    const list = byAgent.get(record.agent) ?? [];
    list.push(record);
    byAgent.set(record.agent, list);
  }

  const agents: AgentStatus[] = [];
  for (const [name, items] of byAgent) {
    const ordered = [...items].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const pending = ordered.find((item) => item.kind === "approval" && item.status === "pending");
    const latest = ordered[0];
    if (!latest) continue;
    const latestResult = ordered.find((item) => item.kind === "result");
    const latestStatus = ordered.find((item) => item.kind === "status");
    const status: AgentStatusName = pending ? "needs_you" : latestResult && (!latestStatus || latestResult.createdAt >= latestStatus.createdAt) ? "done" : "working";
    agents.push({
      id: slug(name),
      name,
      goal: {
        statement: "Work sent to Nodmate by this agent.",
        target: latest.title,
        due: latest.createdAt.slice(0, 10),
      },
      status,
      doing: pending ? `Waiting for your yes: ${pending.title}` : latestStatus?.title ?? latest.title,
      needs: pending ? "Your yes or no" : "Nothing right now",
      finished: latestResult ? latestResult.title : "Nothing finished yet",
      progress: status === "done" ? 1 : status === "needs_you" ? 0.8 : 0.4,
      updatedAt: latest.createdAt,
      waitingOn: null,
    });
  }

  const rank: Record<AgentStatusName, number> = {
    needs_you: 0,
    stuck: 1,
    waiting: 2,
    working: 3,
    quiet: 4,
    done: 5,
  };
  agents.sort((a, b) => rank[a.status] - rank[b.status]);

  const decisions: DecisionRequest[] = records
    .filter((record) => record.kind === "approval" && record.status === "pending")
    .map((record) => ({
      id: record.id,
      agentId: slug(record.agent),
      title: record.title,
      happensIfYes: record.details,
      yesLabel: "Yes",
      noLabel: "No",
      preview: {
        type: "text",
        label: "What will happen",
        body: record.details,
      },
      createdAt: record.createdAt,
    }));

  const activity: ActivityEvent[] = [...records]
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
    .map((record) => ({
      id: record.id,
      agentId: slug(record.agent),
      at: record.decidedAt ?? record.createdAt,
      summary: summaryFor(record),
      ...(record.details && record.details !== record.title ? { detail: record.details } : {}),
    }));

  return { agents, decisions, activity };
}

function summaryFor(record: RequestRecord): string {
  if (record.kind === "approval" && record.decision === "approve") {
    return record.note
      ? `You said yes to ${record.agent}: ${record.title}. Note: ${record.note}`
      : `You said yes to ${record.agent}: ${record.title}`;
  }
  if (record.kind === "approval" && record.decision === "deny") {
    return record.note
      ? `You said no to ${record.agent}: ${record.title}. Note: ${record.note}`
      : `You said no to ${record.agent}: ${record.title}`;
  }
  if (record.kind === "approval") return `${record.agent} is waiting for a yes or no: ${record.title}`;
  if (record.kind === "result") return `${record.agent} finished: ${record.title}`;
  return `${record.agent}: ${record.title}`;
}

function slug(name: string): string {
  const value = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return value || "agent";
}

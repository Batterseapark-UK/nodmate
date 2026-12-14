import { useState } from "react";
import type { AgentStatus, AgentStatusName } from "../protocol/types.ts";
import { translate, type MessageKey } from "./i18n.ts";
import { useDesk } from "./instance.ts";
import { toHash, type RouteState } from "./route.ts";
import { formatRelative } from "./time.ts";

const FILTERS: Array<AgentStatusName | "all"> = [
  "all",
  "needs_you",
  "working",
  "waiting",
  "stuck",
  "quiet",
  "done",
];

const STATUS_KEY: Record<AgentStatusName, MessageKey> = {
  needs_you: "statusNeedsYou",
  working: "statusWorking",
  waiting: "statusWaiting",
  stuck: "statusStuck",
  quiet: "statusQuiet",
  done: "statusDone",
};

const RANK: Record<AgentStatusName, number> = {
  needs_you: 0,
  stuck: 1,
  waiting: 2,
  working: 3,
  quiet: 4,
  done: 5,
};

export function Desk({ route }: { route: RouteState }) {
  const view = useDesk();
  const { locale, snapshot } = view;
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const [filter, setFilter] = useState<AgentStatusName | "all">("all");
  const [announce, setAnnounce] = useState("");
  const now = Date.now();

  const ordered = [...snapshot.agents].sort((a, b) => {
    const rank = RANK[a.status] - RANK[b.status];
    if (rank !== 0) return rank;
    return snapshot.agents.findIndex((item) => item.id === a.id) - snapshot.agents.findIndex((item) => item.id === b.id);
  });
  const visible = ordered.filter((agent) => filter === "all" || agent.status === filter);

  function choose(next: AgentStatusName | "all", count: number) {
    setFilter(next);
    setAnnounce(t("filterCount", { count: String(count) }));
  }

  return (
    <section className="screen" aria-labelledby="page-title">
      <div className="filters" role="group" aria-label={t("filters")}>
        {FILTERS.map((item) => {
          const count = item === "all" ? ordered.length : ordered.filter((agent) => agent.status === item).length;
          const label = item === "all" ? t("filterAll") : t(STATUS_KEY[item]);
          return (
            <button
              key={item}
              type="button"
              className="chip"
              aria-pressed={filter === item}
              onClick={() => choose(item, count)}
            >
              {label}
              <span className="chip-count">{count}</span>
            </button>
          );
        })}
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {visible.length === 0 ? (
        <p className="empty-inline">{t("emptyFilter")}</p>
      ) : (
        <div className="cards">
          {visible.map((agent) => (
            <AgentCard key={agent.id} agent={agent} route={route} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}

function AgentCard({ agent, route, now }: { agent: AgentStatus; route: RouteState; now: number }) {
  const { locale, snapshot } = useDesk();
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const decision = snapshot.decisions.find((item) => item.agentId === agent.id);
  const href = toHash(route.name, agent.id, route.decisionId);
  const percent = Math.round(agent.progress * 100);

  return (
    <article className={agent.status === "needs_you" ? "card card-needs" : "card"}>
      <div className="card-head">
        <h2>
          <a className="name-btn" id={`agent-${agent.id}`} href={href} aria-label={t("openDetails", { name: agent.name })}>
            {agent.name}
          </a>
        </h2>
        <span className={`pill pill-${agent.status}`}>{t(STATUS_KEY[agent.status])}</span>
      </div>
      <dl className="pattern">
        <dt>{t("doing")}</dt>
        <dd>{agent.doing}</dd>
        <dt>{t("needs")}</dt>
        <dd>{agent.needs}</dd>
        <dt>{t("finished")}</dt>
        <dd>{agent.finished}</dd>
      </dl>
      <div className="meta">
        <div
          className="bar"
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="time">
          <span className="sr-only">{t("lastActivity")} </span>
          {formatRelative(agent.updatedAt, now, locale)}
        </p>
      </div>
      {decision && (
        <a className="btn btn-line card-review" href={`#/inbox/${decision.id}`} aria-label={t("reviewAgent", { name: agent.name })}>
          {t("review")}
        </a>
      )}
    </article>
  );
}

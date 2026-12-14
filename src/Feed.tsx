import type { ActivityEvent } from "../protocol/types.ts";
import { translate, type MessageKey } from "./i18n.ts";
import { useDesk } from "./instance.ts";
import { formatClock, formatDay, isSameDay } from "./time.ts";

export function Today() {
  const { locale, snapshot } = useDesk();
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const now = Date.now();
  const events = snapshot.activity.filter((event) => isSameDay(event.at, now));
  return (
    <section className="screen narrow" aria-labelledby="page-title">
      {events.length === 0 ? <p className="empty-inline">{t("todayEmpty")}</p> : <Log events={events} />}
    </section>
  );
}

export function Activity() {
  const { locale, snapshot } = useDesk();
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const now = Date.now();
  const groups: Array<{ label: string; items: ActivityEvent[] }> = [];
  for (const event of snapshot.activity) {
    const label = formatDay(event.at, now, locale);
    const last = groups[groups.length - 1];
    if (!last || last.label !== label) groups.push({ label, items: [event] });
    else last.items.push(event);
  }
  if (snapshot.activity.length === 0) return <p className="empty-inline">{t("activityEmpty")}</p>;
  return (
    <section className="screen narrow" aria-labelledby="page-title">
      {groups.map((group) => (
        <section key={group.label} className="day-group">
          <h2 className="day">{group.label}</h2>
          <Log events={group.items} />
        </section>
      ))}
    </section>
  );
}

function Log({ events }: { events: ActivityEvent[] }) {
  const { locale, snapshot } = useDesk();
  const names = new Map(snapshot.agents.map((agent) => [agent.id, agent.name]));
  return (
    <ol className="feed">
      {events.map((event) => (
        <li key={event.id}>
          <time dateTime={event.at}>{formatClock(event.at, locale)}</time>
          <div>
            <p className="feed-agent">{names.get(event.agentId) ?? event.agentId}</p>
            <p className="feed-line">{event.summary}</p>
            {event.detail && <p className="feed-detail">{event.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

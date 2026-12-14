import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { translate, type MessageKey } from "./i18n.ts";
import { desk, useDesk } from "./instance.ts";
import { go, toHash, type RouteState } from "./route.ts";
import { formatClock, formatDate } from "./time.ts";

export function Drawer({ route, blocked = false }: { route: RouteState; blocked?: boolean }) {
  const { locale, snapshot } = useDesk();
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const agent = snapshot.agents.find((item) => item.id === route.agentId);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const helpId = useId();
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!agent || blocked) return;
    const node = panel.current;
    if (!node) return;
    const previously = document.activeElement as HTMLElement | null;
    node.querySelector<HTMLElement>("button, a, textarea")?.focus();
    document.body.classList.add("noscroll");
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== "Tab" || !node) return;
      const items = [...node.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), textarea, input")];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("noscroll");
      previously?.focus?.();
    };
    function close() {
      go(toHash(route.name, undefined, route.decisionId));
    }
    // route fields are the identity of this open drawer
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent?.id, blocked, route.name, route.decisionId]);

  if (!agent) return null;
  const events = snapshot.activity.filter((item) => item.agentId === agent.id).slice(0, 8);
  const percent = Math.round(agent.progress * 100);

  function close() {
    go(toHash(route.name, undefined, route.decisionId));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const text = note.trim();
    if (!text) {
      setError(true);
      return;
    }
    desk.instruct(agent!.id, text);
    setNote("");
    setError(false);
  }

  return (
    <div className="overlay">
      <div className="scrim" onClick={close} />
      <div
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panel}
        inert={blocked ? true : undefined}
      >
        <div className="drawer-top">
          <p className={`pill pill-${agent.status}`}>{translate(locale, statusKey(agent.status))}</p>
          <button type="button" className="btn btn-line" onClick={close}>
            {t("close")}
          </button>
        </div>
        <h2 id={titleId}>{agent.name}</h2>
        <dl className="pattern">
          <dt>{t("doing")}</dt>
          <dd>{agent.doing}</dd>
          <dt>{t("needs")}</dt>
          <dd>{agent.needs}</dd>
          <dt>{t("finished")}</dt>
          <dd>{agent.finished}</dd>
        </dl>
        <div
          className="bar drawer-bar"
          role="progressbar"
          aria-label={t("progress")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <h3>{t("goal")}</h3>
        <p>{agent.goal.statement}</p>
        <p>{t("targetLine", { target: agent.goal.target, date: formatDate(agent.goal.due, locale) })}</p>
        <p>
          {agent.waitingOn
            ? t("waitingLine", { who: agent.waitingOn.who, what: agent.waitingOn.what })
            : t("notWaiting")}
        </p>
        <h3>{t("recent")}</h3>
        {events.length === 0 ? (
          <p>{t("activityEmpty")}</p>
        ) : (
          <ol className="timeline">
            {events.map((event) => (
              <li key={event.id}>
                <time dateTime={event.at}>{formatClock(event.at, locale)}</time>
                <span>{event.summary}</span>
              </li>
            ))}
          </ol>
        )}
        <form onSubmit={onSubmit}>
          <label htmlFor="steer">{t("steer")}</label>
          <p id={helpId} className="hint">
            {t("steerHelp")}
          </p>
          <textarea
            id="steer"
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setError(false);
            }}
            aria-describedby={helpId}
            placeholder={t("placeholder")}
            rows={4}
          />
          {error && (
            <p role="alert" className="alert">
              {t("needInstruction")}
            </p>
          )}
          <button type="submit" className="btn btn-yes">
            {t("send")}
          </button>
        </form>
      </div>
    </div>
  );
}

function statusKey(status: string): MessageKey {
  if (status === "needs_you") return "statusNeedsYou";
  if (status === "working") return "statusWorking";
  if (status === "waiting") return "statusWaiting";
  if (status === "stuck") return "statusStuck";
  if (status === "quiet") return "statusQuiet";
  return "statusDone";
}

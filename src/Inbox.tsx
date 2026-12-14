import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { DecisionPreview, DecisionRequest } from "../protocol/types.ts";
import { translate, type MessageKey } from "./i18n.ts";
import { desk, useDesk } from "./instance.ts";
import { formatRelative } from "./time.ts";

export function draftOf(preview: DecisionPreview): string {
  if (preview.type === "text") return preview.body;
  if (preview.type === "diff") return preview.added;
  return preview.caption;
}

export function Inbox({
  blocked,
  onEdit,
  onAsk,
}: {
  blocked: boolean;
  onEdit: (id: string) => void;
  onAsk: (id: string) => void;
}) {
  const { locale, snapshot } = useDesk();
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const decisions = snapshot.decisions;
  const [selectedId, setSelectedId] = useState<string | null>(decisions[0]?.id ?? null);
  const names = new Map(snapshot.agents.map((agent) => [agent.id, agent.name]));
  const now = Date.now();

  useEffect(() => {
    setSelectedId((current) => {
      if (current && decisions.some((item) => item.id === current)) return current;
      return decisions[0]?.id ?? null;
    });
  }, [decisions]);

  useEffect(() => {
    function sync() {
      const fromHash = window.location.hash.split("?")[0]?.split("/")[2];
      if (fromHash) setSelectedId(fromHash);
    }
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (blocked || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) return;
      }
      if (decisions.length === 0) return;
      const index = Math.max(0, decisions.findIndex((item) => item.id === selectedId));
      const current = decisions[index];
      if (!current) return;
      if (event.key === "j" || event.key === "J") {
        event.preventDefault();
        const next = decisions[Math.min(decisions.length - 1, index + 1)];
        if (next) focusDecision(next.id);
      } else if (event.key === "k" || event.key === "K") {
        event.preventDefault();
        const prev = decisions[Math.max(0, index - 1)];
        if (prev) focusDecision(prev.id);
      } else if (event.key === "a" || event.key === "A") {
        event.preventDefault();
        desk.approve(current.id);
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        desk.reject(current.id);
      } else if (event.key === "e" || event.key === "E") {
        event.preventDefault();
        onEdit(current.id);
      } else if (event.key === "m" || event.key === "M") {
        event.preventDefault();
        onAsk(current.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blocked, decisions, onAsk, onEdit, selectedId]);

  function focusDecision(id: string) {
    setSelectedId(id);
    requestAnimationFrame(() => document.getElementById(`decision-${id}`)?.focus());
  }

  if (decisions.length === 0) {
    return (
      <section className="screen narrow empty-state" aria-labelledby="page-title">
        <p>{t("emptyInboxBody")}</p>
        <a className="btn btn-line" href="#/">
          {t("backDesk")}
        </a>
      </section>
    );
  }

  const index = Math.max(0, decisions.findIndex((item) => item.id === selectedId));
  const rtl = document.documentElement.dir === "rtl";

  return (
    <section className="screen narrow inbox" aria-labelledby="page-title">
      <div className="pager">
        <button type="button" className="btn btn-line" onClick={() => focusDecision(decisions[index - 1]!.id)} disabled={index <= 0}>
          {t("previous")}
        </button>
        <p>{t("position", { n: String(index + 1), total: String(decisions.length) })}</p>
        <button
          type="button"
          className="btn btn-line"
          onClick={() => focusDecision(decisions[index + 1]!.id)}
          disabled={index >= decisions.length - 1}
        >
          {t("next")}
        </button>
      </div>
      <div className="decision-list">
        {decisions.map((decision) => (
          <DecisionCard
            key={decision.id}
            decision={decision}
            agentName={names.get(decision.agentId) ?? decision.agentId}
            selected={decision.id === (selectedId ?? decisions[0]?.id)}
            now={now}
            onSelect={() => setSelectedId(decision.id)}
            onEdit={() => onEdit(decision.id)}
            onAsk={() => onAsk(decision.id)}
          />
        ))}
      </div>
      <p className="hint swipe-hint">{rtl ? t("swipeRtl") : t("swipe")}</p>
      <p className="hint keys-hint">{t("shortcutHint")}</p>
    </section>
  );
}

function DecisionCard({
  decision,
  agentName,
  selected,
  now,
  onSelect,
  onEdit,
  onAsk,
}: {
  decision: DecisionRequest;
  agentName: string;
  selected: boolean;
  now: number;
  onSelect: () => void;
  onEdit: () => void;
  onAsk: () => void;
}) {
  const { locale } = useDesk();
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(locale, key, vars);
  const titleId = `decision-title-${decision.id}`;
  return (
    <article
      id={`decision-${decision.id}`}
      className={selected ? "decision is-selected" : "decision"}
      aria-labelledby={titleId}
      tabIndex={selected ? 0 : -1}
      onFocus={onSelect}
    >
      <Swipe
        enabled={selected}
        onYes={() => desk.approve(decision.id)}
        onNo={() => desk.reject(decision.id)}
      >
        <p className="eyebrow">{agentName}</p>
        <h2 id={titleId}>{decision.title}</h2>
        <p className="time">
          <span className="sr-only">{t("lastActivity")} </span>
          {formatRelative(decision.createdAt, now, locale)}
        </p>
        <div className="if-yes">
          <h3>{t("ifYes")}</h3>
          <p>{decision.happensIfYes}</p>
        </div>
        <Preview preview={decision.preview} />
        <div className="decision-actions">
          <button type="button" className="btn btn-yes" onClick={() => desk.approve(decision.id)}>
            {decision.yesLabel}
          </button>
          <button type="button" className="btn btn-no" onClick={() => desk.reject(decision.id)}>
            {decision.noLabel}
          </button>
        </div>
        <p className="hint">{t("rejectHint")}</p>
        <div className="quiet-row">
          <button type="button" className="btn btn-quiet" onClick={onEdit}>
            {t("edit")}
          </button>
          <button type="button" className="btn btn-quiet" onClick={onAsk}>
            {t("ask")}
          </button>
        </div>
      </Swipe>
    </article>
  );
}

function Preview({ preview }: { preview: DecisionPreview }) {
  const { locale } = useDesk();
  const t = (key: MessageKey) => translate(locale, key);
  return (
    <div className="preview">
      <h3>{preview.label}</h3>
      {preview.type === "image" && (
        <img src={preview.src} alt={preview.alt} width={800} height={420} />
      )}
      {preview.type === "image" && <p>{preview.caption}</p>}
      {preview.type === "text" && <p className="pre">{preview.body}</p>}
      {preview.type === "diff" && (
        <>
          <p className="diff-k">{t("removed")}</p>
          <p className="diff-removed">{preview.removed}</p>
          <p className="diff-k">{t("added")}</p>
          <p className="diff-added">{preview.added}</p>
        </>
      )}
    </div>
  );
}

function Swipe({
  enabled,
  onYes,
  onNo,
  children,
}: {
  enabled: boolean;
  onYes: () => void;
  onNo: () => void;
  children: React.ReactNode;
}) {
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const reduced = useRef(window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function down(event: ReactPointerEvent<HTMLDivElement>) {
    if (!enabled || reduced.current || event.pointerType === "mouse") return;
    if ((event.target as HTMLElement).closest("button, a, input, textarea")) return;
    start.current = { x: event.clientX, y: event.clientY, active: true };
  }
  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (!start.current?.active) return;
    const next = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    if (Math.abs(dy) > Math.abs(next) && Math.abs(dy) > 16) {
      start.current.active = false;
      setDx(0);
      return;
    }
    setDx(next);
  }
  function up() {
    if (!start.current?.active) {
      start.current = null;
      return;
    }
    const dir = document.documentElement.dir === "rtl" ? -1 : 1;
    const shifted = dx * dir;
    start.current = null;
    if (shifted > 96) onYes();
    else if (shifted < -96) onNo();
    setDx(0);
  }

  return (
    <div
      className="swipe"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        transform: dx ? `translateX(${dx}px)` : undefined,
        transition: dx ? "none" : undefined,
      }}
    >
      {children}
    </div>
  );
}

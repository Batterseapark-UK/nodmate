import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { DecisionPreview } from "../protocol/types.ts";
import brand from "../brand.json" with { type: "json" };
import { connectionDraft, connectServer, useSampleData } from "./instance.ts";
import { Desk } from "./Desk.tsx";
import { Drawer } from "./Drawer.tsx";
import { Activity, Today } from "./Feed.tsx";
import { IconActivity, IconDesk, IconInbox, IconToday } from "./icons.tsx";
import { translate, type MessageKey } from "./i18n.ts";
import { Inbox, draftOf } from "./Inbox.tsx";
import { desk, useDesk } from "./instance.ts";
import { go, useRoute, type RouteName } from "./route.ts";

type DialogState =
  | null
  | { type: "edit"; decisionId: string }
  | { type: "ask"; decisionId: string }
  | { type: "keys" }
  | { type: "reset" }
  | { type: "settings" };

export function App() {
  const view = useDesk();
  const route = useRoute();
  const [dialog, setDialog] = useState<DialogState>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  const t = (key: MessageKey, vars?: Record<string, string>) => translate(view.locale, key, vars);
  const count = view.snapshot.decisions.length;

  useEffect(() => {
    document.documentElement.lang = view.locale;
    document.documentElement.classList.toggle("big-text", view.bigText);
  }, [view.locale, view.bigText]);

  useEffect(() => {
    const titles: Record<RouteName, MessageKey> = {
      desk: "titleDesk",
      inbox: "titleInbox",
      today: "titleToday",
      activity: "titleActivity",
    };
    document.title = t(titles[route.name]);
  }, [route.name, view.locale]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [route.name]);

  const inboxEmpty = route.name === "inbox" && count === 0;
  const title =
    route.name === "desk"
      ? count === 0
        ? t("summaryNone")
        : count === 1
          ? t("summaryOne")
          : t("summaryMany", { count: String(count) })
      : route.name === "inbox"
        ? inboxEmpty
          ? t("emptyInboxTitle")
          : t("inboxTitle")
        : route.name === "today"
          ? t("todayTitle")
          : t("activityTitle");

  const lede =
    route.name === "desk" ? t("ledeDesk") : route.name === "inbox" && !inboxEmpty ? t("inboxLede") : route.name === "activity" ? t("activityLede") : "";

  return (
    <div className="app">
      <a className="skip" href="#content">
        {t("skip")}
      </a>
      <div className="letterhead" aria-hidden="true" />
      <header className="site-header">
        <div className="wrap header-row">
          <div>
            <a className="wordmark" href="#/" aria-label={t("home")}>
              {brand.productName}
            </a>
            <p className="tagline">{view.locale === "es" ? t("tagline") : brand.tagline}</p>
            <p className="demo">{t("demo")}</p>
          </div>
          <div className="tools">
            <div className="segment" role="group" aria-label={t("language")}>
              <button type="button" aria-pressed={view.locale === "en"} onClick={() => desk.setLocale("en")}>
                English
              </button>
              <button type="button" aria-pressed={view.locale === "es"} onClick={() => desk.setLocale("es")}>
                Español
              </button>
            </div>
            <button
              type="button"
              className="btn btn-line"
              aria-pressed={view.bigText}
              onClick={() => desk.setBigText(!view.bigText)}
            >
              {view.bigText ? t("textStandard") : t("textLarger")}
            </button>
            <button type="button" className="btn btn-line" onClick={() => setDialog({ type: "settings" })}>
              {t("settings")}
            </button>
          </div>
        </div>
        <nav className="wrap desk-nav" aria-label={t("navPrimary")}>
          <NavLinks count={count} current={route.name} />
        </nav>
      </header>
      {view.memoryOnly && (
        <p className="wrap warning" role="status">
          {t("storageWarning")}
        </p>
      )}
      <main id="content" tabIndex={-1}>
        <div className="wrap">
          <div className="title-row">
            <h1 id="page-title" ref={headingRef} tabIndex={-1}>
              {title}
            </h1>
            {route.name === "desk" && count > 0 && (
              <a className="btn btn-line" href="#/inbox">
                {count === 1 ? t("reviewOne") : t("reviewThem")}
              </a>
            )}
          </div>
          {lede && <p className="lede">{lede}</p>}
          {route.name === "desk" && <Desk route={route} />}
          {route.name === "inbox" && (
            <Inbox
              blocked={dialog !== null || Boolean(route.agentId)}
              onEdit={(decisionId) => setDialog({ type: "edit", decisionId })}
              onAsk={(decisionId) => setDialog({ type: "ask", decisionId })}
            />
          )}
          {route.name === "today" && <Today />}
          {route.name === "activity" && <Activity />}
        </div>
      </main>
      <footer className="site-footer">
        <div className="wrap">
          <p>
            {t("footerBefore")}
            <a href="https://batterseapark.uk/" target="_blank" rel="noopener noreferrer">
              {t("footerLink")}
              <span className="sr-only"> ({t("newTab")})</span>
            </a>
          </p>
          <div className="quiet-row">
            <button type="button" className="btn btn-quiet" onClick={() => setDialog({ type: "keys" })}>
              {t("keyboard")}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setDialog({ type: "reset" })}>
              {t("reset")}
            </button>
          </div>
        </div>
      </footer>
      <nav className="tabbar" aria-label={t("navPages")}>
        <Tab href="#/" current={route.name === "desk"} label={t("navDesk")} icon={<IconDesk />} />
        <Tab href="#/inbox" current={route.name === "inbox"} label={t("navInbox")} icon={<IconInbox />} badge={count} />
        <Tab href="#/today" current={route.name === "today"} label={t("navToday")} icon={<IconToday />} />
        <Tab href="#/activity" current={route.name === "activity"} label={t("navActivity")} icon={<IconActivity />} />
      </nav>
      {view.undo && <UndoBanner notice={view.undo.notice} expiresAt={view.undo.expiresAt} remainingMs={view.undo.remainingMs} label={t("undo")} />}
      {route.agentId && <Drawer route={route} blocked={dialog !== null} />}
      {dialog?.type === "edit" && (
        <EditDialog decisionId={dialog.decisionId} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === "ask" && <AskDialog decisionId={dialog.decisionId} onClose={() => setDialog(null)} />}
      {dialog?.type === "keys" && <KeysDialog onClose={() => setDialog(null)} />}
      {dialog?.type === "settings" && <SettingsDialog onClose={() => setDialog(null)} />}
      {dialog?.type === "reset" && (
        <Modal title={t("resetTitle")} onClose={() => setDialog(null)} initialFocus="dialog-primary">
          <p>{t("resetBody")}</p>
          <div className="decision-actions">
            <button
              id="dialog-primary"
              type="button"
              className="btn btn-yes"
              onClick={() => {
                desk.reset();
                setDialog(null);
                go("#/");
              }}
            >
              {t("resetConfirm")}
            </button>
            <button type="button" className="btn btn-no" onClick={() => setDialog(null)}>
              {t("cancel")}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useDesk();
  const t = (key: MessageKey) => translate(locale, key);
  const initial = connectionDraft();
  const [api, setApi] = useState(initial.api);
  const [token, setToken] = useState(initial.token);
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    connectServer(api, token);
    onClose();
  }
  return (
    <Modal title={t("settingsTitle")} onClose={onClose} initialFocus="server-url">
      <form onSubmit={onSubmit}>
        <p className="hint">{t("settingsHelp")}</p>
        <label htmlFor="server-url">{t("settingsUrl")}</label>
        <input
          id="server-url"
          type="url"
          value={api}
          onChange={(event) => setApi(event.target.value)}
          placeholder="https://nodmate.example.workers.dev"
          autoComplete="off"
        />
        <label htmlFor="server-token">{t("settingsToken")}</label>
        <input
          id="server-token"
          type="password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          autoComplete="off"
        />
        <div className="decision-actions">
          <button type="submit" className="btn btn-yes">
            {t("settingsSave")}
          </button>
          <button
            type="button"
            className="btn btn-no"
            onClick={() => {
              useSampleData();
              onClose();
            }}
          >
            {t("settingsSample")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NavLinks({ count, current }: { count: number; current: RouteName }) {
  const { locale } = useDesk();
  const t = (key: MessageKey) => translate(locale, key);
  return (
    <>
      <a href="#/" aria-current={current === "desk" ? "page" : undefined}>
        {t("navDesk")}
      </a>
      <a href="#/inbox" aria-current={current === "inbox" ? "page" : undefined}>
        {t("navInbox")}
        {count > 0 && <span className="badge">{count}</span>}
      </a>
      <a href="#/today" aria-current={current === "today" ? "page" : undefined}>
        {t("navToday")}
      </a>
      <a href="#/activity" aria-current={current === "activity" ? "page" : undefined}>
        {t("navActivity")}
      </a>
    </>
  );
}

function Tab({
  href,
  current,
  label,
  icon,
  badge,
  ariaLabel,
}: {
  href: string;
  current: boolean;
  label: string;
  icon: ReactNode;
  badge?: number;
  ariaLabel?: string;
}) {
  return (
    <a href={href} aria-current={current ? "page" : undefined} aria-label={ariaLabel}>
      {icon}
      <span>{label}</span>
      {badge ? <span className="badge">{badge}</span> : null}
    </a>
  );
}

function UndoBanner({
  notice,
  expiresAt,
  remainingMs,
  label,
}: {
  notice: string;
  expiresAt: number;
  remainingMs: number;
  label: string;
}) {
  const duration = useRef<{ expiresAt: number; ms: number } | null>(null);
  if (duration.current?.expiresAt !== expiresAt) duration.current = { expiresAt, ms: remainingMs };
  return (
    <div className="undo" role="status">
      <p>{notice}</p>
      <button type="button" className="btn btn-undo" onClick={() => desk.undo()}>
        {label}
      </button>
      <div className="undo-track" aria-hidden="true">
        <span style={{ animationDuration: `${duration.current.ms}ms` }} />
      </div>
    </div>
  );
}

function EditDialog({ decisionId, onClose }: { decisionId: string; onClose: () => void }) {
  const { locale, snapshot } = useDesk();
  const t = (key: MessageKey) => translate(locale, key);
  const decision = snapshot.decisions.find((item) => item.id === decisionId);
  const [draft, setDraft] = useState(() => (decision ? draftOf(decision.preview) : ""));
  const [error, setError] = useState(false);
  if (!decision) return null;
  const help = decision.preview.type === "image" ? t("editHelpImage") : t("editHelp");
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) {
      setError(true);
      return;
    }
    desk.edit(decisionId, draft);
    onClose();
  }
  return (
    <Modal title={t("editTitle")} onClose={onClose} initialFocus="dialog-input">
      <form onSubmit={onSubmit}>
        <p className="hint">{help}</p>
        <p className="if-yes-inline">{decision.happensIfYes}</p>
        <label className="sr-only" htmlFor="dialog-input">
          {previewLabel(decision.preview)}
        </label>
        <textarea id="dialog-input" value={draft} onChange={(event) => setDraft(event.target.value)} rows={6} />
        {error && (
          <p role="alert" className="alert">
            {t("needInstruction")}
          </p>
        )}
        <div className="decision-actions">
          <button type="submit" className="btn btn-yes">
            {t("editSayYes")}
          </button>
          <button type="button" className="btn btn-no" onClick={onClose}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AskDialog({ decisionId, onClose }: { decisionId: string; onClose: () => void }) {
  const { locale } = useDesk();
  const t = (key: MessageKey) => translate(locale, key);
  const [note, setNote] = useState("");
  const [error, setError] = useState(false);
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!note.trim()) {
      setError(true);
      return;
    }
    desk.ask(decisionId, note);
    onClose();
  }
  return (
    <Modal title={t("askTitle")} onClose={onClose} initialFocus="dialog-input">
      <form onSubmit={onSubmit}>
        <p id="ask-help" className="hint">
          {t("askHelp")}
        </p>
        <label className="sr-only" htmlFor="dialog-input">
          {t("ask")}
        </label>
        <textarea
          id="dialog-input"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t("placeholder")}
          aria-describedby="ask-help"
          rows={4}
        />
        {error && (
          <p role="alert" className="alert">
            {t("needInstruction")}
          </p>
        )}
        <div className="decision-actions">
          <button type="submit" className="btn btn-yes">
            {t("send")}
          </button>
          <button type="button" className="btn btn-no" onClick={onClose}>
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function KeysDialog({ onClose }: { onClose: () => void }) {
  const { locale } = useDesk();
  const t = (key: MessageKey) => translate(locale, key);
  return (
    <Modal title={t("keyboardTitle")} onClose={onClose} initialFocus="dialog-primary">
      <p>{t("keyboardBody")}</p>
      <ul className="keys">
        <li>{t("keyJ")}</li>
        <li>{t("keyK")}</li>
        <li>{t("keyA")}</li>
        <li>{t("keyR")}</li>
        <li>{t("keyE")}</li>
        <li>{t("keyM")}</li>
        <li>{t("keyEsc")}</li>
      </ul>
      <button id="dialog-primary" type="button" className="btn btn-yes" onClick={onClose}>
        {t("close")}
      </button>
    </Modal>
  );
}

function Modal({
  title,
  onClose,
  initialFocus,
  children,
}: {
  title: string;
  onClose: () => void;
  initialFocus: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const { locale } = useDesk();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const previously = document.activeElement as HTMLElement | null;
    const focusTimer = window.setTimeout(() => document.getElementById(initialFocus)?.focus(), 0);
    document.body.classList.add("noscroll");
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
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
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("noscroll");
      previously?.focus?.();
    };
  }, [initialFocus]);
  return (
    <div className="overlay">
      <div className="scrim" onClick={onClose} />
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={ref}>
        <h2 id={titleId}>{title}</h2>
        {children}
        <button type="button" className="btn btn-quiet dialog-close" onClick={onClose}>
          {translate(locale, "close")}
        </button>
      </div>
    </div>
  );
}

function previewLabel(preview: DecisionPreview): string {
  return preview.label;
}

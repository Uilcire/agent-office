import { Fragment, type ReactElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HR_CHAT_ID, type Bot, type Message } from "../../shared/types";
import { YOU, buildRecap, laneName, type RecapEvent, type RecapRound, type RecapSummary } from "../../shared/recap";
import { api } from "../api";
import { HR_BOT } from "../hr";
import { useOpenFile } from "../fileLinks";
import { Avatar } from "./Face";
import { FileIcon, PauseIcon, PlayIcon } from "./Icons";

/** Lane colours, one per teammate in seat order; the user's lane is ink. */
const LANE_COLORS = ["#6b2fa0", "#c0532c", "#17663a", "#2a6fd6", "#a34a00", "#0b6e6e", "#9a2f5a", "#5f5b53"];
const YOU_COLOR = "#1e1c22";
const ROW = 40;
const PAD = 30;
/** How long each message stays highlighted while the Recap replays. */
const REPLAY_STEP_MS = 1100;

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function savedSummary(roomId: string): RecapSummary | null {
  try {
    const raw = localStorage.getItem(`recap:${roomId}`);
    return raw ? (JSON.parse(raw) as RecapSummary) : null;
  } catch {
    return null;
  }
}

function roundTitle(round: RecapRound, index: number, messages: Map<string, Message>): string {
  const time = timeLabel(round.startedAt);
  if (round.opener === "user") {
    const first = round.events[0];
    const text = first ? (messages.get(first.messageId)?.content ?? "") : "";
    return `Round ${index + 1} · ${time} · You: ${text.replace(/\s+/g, " ").slice(0, 60)}`;
  }
  if (round.opener === "hr") return `Round ${index + 1} · ${time} · Harper's brief`;
  if (round.opener === "continued") return `Round ${index + 1} · ${time} · They kept talking`;
  return `Round ${index + 1} · ${time}`;
}

/**
 * The Recap of a task force: a short "while you were away" paragraph, then one
 * lane per person and an arrow for each message from its author to whoever it
 * went to. Tapping an arrow shows the message's first lines; Replay steps
 * through the messages in order.
 */
export function RecapView({
  roomId,
  members,
  bots,
  messages,
  busy,
  onOpenMessage,
}: {
  roomId: string;
  members: Bot[];
  bots: Bot[];
  /** The saved messages of the room, oldest first. */
  messages: Message[];
  /** True while the team is still talking; the summary waits until they stop. */
  busy: boolean;
  onOpenMessage: (messageId: string) => void;
}) {
  const everyone = useMemo(() => [...bots, HR_BOT], [bots]);
  const recap = useMemo(() => buildRecap(messages, members, everyone), [messages, members, everyone]);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const [extra, setExtra] = useState(0);
  const shown = Math.min(recap.rounds.length, Math.max(1, recap.recentRounds) + extra);
  const rounds = recap.rounds.slice(recap.rounds.length - shown);
  const firstRound = recap.rounds.length - shown;
  const events = rounds.flatMap((r) => r.events);
  const [selected, setSelected] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [summary, setSummary] = useState<RecapSummary | null>(() => savedSummary(roomId));
  const [loading, setLoading] = useState(false);
  const openFile = useOpenFile();

  // Width of the lanes area, so lanes spread across whatever room there is.
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setExtra(0);
    setSelected(null);
    setStep(null);
    setSummary(savedSummary(roomId));
  }, [roomId]);

  // Ask for a fresh paragraph once the team has stopped and something new was said.
  useEffect(() => {
    if (busy || !recap.lastMessageId || summary?.lastMessageId === recap.lastMessageId) return;
    let live = true;
    setLoading(true);
    api
      .recapSummary(roomId)
      .then((result) => {
        if (!live) return;
        setSummary(result);
        try {
          localStorage.setItem(`recap:${roomId}`, JSON.stringify(result));
        } catch {
          // Storage full or off: keep it for this visit only.
        }
      })
      .catch(() => undefined)
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [busy, roomId, recap.lastMessageId, summary?.lastMessageId]);

  // Replay: highlight one message after another.
  useEffect(() => {
    if (step === null) return;
    if (step >= events.length) {
      setStep(null);
      return;
    }
    setSelected(events[step].messageId);
    const timer = window.setTimeout(() => setStep(step + 1), REPLAY_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [step, events]);

  // Keep the highlighted message in view while replaying.
  useEffect(() => {
    if (step === null || !selected) return;
    document.getElementById(`recap-${selected}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [step, selected]);

  const lanes = recap.lanes;
  const colorOf = (id: string) => {
    if (id === YOU) return YOU_COLOR;
    const index = lanes.indexOf(id) - 1;
    return LANE_COLORS[(index < 0 ? 0 : index) % LANE_COLORS.length];
  };
  const usable = Math.max(width - PAD * 2, 1);
  const xOf = (id: string) => {
    const index = lanes.indexOf(id);
    return PAD + (lanes.length <= 1 ? usable / 2 : (index * usable) / (lanes.length - 1));
  };
  const botOf = (id: string): Bot | null => (id === HR_CHAT_ID ? HR_BOT : (bots.find((bot) => bot.id === id) ?? null));

  const away = recap.rounds.slice(-Math.max(1, recap.recentRounds));
  const awayCount = away.reduce((sum, r) => sum + r.events.filter((e) => e.from !== YOU).length, 0);
  const awayFrom = away[0]?.startedAt;
  const lastAt = messages[messages.length - 1]?.createdAt;
  const replayIndex = step ?? -1;

  if (messages.length === 0) {
    return (
      <div className="recap recap-empty">
        <p>Nothing to recap yet. When the task force talks, you'll see who said what to whom here.</p>
      </div>
    );
  }

  const arrow = (event: RecapEvent, index: number) => {
    const from = xOf(event.from);
    const color = event.messageId === selected ? "var(--accent)" : colorOf(event.from);
    const dim = step !== null && index > replayIndex;
    const y = ROW / 2 + 6;
    const parts: ReactElement[] = [];
    let labelCenter = from;
    // Labels may run past the arrow's ends: each row has only one, so nothing collides.
    const labelWidth = Math.min(230, width - 4);
    if (event.to.length === 0) {
      // To everyone: a dashed line across all lanes.
      parts.push(
        <line key="all" x1={PAD - 8} y1={y} x2={width - PAD + 8} y2={y} stroke={color} strokeWidth={1.5} strokeDasharray="4 4" opacity={0.7} />,
      );
    } else {
      const xs = event.to.map(xOf);
      for (const [i, to] of xs.entries()) {
        const dir = to >= from ? 1 : -1;
        parts.push(
          <g key={i}>
            <line x1={from + dir * 6} y1={y} x2={to - dir * 9} y2={y} stroke={color} strokeWidth={event.messageId === selected ? 3 : 2} />
            <path d={`M${to - dir * 10} ${y - 5} L${to - dir * 2} ${y} L${to - dir * 10} ${y + 5} Z`} fill={color} />
          </g>,
        );
      }
      const far = xs.reduce((a, b) => (Math.abs(b - from) > Math.abs(a - from) ? b : a), xs[0]);
      labelCenter = (from + far) / 2;
    }
    parts.push(<circle key="dot" cx={from} cy={y} r={4} fill={color} />);
    const left = Math.min(Math.max(labelCenter - labelWidth / 2, 2), width - labelWidth - 2);
    return { parts, left, labelWidth, dim };
  };

  let eventIndex = -1;
  return (
    <div className="recap">
      <section className="recap-summary" aria-live="polite">
        <div className="recap-summary-head">
          <span className="recap-summary-title">
            {awayFrom ? `Since your last message · ${timeLabel(awayFrom)} to ${timeLabel(lastAt ?? awayFrom)}` : "Recap"}
          </span>
          {events.length > 1 && (
            <button
              type="button"
              className="btn btn-small recap-replay"
              onClick={() => setStep(step === null ? 0 : null)}
              aria-pressed={step !== null}
            >
              {step === null ? <PlayIcon size={12} /> : <PauseIcon size={12} />}
              {step === null ? "Replay" : `${Math.min(replayIndex + 1, events.length)} of ${events.length}`}
            </button>
          )}
        </div>
        {summary && summary.lastMessageId === recap.lastMessageId ? (
          <>
            <p className="recap-summary-text">{summary.summary}</p>
            <span className="recap-ai">
              {summary.ai ? "AI summary" : "Count only: no teammate here has an AI provider"} · covers {awayCount} message
              {awayCount === 1 ? "" : "s"}
            </span>
          </>
        ) : (
          <p className="recap-summary-text is-loading">
            {busy ? "The team is still talking. The summary comes when they stop." : loading ? "Summing up…" : (summary?.summary ?? "Summing up…")}
          </p>
        )}
      </section>

      <div className="recap-lanes" ref={box}>
        <div className="recap-heads">
          {lanes.map((id) => {
            const bot = botOf(id);
            return (
              <div key={id} className="recap-head" style={{ left: xOf(id) }}>
                {id === YOU ? <span className="recap-you">You</span> : bot ? <Avatar config={bot.avatar} size={30} /> : <span className="avatar avatar-gone" />}
                <span className="recap-head-name">{laneName(id, everyone).replace(" (HR)", "")}</span>
              </div>
            );
          })}
        </div>

        {firstRound > 0 && (
          <button type="button" className="recap-earlier" onClick={() => setExtra(extra + 3)}>
            Show earlier rounds ({firstRound})
          </button>
        )}

        {rounds.map((round, r) => (
          <Fragment key={round.events[0]?.messageId ?? r}>
            <div className="recap-round">
              <span>{roundTitle(round, firstRound + r, byId)}</span>
            </div>
            {round.events.map((event) => {
              eventIndex += 1;
              const drawn = arrow(event, eventIndex);
              const isOpen = selected === event.messageId;
              const target =
                event.to.length === 0 ? "everyone" : event.to.map((id) => laneName(id, everyone)).join(", ");
              return (
                <Fragment key={event.messageId}>
                  <button
                    type="button"
                    id={`recap-${event.messageId}`}
                    className={`recap-row${isOpen ? " is-open" : ""}${drawn.dim ? " is-dim" : ""}`}
                    onClick={() => setSelected(isOpen ? null : event.messageId)}
                    aria-expanded={isOpen}
                    aria-label={`${laneName(event.from, everyone)} to ${target}: ${event.label}`}
                  >
                    <svg width={width} height={ROW} aria-hidden="true">
                      {lanes.map((id) => (
                        <line key={id} x1={xOf(id)} y1={0} x2={xOf(id)} y2={ROW} stroke="#dedad2" strokeWidth={1.5} strokeDasharray="2 4" />
                      ))}
                      {drawn.parts}
                    </svg>
                    <span
                      className="recap-label"
                      style={{ left: drawn.left, width: drawn.labelWidth }}
                    >
                      {event.label || "(no text)"}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="recap-detail">
                      <div className="recap-detail-head">
                        <strong>
                          {laneName(event.from, everyone)} {event.reason === "reply" ? "replying to" : "to"} {target}
                        </strong>
                        <span>{timeLabel(event.createdAt)}</span>
                      </div>
                      <p>{event.gist}</p>
                      {event.files.length > 0 && openFile && (
                        <div className="recap-files">
                          {event.files.map((path) => (
                            <button key={path} type="button" className="chip" onClick={() => openFile(path)}>
                              <FileIcon size={14} /> {path.split("/").pop()}
                            </button>
                          ))}
                        </div>
                      )}
                      <button type="button" className="recap-open" onClick={() => onOpenMessage(event.messageId)}>
                        Read it in the chat
                      </button>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

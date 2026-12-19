import { useState } from "react";
import type { Bot, MessagePreview, Room } from "../../shared/types";
import { Avatar } from "./Face";
import { HR_BOT } from "../hr";
import type { Turn } from "../store";
import { PlusIcon, TeamIcon } from "./Icons";

function shortTime(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

interface Row {
  id: string;
  name: string;
  /** Shown when there are no messages yet. */
  fallback: string;
  /** The faces on the row: one for a teammate, up to two for a room. */
  faces: Bot[];
  isRoom: boolean;
  /** A teammate's job, shown as a tag next to their name. */
  role: string | null;
  /** Lower-case text the search box matches: name, job, members. */
  haystack: string;
  lastMessage: MessagePreview | null;
  sortAt: number;
}

/** The messenger-style list of conversations, rooms and teammates together, most recent first. */
export function ChatList({
  bots,
  rooms,
  streaming,
  unread,
  selectedId,
  hrBusy,
  onOpenChat,
  onHire,
  onNewRoom,
}: {
  bots: Bot[];
  rooms: Room[];
  streaming: Record<string, Turn | undefined>;
  unread: Record<string, boolean | undefined>;
  selectedId: string | null;
  /** True while HR is writing in the hiring chat. */
  hrBusy: boolean;
  onOpenChat: (chatId: string) => void;
  onHire: () => void;
  onNewRoom: () => void;
}) {
  const nameOf = (botId: string | null) => (botId === HR_BOT.id ? HR_BOT.name : (bots.find((bot) => bot.id === botId)?.name ?? "Someone"));

  const rows: Row[] = [
    ...rooms.map((room) => {
      const members = room.memberIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => bot !== undefined);
      return {
        id: room.id,
        name: room.name,
        fallback: members.length === 0 ? "Nobody here yet" : members.map((bot) => bot.name).join(", "),
        faces: members.slice(0, 2),
        isRoom: true,
        role: null,
        haystack: [room.name, ...members.map((bot) => `${bot.name} ${bot.role}`)].join(" ").toLowerCase(),
        lastMessage: room.lastMessage,
        sortAt: room.lastMessage?.createdAt ?? room.createdAt,
      };
    }),
    ...bots.map((bot) => ({
      id: bot.id,
      name: bot.name,
      fallback: "No messages yet",
      faces: [bot],
      isRoom: false,
      role: bot.role,
      haystack: `${bot.name} ${bot.role}`.toLowerCase(),
      lastMessage: bot.lastMessage,
      sortAt: bot.lastMessage?.createdAt ?? bot.createdAt,
    })),
  ].sort((a, b) => b.sortAt - a.sortAt);

  const [filter, setFilter] = useState<"all" | "people" | "rooms">("all");
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const matches = (row: Row) =>
    (filter === "all" || (filter === "rooms") === row.isRoom) &&
    (q === "" || row.haystack.includes(q) || (row.lastMessage?.content.toLowerCase().includes(q) ?? false));
  const shown = rows.filter(matches);
  const showHr = filter !== "rooms" && (q === "" || `${HR_BOT.name} hr hiring hire`.toLowerCase().includes(q));
  const counts = { all: rows.length, people: rows.filter((r) => !r.isRoom).length, rooms: rows.filter((r) => r.isRoom).length };

  const previewText = (row: Row): string => {
    const last = row.lastMessage;
    if (!last) return row.fallback;
    if (last.sender === "user") return `You: ${last.content}`;
    return row.isRoom ? `${nameOf(last.authorId)}: ${last.content}` : last.content;
  };

  return (
    <section className="chatlist" aria-label="Chats">
      <header className="chatlist-header">
        <h1>Chats</h1>
        {bots.length > 0 && (
          <button type="button" className="btn btn-small" onClick={onNewRoom}>
            <TeamIcon size={16} /> Task force
          </button>
        )}
        <button type="button" className="btn btn-small" onClick={onHire}>
          <PlusIcon size={16} /> Hire
        </button>
      </header>

      <div className="chatlist-tools">
        <label className="chatlist-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search names, jobs, messages"
            aria-label="Search chats"
          />
        </label>
        <div className="chatlist-filter" role="tablist" aria-label="Show">
          {(["all", "people", "rooms"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={filter === key ? "is-on" : undefined}
              onClick={() => setFilter(key)}
            >
              {key === "all" ? "All" : key === "people" ? "People" : "Task forces"}
              <span>{counts[key]}</span>
            </button>
          ))}
        </div>
      </div>

      {showHr && (
      <button
        type="button"
        className={`chatlist-row chatlist-hr${selectedId === HR_BOT.id ? " is-selected" : ""}`}
        onClick={onHire}
      >
        <Avatar config={HR_BOT.avatar} size={44} />
        <span className="chatlist-text">
          <span className="chatlist-top">
            <strong>{HR_BOT.name}</strong>
            <span className="chatlist-tag">HR</span>
          </span>
          <span className="chatlist-preview">{hrBusy ? <em>working…</em> : "Tell me who you need, and I'll find them"}</span>
        </span>
      </button>
      )}

      {rows.length === 0 ? (
        <div className="chatlist-empty">
          <p>No teammates yet.</p>
          <button type="button" className="btn btn-primary" onClick={onHire}>
            Ask {HR_BOT.name} to hire your first
          </button>
        </div>
      ) : shown.length === 0 ? (
        <div className="chatlist-empty">
          <p>{q ? `Nothing matches "${query.trim()}".` : filter === "rooms" ? "No task forces yet." : "No teammates yet."}</p>
          {filter === "rooms" && !q && bots.length > 0 && (
            <button type="button" className="btn" onClick={onNewRoom}>
              New task force
            </button>
          )}
        </div>
      ) : (
        <ul>
          {shown.map((row) => {
            const turn = streaming[row.id];
            return (
              <li key={row.id}>
                <button
                  type="button"
                  className={`chatlist-row${row.id === selectedId ? " is-selected" : ""}`}
                  onClick={() => onOpenChat(row.id)}
                >
                  {row.isRoom ? (
                    <span className={`face-stack faces-${row.faces.length}`} aria-hidden="true">
                      {row.faces.length === 0 ? <TeamIcon size={22} /> : row.faces.map((bot) => <Avatar key={bot.id} config={bot.avatar} size={row.faces.length === 1 ? 44 : 33} />)}
                    </span>
                  ) : (
                    <Avatar config={row.faces[0].avatar} size={44} />
                  )}
                  <span className="chatlist-text">
                    <span className="chatlist-top">
                      <strong>{row.name}</strong>
                      {row.isRoom ? (
                        <span className="chatlist-tag">Task force</span>
                      ) : (
                        row.role && <span className="chatlist-tag is-role">{row.role}</span>
                      )}
                      {row.lastMessage && <time>{shortTime(row.lastMessage.createdAt)}</time>}
                    </span>
                    <span className="chatlist-preview">
                      {turn ? (
                        <em>
                          {row.isRoom && turn.authorId ? `${nameOf(turn.authorId)} is ` : ""}
                          {turn.activity ?? "working"}…
                        </em>
                      ) : (
                        previewText(row)
                      )}
                    </span>
                  </span>
                  {unread[row.id] && <span className="unread-dot" aria-label="New reply" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

import type { Bot, MessagePreview, Room } from "../../shared/types";
import { Avatar } from "../pixel/character";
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
  const nameOf = (botId: string | null) => bots.find((bot) => bot.id === botId)?.name ?? "Someone";

  const rows: Row[] = [
    ...rooms.map((room) => {
      const members = room.memberIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => bot !== undefined);
      return {
        id: room.id,
        name: room.name,
        fallback: members.length === 0 ? "Empty room" : members.map((bot) => bot.name).join(", "),
        faces: members.slice(0, 2),
        isRoom: true,
        lastMessage: room.lastMessage,
        sortAt: room.lastMessage?.createdAt ?? room.createdAt,
      };
    }),
    ...bots.map((bot) => ({
      id: bot.id,
      name: bot.name,
      fallback: bot.role,
      faces: [bot],
      isRoom: false,
      lastMessage: bot.lastMessage,
      sortAt: bot.lastMessage?.createdAt ?? bot.createdAt,
    })),
  ].sort((a, b) => b.sortAt - a.sortAt);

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
            <TeamIcon size={16} /> Room
          </button>
        )}
        <button type="button" className="btn btn-small" onClick={onHire}>
          <PlusIcon size={16} /> Adopt
        </button>
      </header>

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
          <span className="chatlist-preview">{hrBusy ? <em>typing…</em> : "Tell me who you need, and I'll find them"}</span>
        </span>
      </button>

      {rows.length === 0 ? (
        <div className="chatlist-empty">
          <p>No teammates yet.</p>
          <button type="button" className="btn btn-primary" onClick={onHire}>
            Ask {HR_BOT.name} to adopt your first
          </button>
        </div>
      ) : (
        <ul>
          {rows.map((row) => {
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
                      {row.isRoom && <span className="chatlist-tag">Room</span>}
                      {row.lastMessage && <time>{shortTime(row.lastMessage.createdAt)}</time>}
                    </span>
                    <span className="chatlist-preview">
                      {turn ? (
                        <em>{row.isRoom && turn.authorId ? `${nameOf(turn.authorId)} is typing…` : "typing…"}</em>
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

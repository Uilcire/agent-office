import type { Bot } from "../../shared/types";
import { Avatar } from "./Avatar";
import { PlusIcon } from "./Icons";

function shortTime(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** The messenger-style list of conversations, most recent first. */
export function ChatList({
  bots,
  streaming,
  unread,
  selectedBotId,
  onOpenBot,
  onHire,
}: {
  bots: Bot[];
  streaming: Record<string, string | undefined>;
  unread: Record<string, boolean | undefined>;
  selectedBotId: string | null;
  onOpenBot: (botId: string) => void;
  onHire: () => void;
}) {
  const sorted = [...bots].sort(
    (a, b) => (b.lastMessage?.createdAt ?? b.createdAt) - (a.lastMessage?.createdAt ?? a.createdAt),
  );

  return (
    <section className="chatlist" aria-label="Chats">
      <header className="chatlist-header">
        <h1>Chats</h1>
        <button type="button" className="btn btn-small" onClick={onHire}>
          <PlusIcon size={16} /> Hire
        </button>
      </header>

      {sorted.length === 0 ? (
        <div className="chatlist-empty">
          <p>No teammates yet.</p>
          <button type="button" className="btn btn-primary" onClick={onHire}>
            Hire your first teammate
          </button>
        </div>
      ) : (
        <ul>
          {sorted.map((bot) => {
            const typing = streaming[bot.id] !== undefined;
            return (
              <li key={bot.id}>
                <button
                  type="button"
                  className={`chatlist-row${bot.id === selectedBotId ? " is-selected" : ""}`}
                  onClick={() => onOpenBot(bot.id)}
                >
                  <Avatar config={bot.avatar} size={46} />
                  <span className="chatlist-text">
                    <span className="chatlist-top">
                      <strong>{bot.name}</strong>
                      {bot.lastMessage && <time>{shortTime(bot.lastMessage.createdAt)}</time>}
                    </span>
                    <span className="chatlist-preview">
                      {typing ? (
                        <em>typing…</em>
                      ) : bot.lastMessage ? (
                        `${bot.lastMessage.sender === "user" ? "You: " : ""}${bot.lastMessage.content}`
                      ) : (
                        bot.role
                      )}
                    </span>
                  </span>
                  {unread[bot.id] && <span className="unread-dot" aria-label="New reply" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

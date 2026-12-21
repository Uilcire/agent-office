import type { Bot, Room } from "../../shared/types";
import { Avatar } from "./Face";
import { PlusIcon } from "./Icons";
import { HR_BOT } from "../hr";
import { activityWord } from "../../shared/tools";

/** What a teammate is up to, as a short status pill. */
function statusOf(typing: boolean, unread: boolean, activity?: string): { label: string; tone: string } {
  if (typing) return { label: activityWord(activity), tone: "is-busy" };
  if (unread) return { label: "New reply", tone: "is-new" };
  return { label: "Available", tone: "is-free" };
}

function TeamCard({
  bot,
  typing,
  activity,
  unread,
  selected,
  onOpen,
}: {
  bot: Bot;
  typing: boolean;
  /** What the teammate is doing, such as "researching …". */
  activity?: string;
  unread: boolean;
  selected: boolean;
  onOpen: () => void;
}) {
  const status = statusOf(typing, unread, activity);
  const isHr = bot === HR_BOT;
  const last = bot.lastMessage
    ? `${bot.lastMessage.sender === "user" ? "You: " : ""}${bot.lastMessage.content}`
    : isHr
      ? "Tell me who you need and I will bring you candidates, or a whole team."
      : "No messages yet. Say hello!";
  return (
    <button
      type="button"
      className={`team-card${selected ? " is-selected" : ""}`}
      onClick={onOpen}
      aria-label={`${isHr ? "Hire through" : "Chat with"} ${bot.name}, ${bot.role}, ${status.label}`}
    >
      <span className="team-card-top">
        <span className="team-face">
          <Avatar config={bot.avatar} size={52} />
          <i className={`presence ${status.tone}`} aria-hidden="true" />
        </span>
        <span className="team-who">
          <strong>{bot.name}</strong>
          <span>{bot.role}</span>
        </span>
        <span className={`pill ${status.tone}`}>{status.label}</span>
      </span>
      <span className="team-last">{last}</span>
    </button>
  );
}

export function OfficeView({
  officeName,
  bots,
  rooms,
  typingBots,
  speaking,
  unread,
  selectedId,
  hrBusy,
  onOpenChat,
  onHire,
  onNewRoom,
  needsKey,
  onOpenSettings,
}: {
  officeName: string;
  bots: Bot[];
  rooms: Room[];
  /** Ids of bots that are writing a reply right now, in any chat. */
  typingBots: Map<string, string>;
  /** Per chat id: the bot that is talking there right now. */
  speaking: Record<string, string | null | undefined>;
  unread: Record<string, boolean | undefined>;
  /** The chat that is open beside the office, if any: a bot id or a room id. */
  selectedId: string | null;
  /** True while HR is writing in the hiring chat. */
  hrBusy: boolean;
  onOpenChat: (chatId: string) => void;
  /** Open the hiring chat with HR. */
  onHire: () => void;
  onNewRoom: () => void;
  /** True while no AI provider is saved, so every teammate gives demo replies. */
  needsKey: boolean;
  onOpenSettings: () => void;
}) {
  const working = bots.filter((bot) => typingBots.has(bot.id)).length;
  const count = bots.length + 1;

  return (
    <section className="office" aria-label={officeName}>
      <header className="office-head">
        <div>
          <h1>Office</h1>
          <p>
            {count} teammate{count === 1 ? "" : "s"}
            {working > 0 ? ` · ${working} working right now` : ""}
          </p>
        </div>
        <div className="office-actions">
          {bots.length > 0 && (
            <button type="button" className="btn" onClick={onNewRoom}>
              New task force
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onHire}>
            <PlusIcon size={18} />
            Hire a teammate
          </button>
        </div>
      </header>

      {needsKey && (
        <div className="key-banner" role="note">
          <span>
            <strong>Bring your own AI key.</strong> Teammates think with your own Claude, DeepSeek, OpenAI or other API key.
            Until you add one, they give canned demo replies.
          </span>
          <button type="button" className="btn btn-primary" onClick={onOpenSettings}>
            Add your API key
          </button>
        </div>
      )}

      <div className="team-grid">
        <TeamCard bot={HR_BOT} typing={hrBusy} unread={false} selected={selectedId === HR_BOT.id} onOpen={onHire} />
        {bots.map((bot) => (
          <TeamCard
            key={bot.id}
            bot={bot}
            typing={typingBots.has(bot.id)}
            activity={typingBots.get(bot.id)}
            unread={Boolean(unread[bot.id])}
            selected={bot.id === selectedId}
            onOpen={() => onOpenChat(bot.id)}
          />
        ))}
        <button type="button" className="team-card team-empty" onClick={onHire} aria-label={`Hire a teammate through ${HR_BOT.name}`}>
          <span className="team-empty-plus" aria-hidden="true">
            <PlusIcon size={22} />
          </span>
          <strong>Hire</strong>
        </button>
      </div>

      {bots.length > 0 && (
        <section className="rooms" aria-labelledby="rooms-title">
          <h2 id="rooms-title" className="rooms-title">
            Task forces
          </h2>
          <div className="rooms-row">
            {rooms.map((room) => {
              const members = room.memberIds
                .map((id) => bots.find((bot) => bot.id === id))
                .filter((bot): bot is Bot => bot !== undefined);
              const speaker = members.find((bot) => bot.id === speaking[room.id]);
              const live = speaking[room.id] !== undefined;
              const last = room.lastMessage;
              return (
                <button
                  key={room.id}
                  type="button"
                  className={`room-card${room.id === selectedId ? " is-selected" : ""}`}
                  onClick={() => onOpenChat(room.id)}
                  aria-label={`Open the task force ${room.name}${live ? ", in a meeting" : unread[room.id] ? ", new messages" : ""}`}
                >
                  <span className="face-row" aria-hidden="true">
                    {members.slice(0, 4).map((bot) => (
                      <Avatar key={bot.id} config={bot.avatar} size={34} className={`avatar${bot === speaker ? " is-speaking" : ""}`} />
                    ))}
                  </span>
                  <span className="room-card-text">
                    <strong>{room.name}</strong>
                    <span className={live ? "is-live" : undefined}>
                      {speaker
                        ? `${speaker.name} is talking`
                        : live
                          ? "Working together…"
                          : last
                            ? last.content
                            : `${members.length} teammate${members.length === 1 ? "" : "s"}`}
                    </span>
                  </span>
                  {unread[room.id] && <span className="unread-dot" aria-hidden="true" />}
                </button>
              );
            })}
            <button type="button" className="room-card room-card-new" onClick={onNewRoom}>
              <PlusIcon size={18} />
              New task force
            </button>
          </div>
        </section>
      )}
    </section>
  );
}

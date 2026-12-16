import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CLAUDE_MODELS, type Bot, type Message, type Provider, type Room } from "../../shared/types";
import { Avatar, characterName } from "../pixel/character";
import { PlantArt, WindowArt } from "../pixel/props";
import { PixelCanvas } from "../pixel/sprite";
import { isNotice, type ChatEntry, type Turn } from "../store";
import { DictationButton } from "./DictationButton";
import { BackIcon, BroomIcon, CloseIcon, PencilIcon, PlayIcon, StopIcon } from "./Icons";
import { DeskArt, moodFor } from "./Office";
import { RoomScene } from "./RoomScene";

const NOTE_LABELS: Record<NonNullable<Message["note"]>, string> = {
  stopped: "Stopped early",
  truncated: "Cut off at the length limit",
  refused: "The model declined to continue",
  demo: "Demo reply",
};

const DM_STARTERS = ["Introduce yourself", "What can you help me with?", "What should I ask you first?"];
/** Quick replies offered under a conversation that has started. */
const DM_QUICK = ["Shorter", "Tell me more", "Why does that work?"];
const ROOM_STARTERS = [
  "Everyone, introduce yourselves in one line",
  "What should we work on today?",
  "Debate: is a hot dog a sandwich?",
];

/** The chat that is open: one teammate, or a room with its members in seat order. */
export type OpenChat = { kind: "dm"; bot: Bot } | { kind: "room"; room: Room; members: Bot[] };

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const BotText = memo(function BotText({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children, href }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </Markdown>
    </div>
  );
});

/** A reply, finished or still being written. In a room it carries the author's name. */
function BotRow({
  author,
  showName,
  text,
  message,
}: {
  author: Bot | null;
  showName: boolean;
  /** The text so far; empty while the author has not written anything yet. */
  text: string;
  /** The saved message, once the reply is finished. */
  message: Message | null;
}) {
  if (!text) {
    // Nothing written yet: a typing indicator rather than an empty bubble.
    return (
      <div className="typing-row" role="status">
        <span className="typing-bubble px" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {author?.name ?? "A teammate"} is typing
      </div>
    );
  }
  return (
    <div className="msg msg-bot">
      {author ? <Avatar config={author.avatar} size={44} /> : <span className="avatar avatar-gone" />}
      <div className="msg-body">
        {showName && <div className="msg-author">{author?.name ?? "Former teammate"}</div>}
        <div className="msg-bubble px">
          <BotText text={text} />
        </div>
        {message && (
          <div className="msg-meta">
            {timeLabel(message.createdAt)}
            {message.note && <span className="msg-note">{NOTE_LABELS[message.note]}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatPane({
  chat,
  bots,
  providers,
  entries,
  turn,
  error,
  docked,
  onSend,
  onStop,
  onClose,
  onEdit,
  onClear,
  onOpenSettings,
}: {
  chat: OpenChat;
  /** Everyone in the office, to put names and faces on room messages. */
  bots: Bot[];
  providers: Provider[];
  entries: ChatEntry[] | undefined;
  /** The reply in progress; undefined when nobody is replying. */
  turn: Turn | undefined;
  error: string | undefined;
  /** True when the pane sits beside the office floor rather than filling the view. */
  docked: boolean;
  onSend: (content: string | null) => Promise<boolean>;
  onStop: () => void;
  onClose: () => void;
  onEdit: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [dictationNote, setDictationNote] = useState<{ text: string; error: boolean } | null>(null);
  const hour = new Date().getHours();
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);

  const isRoom = chat.kind === "room";
  const chatId = isRoom ? chat.room.id : chat.bot.id;
  const title = isRoom ? chat.room.name : chat.bot.name;
  const members = isRoom ? chat.members : [chat.bot];
  const busy = turn !== undefined;
  const speaker = turn?.authorId ? (bots.find((bot) => bot.id === turn.authorId) ?? null) : null;
  const demoCount = members.filter((bot) => bot.providerId === null).length;

  let subtitle: string;
  /** What the teammate thinks with, shown on hover. */
  let brain: string | undefined;
  if (isRoom) {
    subtitle = members.length === 0 ? "Nobody here yet" : members.map((bot) => bot.name).join(", ");
  } else {
    const provider = providers.find((p) => p.id === chat.bot.providerId);
    const model = CLAUDE_MODELS.find((m) => m.id === chat.bot.model)?.label.replace("Claude ", "") ?? chat.bot.model;
    subtitle = `${chat.bot.role} · ${characterName(chat.bot.avatar)}`;
    brain = provider ? `Thinks with ${provider.name} · ${model}` : "Demo mode";
  }

  // Start each chat with an empty draft, at the bottom of the history.
  useEffect(() => {
    setDraft("");
    setDictationNote(null);
    stickToBottom.current = true;
  }, [chatId]);

  // Follow new text while the reader is at the bottom; leave them alone if they scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [entries, turn, error, chatId]);

  // Grow the input with its text, up to a limit.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    // scrollHeight leaves out the borders, which the box height includes.
    const borders = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(el.scrollHeight + borders, 168)}px`;
  }, [draft]);

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || busy) return;
    setDraft("");
    stickToBottom.current = true;
    const reached = await onSend(trimmed);
    if (!reached) setDraft((current) => (current === "" ? trimmed : current));
  };

  const keepGoing = () => {
    if (busy) return;
    stickToBottom.current = true;
    void onSend(null);
  };

  const mention = (bot: Bot) => {
    setDraft((current) => `${current}${current === "" || current.endsWith(" ") ? "" : " "}@${bot.name} `);
    input.current?.focus();
  };

  const addDictation = (text: string) => {
    setDraft((current) => (current.trim() === "" ? text : `${current.replace(/\s+$/, "")} ${text}`));
    input.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends with a physical keyboard. On touch screens Enter adds a new
    // line, because the on-screen keyboard has no Shift+Enter.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (event.key === "Enter" && !event.shiftKey && !touch && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit(draft);
    }
  };

  const hasMessages = entries?.some((entry) => !isNotice(entry)) ?? false;
  const empty = entries !== undefined && entries.length === 0 && !busy;
  const placeholder = isRoom ? "Message the room, or @name" : `Message ${title}`;

  return (
    <section className={`chat${docked ? " is-docked" : ""}${isRoom ? " is-room" : ""}`} aria-label={`Chat: ${title}`}>
      <header className="chat-header">
        <button type="button" className="icon-btn chat-back" onClick={onClose} aria-label="Back">
          <BackIcon />
        </button>
        <div className="chat-title" title={brain}>
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onEdit}
          aria-label={`Edit ${title}`}
          title={isRoom ? "Edit room" : "Edit teammate"}
        >
          <PencilIcon size={19} />
        </button>
        <button type="button" className="btn btn-small chat-clear" onClick={onClear} aria-label="Clear this chat">
          <BroomIcon size={16} />
          <span>Clear chat</span>
        </button>
        <button type="button" className="icon-btn chat-close" onClick={onClose} aria-label="Close chat" title="Close">
          <CloseIcon size={19} />
        </button>
      </header>

      {!isRoom && (
        <div className="chat-strip" aria-hidden="true">
          <PixelCanvas width={30} height={24} className="chat-strip-window">
            <WindowArt hour={hour} />
          </PixelCanvas>
          <PixelCanvas width={16} height={26} className="chat-strip-plant">
            <PlantArt />
          </PixelCanvas>
          <div className="chat-strip-desk">
            <DeskArt bot={chat.bot} busy={busy} mood={busy ? "happy" : moodFor(false, hour)} />
          </div>
        </div>
      )}

      {isRoom && (
        <div className="chat-stage">
          <RoomScene name={chat.room.name} members={members} speakingId={turn?.authorId ?? null} onPick={mention} />
        </div>
      )}

      {demoCount > 0 && (
        <button type="button" className="chat-banner" onClick={onOpenSettings}>
          {isRoom
            ? `${demoCount === members.length ? "Everyone here is" : `${demoCount} of ${members.length} here ${demoCount === 1 ? "is" : "are"}`} in demo mode, with canned replies. `
            : "Demo mode: replies are canned until this teammate has an AI provider. "}
          <u>Open Settings</u>
        </button>
      )}

      <div
        className="chat-scroll"
        ref={scroller}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {entries === undefined && !error && <p className="chat-status">Loading the conversation…</p>}

        {empty && (
          <div className="chat-empty">
            <h2>{isRoom ? "The room is ready" : `Say hi to ${title}`}</h2>
            <p>
              {isRoom
                ? "Whoever is most relevant answers first, and the others join in only if they have something to add. Write @name to ask someone directly."
                : chat.bot.role}
            </p>
            {members.length > 0 && (
              <div className="chat-starters">
                {(isRoom ? ROOM_STARTERS : DM_STARTERS).map((starter) => (
                  <button key={starter} type="button" className="chip" onClick={() => void submit(starter)}>
                    {starter}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {entries?.map((entry) => {
          if (isNotice(entry)) {
            return (
              <p key={entry.id} className={`chat-notice${entry.tone === "error" ? " is-error" : ""}`}>
                {entry.notice}
              </p>
            );
          }
          if (entry.sender === "user") {
            return (
              <div key={entry.id} className="msg msg-user">
                <div className="msg-body">
                  <div className="msg-bubble px">{entry.content}</div>
                  <div className="msg-meta">{timeLabel(entry.createdAt)}</div>
                </div>
              </div>
            );
          }
          const author = bots.find((bot) => bot.id === entry.authorId) ?? null;
          return <BotRow key={entry.id} author={author} showName={isRoom} text={entry.content} message={entry} />;
        })}

        {busy && speaker && <BotRow author={speaker} showName={isRoom} text={turn.text} message={null} />}

        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
      </div>

      {hasMessages && !busy && members.length > 0 && (
        <div className="chat-actions">
          {isRoom ? (
            <button type="button" className="chip" onClick={keepGoing}>
              <PlayIcon size={14} /> Let them keep talking
            </button>
          ) : (
            DM_QUICK.map((reply) => (
              <button key={reply} type="button" className="chip" onClick={() => void submit(reply)}>
                {reply}
              </button>
            ))
          )}
        </div>
      )}

      {dictationNote && (
        <p className={`composer-note${dictationNote.error ? " is-error" : ""}`} role={dictationNote.error ? "alert" : "status"}>
          {dictationNote.text}
        </p>
      )}

      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(draft);
        }}
      >
        <textarea
          className="px"
          ref={input}
          rows={1}
          value={draft}
          placeholder={placeholder}
          aria-label={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <DictationButton key={chatId} providers={providers} onText={addDictation} onNote={setDictationNote} />
        {busy ? (
          <button type="button" className="send-btn pxb is-stop" onClick={onStop} aria-label="Stop the replies">
            <StopIcon size={16} />
            <span>Stop</span>
          </button>
        ) : (
          <button type="submit" className="send-btn pxb" disabled={draft.trim() === ""}>
            Send
          </button>
        )}
      </form>
    </section>
  );
}

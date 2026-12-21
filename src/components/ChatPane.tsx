import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import Markdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { CLAUDE_MODELS, HR_CHAT_ID, HR_ROOM_NAME, type Bot, type Message, type Provider, type Room } from "../../shared/types";
import { HR_BOT } from "../hr";
import { Avatar, characterName } from "./Face";
import { isNotice, type ChatEntry, type Turn } from "../store";
import { ChatComposer } from "./ChatComposer";
import { BackIcon, BroomIcon, CloseIcon, PencilIcon, PlayIcon } from "./Icons";
import { RoomScene } from "./RoomScene";
import { RoleBar, RoleScreen } from "./RoleScreen";
import { roleKindOf } from "../../shared/roles";
import { fileLinkTarget, filesMentioned } from "../../shared/tools";
import { api } from "../api";
import { useOpenFile } from "../fileLinks";
import { FileIcon } from "./Icons";
import { rehypeTableLabels } from "../markdownTables";
import { RecapView } from "./RecapView";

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

/** Keeps file: links (to workspace files) that the default rules would drop. */
const keepFileLinks = (url: string) => (url.startsWith("file:") ? url : defaultUrlTransform(url));

export const BotText = memo(function BotText({ text }: { text: string }) {
  const openFile = useOpenFile();
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeTableLabels]}
        urlTransform={keepFileLinks}
        components={{
          // Tables sit in a box that measures its own width: when it is narrow,
          // a wide table turns into one card per row (see .md-table in the CSS).
          table: ({ node: _node, children, ...props }) => (
            <div className="md-table">
              <table {...props}>{children}</table>
            </div>
          ),
          a: ({ children, href }) => {
            const path = fileLinkTarget(href);
            if (path) {
              return (
                <button type="button" className="file-link" onClick={() => openFile?.(path)} title={`Open ${path}`}>
                  {children}
                </button>
              );
            }
            return (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            );
          },
        }}
      >
        {text}
      </Markdown>
    </div>
  );
});

/** Cards for the workspace files a reply wrote or mentions; each opens its file. */
function FileCards({ paths }: { paths: string[] }) {
  const openFile = useOpenFile();
  if (paths.length === 0 || !openFile) return null;
  return (
    <div className="file-cards">
      {paths.map((path) => {
        const cut = path.lastIndexOf("/");
        return (
          <button key={path} type="button" className="file-card" onClick={() => openFile(path)}>
            <span className="files-icon">
              <FileIcon size={18} />
            </span>
            <span className="file-card-text">
              <strong>{path.slice(cut + 1)}</strong>
              <span>{cut >= 0 ? `${path.slice(0, cut + 1)} · ` : ""}Open in Files</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** HR as the author of a brief in a task force. */
const HR_SPEAKER: Bot = { ...HR_BOT, name: HR_ROOM_NAME };

/** A reply, finished or still being written. In a room it carries the author's name. */
function BotRow({
  id,
  author,
  showName,
  text,
  message,
  activity,
  files = [],
}: {
  /** The element id, so the Recap can scroll to this message. */
  id?: string;
  /** Workspace paths, to show a card for each file the reply mentions. */
  files?: string[];
  author: Bot | null;
  showName: boolean;
  /** What the author is doing with a tool, shown while they work. */
  activity?: string;
  /** The text so far; empty while the author has not written anything yet. */
  text: string;
  /** The saved message, once the reply is finished. */
  message: Message | null;
}) {
  const typing = (
    <div className="typing-row" role="status">
      <span className="typing-bubble px" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {author?.name ?? "A teammate"} is {activity ?? "working"}…
    </div>
  );
  // Nothing written yet: a typing indicator rather than an empty bubble.
  if (!text) return typing;
  return (
    <>
    <div className="msg msg-bot" id={id}>
      {author ? <Avatar config={author.avatar} size={34} /> : <span className="avatar avatar-gone" />}
      <div className="msg-body">
        {showName && <div className="msg-author">{author?.name ?? "Former teammate"}</div>}
        <div className="msg-bubble">
          <BotText text={text} />
        </div>
        {message && <FileCards paths={filesMentioned(text, files)} />}
        {message && (
          <div className="msg-meta">
            {timeLabel(message.createdAt)}
            {message.note && <span className="msg-note">{NOTE_LABELS[message.note]}</span>}
          </div>
        )}
      </div>
    </div>
    {activity && typing}
    </>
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
  const [files, setFiles] = useState<string[]>([]);
  /** The chat whose teammate's role screen is showing in place of the chat. */
  const [roleFor, setRoleFor] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  /** In a task force: the Recap of who said what to whom, or the full chat. */
  const [view, setView] = useState<"chat" | "recap">("chat");
  /** A message to scroll to and flash once the full chat is showing. */
  const [focusId, setFocusId] = useState<string | null>(null);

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

  // The workspace's paths, so replies that mention a file get a card for it. Teammates
  // write files as they reply, so look again whenever a message lands.
  const messageCount = entries?.length ?? 0;
  useEffect(() => {
    let live = true;
    api
      .files()
      .then((list) => live && setFiles(list.map((f) => f.path)))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [chatId, messageCount]);

  // Start each chat with an empty draft, at the bottom of the history.
  useEffect(() => {
    setDraft("");
    stickToBottom.current = true;
    setFocusId(null);
  }, [chatId]);

  // A task force opens on its Recap when teammates said several things since the
  // user last wrote; otherwise on the chat. Decided once per chat, when it loads.
  const loaded = entries !== undefined;
  useEffect(() => {
    if (!isRoom || !loaded) {
      setView("chat");
      return;
    }
    const saved = (entries ?? []).filter((entry): entry is Message => !isNotice(entry));
    const lastUser = saved.map((m) => m.sender).lastIndexOf("user");
    const since = saved.slice(lastUser + 1).filter((m) => m.sender === "bot").length;
    setView(since >= 3 && !busy ? "recap" : "chat");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId, loaded]);

  // After "Read it in the chat": scroll to that message and flash it.
  useLayoutEffect(() => {
    if (view !== "chat" || !focusId) return;
    const el = document.getElementById(`msg-${focusId}`);
    if (!el) return;
    stickToBottom.current = false;
    el.scrollIntoView({ block: "center" });
    el.classList.add("is-flash");
    const timer = window.setTimeout(() => el.classList.remove("is-flash"), 1600);
    setFocusId(null);
    return () => window.clearTimeout(timer);
  }, [view, focusId]);

  // Follow new text while the reader is at the bottom; leave them alone if they scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [entries, turn, error, chatId]);


  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed) return;
    setDraft("");
    stickToBottom.current = true;
    setView("chat");
    const reached = await onSend(trimmed);
    if (!reached) setDraft((current) => (current === "" ? trimmed : current));
  };

  const keepGoing = () => {
    if (busy) return;
    stickToBottom.current = true;
    setView("chat");
    void onSend(null);
  };

  const mention = (bot: Bot) => {
    setDraft((current) => `${current}${current === "" || current.endsWith(" ") ? "" : " "}@${bot.name} `);
    input.current?.focus();
  };



  const hasMessages = entries?.some((entry) => !isNotice(entry)) ?? false;
  const empty = entries !== undefined && entries.length === 0 && !busy;
  const placeholder = busy
    ? isRoom
      ? "Steer the task force while they work"
      : `Steer ${title} while they work`
    : isRoom
      ? "Message the task force, or @name"
      : `Message ${title}`;

  const roleKind = isRoom ? null : roleKindOf(chat.bot.role);
  if (!isRoom && roleKind && roleFor === chatId) {
    return (
      <section className={`chat${docked ? " is-docked" : ""}`} aria-label={`${title}'s workspace`}>
        <RoleScreen
          bot={chat.bot}
          kind={roleKind}
          busy={turn !== undefined}
          refreshKey={`${entries?.length ?? 0}:${turn ? 1 : 0}`}
          onBack={() => setRoleFor(null)}
          onSend={(content) => {
            setRoleFor(null);
            void onSend(content);
          }}
        />
      </section>
    );
  }

  return (
    <section className={`chat${docked ? " is-docked" : ""}${isRoom ? " is-room" : ""}`} aria-label={`Chat: ${title}`}>
      <header className="chat-header">
        <button type="button" className="icon-btn chat-back" onClick={onClose} aria-label="Back">
          <BackIcon />
        </button>
        {!isRoom && <Avatar config={chat.bot.avatar} size={40} />}
        <div className="chat-title" title={brain}>
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onEdit}
          aria-label={`Edit ${title}`}
          title={isRoom ? "Edit task force" : "Edit teammate"}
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

      {!isRoom && roleKind && <RoleBar bot={chat.bot} kind={roleKind} onOpen={() => setRoleFor(chatId)} />}

      {isRoom && (
        <div className="chat-tabs" role="tablist" aria-label="View">
          {(["recap", "chat"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={view === tab}
              className={`chat-tab${view === tab ? " is-on" : ""}`}
              onClick={() => setView(tab)}
            >
              {tab === "recap" ? "Recap" : "Full chat"}
            </button>
          ))}
        </div>
      )}

      {isRoom && view === "recap" && (
        <RecapView
          roomId={chatId}
          members={members}
          bots={bots}
          messages={(entries ?? []).filter((entry): entry is Message => !isNotice(entry))}
          busy={busy}
          onOpenMessage={(id) => {
            setFocusId(id);
            setView("chat");
          }}
        />
      )}

      {isRoom && view === "chat" && (
        <div className="chat-stage">
          <RoomScene name={chat.room.name} members={members} speakingId={turn?.authorId ?? null} onPick={mention} />
        </div>
      )}

      {demoCount > 0 && (!isRoom || view === "chat") && (
        <button type="button" className="chat-banner" onClick={onOpenSettings}>
          {isRoom
            ? `${demoCount === members.length ? "Everyone here is" : `${demoCount} of ${members.length} here ${demoCount === 1 ? "is" : "are"}`} in demo mode, with canned replies. `
            : "Demo mode: replies are canned until this teammate has an AI provider. "}
          <u>Open Settings</u>
        </button>
      )}

      {(!isRoom || view === "chat") && (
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
            <h2>{isRoom ? "The task force is ready" : `Say hi to ${title}`}</h2>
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
              <div key={entry.id} className="msg msg-user" id={`msg-${entry.id}`}>
                <div className="msg-body">
                  <div className="msg-bubble">{entry.content}</div>
                  <div className="msg-meta">{timeLabel(entry.createdAt)}</div>
                </div>
              </div>
            );
          }
          // HR speaks in a task force only to brief a team it has just hired.
          const author = entry.authorId === HR_CHAT_ID ? HR_SPEAKER : (bots.find((bot) => bot.id === entry.authorId) ?? null);
          return <BotRow key={entry.id} id={`msg-${entry.id}`} author={author} showName={isRoom} text={entry.content} message={entry} files={files} />;
        })}

        {busy && speaker && <BotRow author={speaker} showName={isRoom} text={turn.text} message={null} activity={turn.activity} />}

        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
      </div>
      )}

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

      <ChatComposer
        key={chatId}
        draft={draft}
        onChangeDraft={setDraft}
        onSubmit={(text) => void submit(text)}
        busy={busy}
        onStop={onStop}
        placeholder={placeholder}
        providers={providers}
        inputRef={input}
      />
    </section>
  );
}

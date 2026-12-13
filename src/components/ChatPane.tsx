import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { MODELS, type Bot, type Message } from "../../shared/types";
import { Avatar } from "./Avatar";
import { BackIcon, BroomIcon, CloseIcon, PencilIcon, SendIcon, StopIcon } from "./Icons";

const NOTE_LABELS: Record<NonNullable<Message["note"]>, string> = {
  stopped: "Stopped early",
  truncated: "Cut off at the length limit",
  refused: "The model declined to continue",
  demo: "Demo reply",
};

const STARTERS = ["Introduce yourself", "What can you help me with?", "What should I ask you first?"];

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

function MessageRow({ bot, message }: { bot: Bot; message: Message }) {
  const mine = message.sender === "user";
  return (
    <div className={`msg ${mine ? "msg-user" : "msg-bot"}`}>
      {!mine && <Avatar config={bot.avatar} size={34} />}
      <div className="msg-body">
        <div className="msg-bubble">{mine ? message.content : <BotText text={message.content} />}</div>
        <div className="msg-meta">
          {timeLabel(message.createdAt)}
          {message.note && <span className="msg-note">{NOTE_LABELS[message.note]}</span>}
        </div>
      </div>
    </div>
  );
}

export function ChatPane({
  bot,
  messages,
  streamingText,
  error,
  hasKey,
  docked,
  onSend,
  onStop,
  onClose,
  onEdit,
  onClear,
  onOpenSettings,
}: {
  bot: Bot;
  messages: Message[] | undefined;
  /** Text of the reply in progress; undefined when the bot is not replying. */
  streamingText: string | undefined;
  error: string | undefined;
  hasKey: boolean;
  /** True when the pane sits beside the office floor rather than filling the view. */
  docked: boolean;
  onSend: (content: string) => Promise<boolean>;
  onStop: () => void;
  onClose: () => void;
  onEdit: () => void;
  onClear: () => void;
  onOpenSettings: () => void;
}) {
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const busy = streamingText !== undefined;
  const model = MODELS.find((m) => m.id === bot.model);

  // Start each chat with an empty draft, at the bottom of the history.
  useEffect(() => {
    setDraft("");
    stickToBottom.current = true;
  }, [bot.id]);

  // Follow new text while the reader is at the bottom; leave them alone if they scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, streamingText, error, bot.id]);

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

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends with a physical keyboard. On touch screens Enter adds a new
    // line, because the on-screen keyboard has no Shift+Enter.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (event.key === "Enter" && !event.shiftKey && !touch && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit(draft);
    }
  };

  const empty = messages !== undefined && messages.length === 0 && !busy;

  return (
    <section className={`chat${docked ? " is-docked" : ""}`} aria-label={`Chat with ${bot.name}`}>
      <header className="chat-header">
        <button type="button" className="icon-btn chat-back" onClick={onClose} aria-label="Back">
          <BackIcon />
        </button>
        <Avatar config={bot.avatar} size={42} />
        <div className="chat-title">
          <strong>{bot.name}</strong>
          <span>
            {bot.role}
            {model && <em> · {model.label.replace("Claude ", "")}</em>}
          </span>
        </div>
        <button type="button" className="icon-btn" onClick={onEdit} aria-label={`Edit ${bot.name}`} title="Edit teammate">
          <PencilIcon size={19} />
        </button>
        <button type="button" className="icon-btn" onClick={onClear} aria-label="Clear this chat" title="Clear chat">
          <BroomIcon size={19} />
        </button>
        <button type="button" className="icon-btn chat-close" onClick={onClose} aria-label="Close chat" title="Close">
          <CloseIcon size={19} />
        </button>
      </header>

      {!hasKey && (
        <button type="button" className="chat-banner" onClick={onOpenSettings}>
          Demo mode: replies are canned until you add an API key. <u>Open Settings</u>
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
        {messages === undefined && !error && <p className="chat-status">Loading the conversation…</p>}

        {empty && (
          <div className="chat-empty">
            <Avatar config={bot.avatar} size={96} />
            <h2>Say hi to {bot.name}</h2>
            <p>{bot.role}</p>
            <div className="chat-starters">
              {STARTERS.map((starter) => (
                <button key={starter} type="button" className="chip" onClick={() => void submit(starter)}>
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages?.map((message) => <MessageRow key={message.id} bot={bot} message={message} />)}

        {busy && (
          <div className="msg msg-bot">
            <Avatar config={bot.avatar} size={34} />
            <div className="msg-body">
              <div className="msg-bubble">
                {streamingText ? (
                  <BotText text={streamingText} />
                ) : (
                  <span className="typing-dots" aria-label={`${bot.name} is typing`}>
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(draft);
        }}
      >
        <textarea
          ref={input}
          rows={1}
          value={draft}
          placeholder={`Message ${bot.name}`}
          aria-label={`Message ${bot.name}`}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {busy ? (
          <button type="button" className="send-btn is-stop" onClick={onStop} aria-label="Stop the reply">
            <StopIcon />
          </button>
        ) : (
          <button type="submit" className="send-btn" disabled={draft.trim() === ""} aria-label="Send">
            <SendIcon />
          </button>
        )}
      </form>
    </section>
  );
}

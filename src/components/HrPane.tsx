import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  CLAUDE_MODELS,
  DEFAULT_CLAUDE_MODEL,
  HR_GREETING,
  HR_NAME,
  LIMITS,
  PROVIDER_PRESETS,
  type AvatarConfig,
  type Candidate,
  type Provider,
  type Resume,
} from "../../shared/types";
import { ApiError, api } from "../api";
import { HR_AVATAR, type Hr, type HrBrain, type HrMessage, type HrSaid } from "../hr";
import { Avatar, characterName } from "./Face";
import { LookPickers, LookPreview, StaffBadge, SurpriseButton, shuffled } from "./Look";
import { ChatComposer } from "./ChatComposer";
import { Modal } from "./Modal";
import { BackIcon, BroomIcon, CloseIcon, DiceIcon } from "./Icons";

const STARTERS = [
  "A blunt editor for my essays",
  "Someone who helps me debug Python",
  "A team to build an iPhone habit tracker",
];

function HrText({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
    </div>
  );
}

function TypingRow({ label }: { label: string }) {
  return (
    <div className="typing-row" role="status">
      <span className="typing-bubble px" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {label}
    </div>
  );
}

function HrRow({ text, id, children }: { text: string | null; id?: string; children?: React.ReactNode }) {
  return (
    <div className="msg msg-bot" data-message={id}>
      <Avatar config={HR_AVATAR} size={34} />
      <div className="msg-body">
        {text && (
          <div className="msg-bubble">
            <HrText text={text} />
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/** The sections of a resume. Also used where a hired teammate's resume is shown. */
export function ResumeSections({ resume }: { resume: Resume }) {
  const sections: [string, string[]][] = [
    ["Can do", resume.capabilities],
    ["Skills", resume.skills],
    ["Qualities", resume.qualities],
    ["Access", resume.access ?? []],
  ];
  return (
    <>
      {resume.summary && <p className="resume-summary">{resume.summary}</p>}
      {sections.map(
        ([title, list]) =>
          list.length > 0 && (
            <div key={title} className="resume-section">
              <h4>{title}</h4>
              <ul>
                {list.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ),
      )}
      {resume.screening && (
        <div className="resume-section resume-screening">
          <h4>HR screening</h4>
          <p>{resume.screening}</p>
        </div>
      )}
    </>
  );
}

/** A candidate HR proposes, with the button that hires them. */
function ResumeCard({
  candidate,
  avatar,
  tag,
  folded,
  hired,
  disabled,
  onShuffle,
  onLook,
  onHire,
  onOpen,
}: {
  candidate: Candidate;
  avatar: AvatarConfig;
  /** The small label above the name, such as "Option 2 of 3". */
  tag: string;
  /** True when the card sits beside others: the full file then starts folded away. */
  folded: boolean;
  /** True once this candidate has been hired. */
  hired: boolean;
  /** True while HR is writing, when hiring has to wait. */
  disabled: boolean;
  onShuffle: () => void;
  /** Set a look picked by hand. */
  onLook: (look: AvatarConfig) => void;
  onHire: () => Promise<void>;
  /** Open the chat with this candidate once they are hired. */
  onOpen: () => void;
}) {
  const [hiring, setHiring] = useState(false);
  const [styling, setStyling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hire = async () => {
    if (hiring) return;
    setHiring(true);
    setError(null);
    try {
      await onHire();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not hire. Try again.");
    }
    // The card is still there after a hire when the candidate is one of a team.
    setHiring(false);
  };

  const file = (
    <>
      <ResumeSections resume={{ ...candidate.resume, summary: "" }} />
      <details className="resume-brief">
        <summary>The brief {candidate.name} will work from</summary>
        <p>{candidate.personality}</p>
      </details>
    </>
  );

  return (
    <article className={`resume${hired ? " is-hired" : ""}`} aria-label={`Candidate file: ${candidate.name}, ${candidate.role}`}>
      <header className="resume-head">
        <div className="resume-face">
          <Avatar config={avatar} size={folded ? 52 : 66} />
          {!hired && (
            <button type="button" className="icon-btn px" onClick={onShuffle} aria-label="Shuffle their look" title="Shuffle look">
              <DiceIcon size={16} />
            </button>
          )}
        </div>
        <div className="resume-title">
          <span className="resume-tag">{tag}</span>
          <strong>{candidate.name}</strong>
          <span>{folded ? candidate.role : `${candidate.role} · ${characterName(avatar)}`}</span>
          {!hired && !folded && (
            <button type="button" className="link-btn" onClick={() => setStyling(true)}>
              Customise their look
            </button>
          )}
        </div>
      </header>
      {styling && (
        <LookDialog
          name={candidate.name}
          role={candidate.role}
          look={avatar}
          onDone={(look) => {
            onLook(look);
            setStyling(false);
          }}
          onClose={() => setStyling(false)}
        />
      )}
      {candidate.angle && <p className="resume-angle">{candidate.angle}</p>}
      {candidate.resume.summary && <p className="resume-summary">{candidate.resume.summary}</p>}
      {folded ? (
        <details className="resume-more">
          <summary>See {candidate.name}'s full file</summary>
          {!hired && (
            <button type="button" className="link-btn" onClick={() => setStyling(true)}>
              Customise their look
            </button>
          )}
          {file}
        </details>
      ) : (
        file
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <footer className="resume-foot">
        {hired ? (
          <>
            <span className="resume-hired">Hired</span>
            <button type="button" className="btn" onClick={onOpen}>
              Chat with {candidate.name}
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => void hire()} disabled={hiring || disabled}>
            {hiring ? "Hiring…" : `Hire ${candidate.name}`}
          </button>
        )}
      </footer>
    </article>
  );
}

/** Under a team's cards: hire everyone at once, then open their task force. */
function TeamBar({
  name,
  size,
  left,
  ready,
  disabled,
  onHireTeam,
  onOpen,
}: {
  /** The task force's name. */
  name: string;
  size: number;
  /** How many of the team are not hired yet. */
  left: number;
  /** True once the task force exists. */
  ready: boolean;
  disabled: boolean;
  onHireTeam: () => Promise<void>;
  onOpen: () => void;
}) {
  const [hiring, setHiring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hire = async () => {
    if (hiring) return;
    setHiring(true);
    setError(null);
    try {
      await onHireTeam();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not hire everyone. Try again.");
    }
    setHiring(false);
  };

  return (
    <div className="team-bar">
      <div className="team-bar-text">
        <strong>{name}</strong>
        <span>
          {left === 0
            ? "Everyone is hired and in this task force."
            : ready
              ? `${size - left} of ${size} hired and in this task force.`
              : `A team of ${size}. Hiring them puts them in a task force together.`}
        </span>
        {error && (
          <span className="form-error" role="alert">
            {error}
          </span>
        )}
      </div>
      {left > 0 && (
        <button type="button" className="btn btn-primary" onClick={() => void hire()} disabled={hiring || disabled}>
          {hiring ? "Hiring…" : left === size ? `Hire all ${size}` : `Hire the other ${left}`}
        </button>
      )}
      {ready && (
        <button type="button" className={left === 0 ? "btn btn-primary" : "btn"} onClick={onOpen}>
          Open task force
        </button>
      )}
    </div>
  );
}

/** Pick a candidate's look by hand, with the same controls as the hiring form. */
function LookDialog({
  name,
  role,
  look: initial,
  onDone,
  onClose,
}: {
  name: string;
  role: string;
  look: AvatarConfig;
  onDone: (look: AvatarConfig) => void;
  onClose: () => void;
}) {
  const [look, setLook] = useState(initial);
  return (
    <Modal
      title={`Customise ${name}`}
      subtitle="Pick a character for this desk. HR keeps the rest of the resume."
      size="wide"
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onDone(look)}>
            Done
          </button>
        </>
      }
    >
      <div className="hire-layout">
        <aside className="hire-aside">
          <LookPreview look={look} name={name} role={role} />
          <SurpriseButton onShuffle={() => setLook((current) => shuffled(current))} />
          <StaffBadge look={look} name={name} role={role} />
        </aside>
        <div className="hire-panel">
          <LookPickers look={look} onChange={setLook} />
        </div>
      </div>
    </Modal>
  );
}

/** Picks the provider and model HR thinks with. */
function BrainPicker({ providers, brain, onChange }: { providers: Provider[]; brain: HrBrain; onChange: (brain: HrBrain) => void }) {
  const provider = providers.find((p) => p.id === brain.providerId) ?? null;
  const usesClaude = provider?.kind === "anthropic";
  const [offered, setOffered] = useState<string[]>([]);
  const example = PROVIDER_PRESETS.find((preset) => preset.baseUrl === provider?.baseUrl)?.modelExample ?? "model-id";

  // Other providers publish their own model lists; fetch the chosen one's.
  useEffect(() => {
    setOffered([]);
    if (!provider || provider.kind === "anthropic") return;
    let current = true;
    api
      .providerModels(provider.id)
      .then((result) => current && setOffered(result.models))
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [provider?.id, provider?.kind]);

  const pickProvider = (id: string) => {
    const next = providers.find((p) => p.id === id);
    if (next) onChange({ providerId: next.id, model: next.kind === "anthropic" ? DEFAULT_CLAUDE_MODEL : "" });
  };

  return (
    <div className="hr-brain">
      <label>
        <span>{HR_NAME} thinks with</span>
        <select value={provider?.id ?? ""} onChange={(event) => pickProvider(event.target.value)}>
          {providers.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      {usesClaude ? (
        <select
          aria-label="Model"
          value={brain.model}
          onChange={(event) => onChange({ providerId: brain.providerId, model: event.target.value })}
        >
          {!CLAUDE_MODELS.some((option) => option.id === brain.model) && brain.model !== "" && (
            <option value={brain.model}>{brain.model}</option>
          )}
          {CLAUDE_MODELS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label.replace("Claude ", "")}
            </option>
          ))}
        </select>
      ) : (
        <>
          <input
            aria-label="Model"
            value={brain.model}
            maxLength={LIMITS.model}
            list="hr-models"
            placeholder={`Model, e.g. ${example}`}
            onChange={(event) => onChange({ providerId: brain.providerId, model: event.target.value })}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          <datalist id="hr-models">
            {offered.map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
        </>
      )}
    </div>
  );
}

/** The hiring chat: the user tells HR who they need, and hires the candidate HR writes up. */
export function HrPane({
  hr,
  providers,
  docked,
  onHire,
  onHireTeam,
  onOpenChat,
  onUseForm,
  onClose,
  onOpenSettings,
}: {
  hr: Hr;
  providers: Provider[];
  /** True when the pane sits beside the office floor rather than filling the view. */
  docked: boolean;
  /** Hire one candidate from a message. */
  onHire: (messageId: string, index: number) => Promise<void>;
  /** Hire everyone in the team a message proposes. */
  onHireTeam: (messageId: string) => Promise<void>;
  /** Open the chat with a teammate or a task force. */
  onOpenChat: (chatId: string) => void;
  /** Open the form for hiring by hand instead. */
  onUseForm: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);

  const { messages, reply, error, brain } = hr;
  const busy = reply !== undefined;
  const provider = providers.find((p) => p.id === brain.providerId) ?? null;
  const canChat = provider !== null && brain.model.trim() !== "";
  const modelLabel = CLAUDE_MODELS.find((m) => m.id === brain.model)?.label.replace("Claude ", "") ?? brain.model;
  const brainLabel = provider ? `${provider.name} · ${modelLabel}` : "";
  // Only the newest proposal can be hired; HR replaces it when the user asks for changes.
  const newest = [...messages].reverse().find((message) => message.options.length > 0)?.id ?? null;

  // Follow new text while the reader is at the bottom; leave them alone if they scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, reply, error]);


  // A finished proposal is read from its top: show its first card, not the end of its last one.
  const last = messages[messages.length - 1];
  const proposalId = last && last.options.length > 1 ? last.id : null;
  const shown = useRef(proposalId);
  useLayoutEffect(() => {
    if (!proposalId || shown.current === proposalId) return;
    shown.current = proposalId;
    const el = scroller.current;
    const row = el?.querySelector<HTMLElement>(`[data-message="${proposalId}"]`);
    if (!el || !row) return;
    stickToBottom.current = false;
    el.scrollTop = row.offsetTop - el.offsetTop - 8;
  }, [proposalId]);

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || busy || !canChat) return;
    setDraft("");
    stickToBottom.current = true;
    const reached = await hr.send(trimmed);
    if (!reached) setDraft((current) => (current === "" ? trimmed : current));
  };


  const renderMessage = (message: HrMessage) => {
    if (message.role === "user") {
      return (
        <div key={message.id} className="msg msg-user">
          <div className="msg-body">
            <div className="msg-bubble">{message.content}</div>
          </div>
        </div>
      );
    }
    return (
      <HrRow key={message.id} id={message.id} text={message.content || null}>
        {message.id === newest || message.options.length === 0 ? (
          said(message, message)
        ) : (
          <>
            <p className="resume-old">Earlier proposal: {message.options.map(({ candidate }) => `${candidate.name}, ${candidate.role}`).join(" · ")}</p>
            {message.closing && (
              <div className="msg-bubble">
                <HrText text={message.closing} />
              </div>
            )}
          </>
        )}
        {message.note === "stopped" && <div className="msg-meta">Stopped early</div>}
        {message.note === "truncated" && <div className="msg-meta">Cut off at the length limit</div>}
      </HrRow>
    );
  };

  /** The candidates in a message, the bar that hires a whole team, and the closing text. `message` is null while HR is still writing. */
  const said = (part: HrSaid, message: HrMessage | null) => {
    const { options, team } = part;
    const several = options.length > 1;
    const left = options.filter((option) => !option.hiredId).length;
    return (
      <>
        {options.length > 0 && (
          <div className="resume-list">
            {options.map((option, index) => (
              <ResumeCard
                key={index}
                candidate={option.candidate}
                avatar={option.avatar}
                tag={team !== null ? "On the team" : several ? `Option ${index + 1} of ${options.length}` : "Candidate"}
                folded={several || (message === null && team !== null)}
                hired={option.hiredId !== null}
                disabled={busy || !canChat || message === null}
                onShuffle={() => message && hr.shuffleLook(message.id, index)}
                onLook={(look) => message && hr.setLook(message.id, index, look)}
                onHire={() => (message ? onHire(message.id, index) : Promise.resolve())}
                onOpen={() => option.hiredId && onOpenChat(option.hiredId)}
              />
            ))}
          </div>
        )}
        {message && team !== null && (
          <TeamBar
            name={team}
            size={options.length}
            left={left}
            ready={message.roomId !== null}
            disabled={busy || !canChat}
            onHireTeam={() => onHireTeam(message.id)}
            onOpen={() => message.roomId && onOpenChat(message.roomId)}
          />
        )}
        {part.closing && (
          <div className="msg-bubble">
            <HrText text={part.closing} />
          </div>
        )}
        {message && options.length > 0 && left > 0 && (
          <p className="resume-hint">
            New hires think with {brainLabel}. Want someone different? Tell {HR_NAME} what to change.
          </p>
        )}
      </>
    );
  };

  const placeholder = canChat ? (messages.length > 0 ? `Tell ${HR_NAME} what to change` : `Tell ${HR_NAME} who you need`) : `${HR_NAME} needs an AI provider first`;

  return (
    <section className={`chat chat-hr${docked ? " is-docked" : ""}`} aria-label={`Hiring chat with ${HR_NAME}`}>
      <header className="chat-header">
        <button type="button" className="icon-btn chat-back" onClick={onClose} aria-label="Back">
          <BackIcon />
        </button>
        <Avatar config={HR_AVATAR} size={40} />
        <div className="chat-title">
          <strong>{HR_NAME}</strong>
          <span>HR · Hiring</span>
        </div>
        {messages.length > 0 && (
          <button type="button" className="icon-btn" onClick={hr.reset} aria-label="Start the hiring chat over" title="Start over">
            <BroomIcon size={19} />
          </button>
        )}
        <button type="button" className="icon-btn chat-close" onClick={onClose} aria-label="Close chat" title="Close">
          <CloseIcon size={19} />
        </button>
      </header>

      {providers.length === 0 ? (
        <div className="chat-banner hr-banner">
          {HR_NAME} needs an AI provider to think with.{" "}
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            Add one in Settings
          </button>
          , or{" "}
          <button type="button" className="link-btn" onClick={onUseForm}>
            hire with the form
          </button>{" "}
          to try a demo teammate.
        </div>
      ) : (
        <BrainPicker providers={providers} brain={brain} onChange={hr.setBrain} />
      )}

      <div
        className="chat-scroll"
        ref={scroller}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        <HrRow text={HR_GREETING} />

        {messages.length === 0 && !busy && canChat && (
          <div className="chat-starters hr-starters">
            {STARTERS.map((starter) => (
              <button key={starter} type="button" className="chip" onClick={() => void submit(starter)}>
                {starter}
              </button>
            ))}
          </div>
        )}

        {messages.map(renderMessage)}

        {reply && (reply.content || reply.options.length > 0) && <HrRow text={reply.content || null}>{said(reply, null)}</HrRow>}
        {reply && <TypingRow label={reply.content || reply.options.length > 0 ? `${HR_NAME} is still writing…` : `${HR_NAME} is lining up candidates…`} />}

        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
      </div>

      {providers.length > 0 && (
        <div className="chat-actions hr-actions">
          <button type="button" className="link-btn" onClick={onUseForm}>
            Or fill in the hiring form yourself
          </button>
        </div>
      )}

      <ChatComposer
        draft={draft}
        onChangeDraft={setDraft}
        onSubmit={(text) => void submit(text)}
        busy={busy}
        onStop={hr.stop}
        disabled={!canChat}
        placeholder={placeholder}
        providers={providers}
        inputRef={input}
      />
    </section>
  );
}

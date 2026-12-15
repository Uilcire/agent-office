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
import { HR_AVATAR, type Hr, type HrBrain, type HrMessage } from "../hr";
import { Avatar, breedName } from "../pixel/character";
import { LookPickers, LookPreview, StaffBadge, SurpriseButton, shuffled } from "./CatLook";
import { Modal } from "./Modal";
import { BackIcon, BroomIcon, CloseIcon, DiceIcon, StopIcon } from "./Icons";

const STARTERS = [
  "A blunt editor cat for my essays",
  "A cat who helps me debug Python",
  "A patient Spanish tutor cat for a beginner",
];

function HrText({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
    </div>
  );
}

function HrRow({ text, children }: { text: string | null; children?: React.ReactNode }) {
  if (text === "" && !children) {
    return (
      <div className="typing-row" role="status">
        <span className="typing-bubble px" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        {HR_NAME} is typing
      </div>
    );
  }
  return (
    <div className="msg msg-bot">
      <Avatar config={HR_AVATAR} size={44} />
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

/** The candidate HR proposes, with the button that hires them. */
function ResumeCard({
  candidate,
  avatar,
  brainLabel,
  disabled,
  onShuffle,
  onLook,
  onHire,
}: {
  candidate: Candidate;
  avatar: AvatarConfig;
  /** What the new teammate will think with, e.g. "Claude · Opus 5.5". */
  brainLabel: string;
  /** True while HR is writing, when hiring has to wait. */
  disabled: boolean;
  onShuffle: () => void;
  /** Set a look picked by hand. */
  onLook: (look: AvatarConfig) => void;
  onHire: () => Promise<void>;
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
      setError(err instanceof ApiError ? err.message : "Could not adopt. Try again.");
      setHiring(false);
    }
  };

  return (
    <article className="resume" aria-label={`Adoption file: ${candidate.name}, ${candidate.role}`}>
      <header className="resume-head">
        <div className="resume-face">
          <Avatar config={avatar} size={66} />
          <button type="button" className="icon-btn px" onClick={onShuffle} aria-label="Shuffle their look" title="Shuffle look">
            <DiceIcon size={16} />
          </button>
        </div>
        <div className="resume-title">
          <span className="resume-tag">Up for adoption</span>
          <strong>{candidate.name}</strong>
          <span>
            {candidate.role} · {breedName(avatar.breed)}
          </span>
          <button type="button" className="link-btn" onClick={() => setStyling(true)}>
            Customise their look
          </button>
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
      <ResumeSections resume={candidate.resume} />
      <details className="resume-brief">
        <summary>The brief {candidate.name} will work from</summary>
        <p>{candidate.personality}</p>
      </details>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <footer className="resume-foot">
        <button type="button" className="btn btn-primary" onClick={() => void hire()} disabled={hiring || disabled}>
          {hiring ? "Adopting…" : `Adopt ${candidate.name}`}
        </button>
        <span className="resume-hint">
          Thinks with {brainLabel}. Want changes? Tell {HR_NAME}.
        </span>
      </footer>
    </article>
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
      subtitle="Pick a cat for this desk. HR keeps the rest of the resume."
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
  onUseForm,
  onClose,
  onOpenSettings,
}: {
  hr: Hr;
  providers: Provider[];
  /** True when the pane sits beside the office floor rather than filling the view. */
  docked: boolean;
  onHire: (candidate: Candidate, avatar: AvatarConfig) => Promise<void>;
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
  // Only the newest profile can be hired; HR replaces it when the user asks for changes.
  const newest = [...messages].reverse().find((message) => message.candidate)?.id ?? null;

  // Follow new text while the reader is at the bottom; leave them alone if they scrolled up.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, reply, error]);

  // Grow the input with its text, up to a limit.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    const borders = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(el.scrollHeight + borders, 168)}px`;
  }, [draft]);

  const submit = async (content: string) => {
    const trimmed = content.trim();
    if (!trimmed || busy || !canChat) return;
    setDraft("");
    stickToBottom.current = true;
    const reached = await hr.send(trimmed);
    if (!reached) setDraft((current) => (current === "" ? trimmed : current));
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends with a physical keyboard; on touch screens it adds a new line.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    if (event.key === "Enter" && !event.shiftKey && !touch && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit(draft);
    }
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
    const { candidate, avatar } = message;
    return (
      <HrRow key={message.id} text={message.content || null}>
        {candidate &&
          avatar &&
          (message.id === newest ? (
            <ResumeCard
              candidate={candidate}
              avatar={avatar}
              brainLabel={brainLabel}
              disabled={busy || !canChat}
              onShuffle={() => hr.shuffleLook(message.id)}
              onLook={(look) => hr.setLook(message.id, look)}
              onHire={() => onHire(candidate, avatar)}
            />
          ) : (
            <p className="resume-old">
              Earlier draft: {candidate.name}, {candidate.role}
            </p>
          ))}
        {message.note === "stopped" && <div className="msg-meta">Stopped early</div>}
        {message.note === "truncated" && <div className="msg-meta">Cut off at the length limit</div>}
      </HrRow>
    );
  };

  const placeholder = canChat ? `Tell ${HR_NAME} about the cat you need` : `${HR_NAME} needs an AI provider first`;

  return (
    <section className={`chat chat-hr${docked ? " is-docked" : ""}`} aria-label={`Adoption chat with ${HR_NAME}`}>
      <header className="chat-header">
        <button type="button" className="icon-btn chat-back" onClick={onClose} aria-label="Back">
          <BackIcon />
        </button>
        <Avatar config={HR_AVATAR} size={44} />
        <div className="chat-title">
          <strong>{HR_NAME}</strong>
          <span>HR cat · Adoptions</span>
        </div>
        {messages.length > 0 && (
          <button type="button" className="icon-btn" onClick={hr.reset} aria-label="Start the adoption chat over" title="Start over">
            <BroomIcon size={19} />
          </button>
        )}
        <button type="button" className="icon-btn chat-close" onClick={onClose} aria-label="Close chat" title="Close">
          <CloseIcon size={19} />
        </button>
      </header>

      {providers.length === 0 ? (
        <div className="chat-banner hr-banner">
          {HR_NAME} needs an AI provider to interview with.{" "}
          <button type="button" className="link-btn" onClick={onOpenSettings}>
            Add one in Settings
          </button>
          , or{" "}
          <button type="button" className="link-btn" onClick={onUseForm}>
            adopt with the form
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

        {busy && <HrRow text={reply} />}

        {error && (
          <p className="chat-error" role="alert">
            {error}
          </p>
        )}
      </div>

      {providers.length > 0 && (
        <div className="chat-actions hr-actions">
          <button type="button" className="link-btn" onClick={onUseForm}>
            Or fill in the adoption form yourself
          </button>
        </div>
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
          disabled={!canChat}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {busy ? (
          <button type="button" className="send-btn pxb is-stop" onClick={hr.stop} aria-label="Stop the reply">
            <StopIcon size={16} />
            <span>Stop</span>
          </button>
        ) : (
          <button type="submit" className="send-btn pxb" disabled={draft.trim() === "" || !canChat}>
            Send
          </button>
        )}
      </form>
    </section>
  );
}

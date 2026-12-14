import { useEffect, useState } from "react";
import {
  CLAUDE_MODELS,
  DEFAULT_CLAUDE_MODEL,
  EFFORTS,
  LIMITS,
  PROVIDER_PRESETS,
  type AvatarConfig,
  type Bot,
  type BotInput,
  type Effort,
  type Provider,
  type Resume,
} from "../../shared/types";
import { ApiError, api } from "../api";
import { ACCESSORIES, HAIR_COLORS, HAIR_STYLES, SHIRT_COLORS, SKIN_TONES, randomAvatar } from "../avatar";
import { Avatar } from "../pixel/character";
import { ResumeSections } from "./HrPane";
import { ChevronLeft, ChevronRight, DiceIcon } from "./Icons";
import { Modal } from "./Modal";

const PRESETS: { label: string; name: string; role: string; personality: string }[] = [
  {
    label: "Blunt Editor",
    name: "Mira",
    role: "Blunt Editor",
    personality:
      "You are a blunt, sharp-eyed editor. Give direct feedback on writing. Start with the weakest part, say exactly why it fails, and show a rewritten version. No flattery and no padding.",
  },
  {
    label: "Patient Tutor",
    name: "Theo",
    role: "Patient Tutor",
    personality:
      "You are a patient tutor. Explain one idea at a time, with a small worked example before the general rule. Check understanding with a quick question before moving on.",
  },
  {
    label: "Devil's Advocate",
    name: "Vex",
    role: "Devil's Advocate",
    personality:
      "You argue the other side. Whatever I propose, find the strongest objections and the assumptions I have not tested. Stay respectful, but do not agree just to be nice.",
  },
  {
    label: "Hype Coach",
    name: "Sunny",
    role: "Hype Coach",
    personality:
      "You are an upbeat coach. Help me break goals into small next steps, celebrate progress, and hold me to what I said I would do. Keep the energy high and the replies short.",
  },
  {
    label: "Research Analyst",
    name: "Ada",
    role: "Research Analyst",
    personality:
      "You are a careful analyst. Lay out what is known, what is uncertain, and what would change the conclusion. Prefer numbers and concrete comparisons, and say clearly when you are guessing.",
  },
  {
    label: "Debugging Buddy",
    name: "Quill",
    role: "Debugging Buddy",
    personality:
      "You are a calm senior engineer. Help me debug by asking what I expected and what actually happened, then narrow down the cause step by step. Show code when it helps.",
  },
];

function Swatches({
  label,
  colors,
  value,
  onChange,
}: {
  label: string;
  colors: string[];
  value: number;
  onChange: (index: number) => void;
}) {
  return (
    <div className="look-row">
      <span className="look-label">{label}</span>
      <div className="swatches" role="radiogroup" aria-label={label}>
        {colors.map((color, index) => (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={index === value}
            aria-label={`${label} ${index + 1}`}
            className={`swatch${index === value ? " is-on" : ""}`}
            style={{ background: color }}
            onClick={() => onChange(index)}
          />
        ))}
      </div>
    </div>
  );
}

function Stepper({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: number;
  onChange: (index: number) => void;
}) {
  const step = (by: number) => onChange((value + by + options.length) % options.length);
  return (
    <div className="look-row">
      <span className="look-label">{label}</span>
      <div className="stepper">
        <button type="button" className="icon-btn" onClick={() => step(-1)} aria-label={`Previous ${label.toLowerCase()}`}>
          <ChevronLeft size={18} />
        </button>
        <span aria-live="polite">{options[value % options.length]}</span>
        <button type="button" className="icon-btn" onClick={() => step(1)} aria-label={`Next ${label.toLowerCase()}`}>
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}

/** The "hire a teammate" form, also used to edit an existing one. */
export function BotForm({
  bot,
  providers,
  onSave,
  onDelete,
  onClose,
  onOpenSettings,
}: {
  /** The teammate being edited, or null when hiring a new one. */
  bot: Bot | null;
  providers: Provider[];
  onSave: (input: BotInput) => Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
}) {
  const [name, setName] = useState(bot?.name ?? "");
  const [role, setRole] = useState(bot?.role ?? "");
  const [personality, setPersonality] = useState(bot?.personality ?? "");
  const [avatar, setAvatar] = useState<AvatarConfig>(() => bot?.avatar ?? randomAvatar());
  // A new hire gets the first provider; with none saved they start in demo mode.
  const [providerId, setProviderId] = useState<string | null>(() => (bot ? bot.providerId : (providers[0]?.id ?? null)));
  const [model, setModel] = useState(() =>
    bot ? bot.model : providers[0]?.kind === "anthropic" ? DEFAULT_CLAUDE_MODEL : "",
  );
  const [effort, setEffort] = useState<Effort>(bot?.effort ?? "low");
  const [resume, setResume] = useState<Resume | null>(bot?.resume ?? null);
  /** Model ids the chosen provider offers; null while they are being fetched. */
  const [offered, setOffered] = useState<string[] | null>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const provider = providers.find((p) => p.id === providerId) ?? null;
  const usesClaude = provider?.kind === "anthropic";
  const modelExample = PROVIDER_PRESETS.find((preset) => preset.baseUrl === provider?.baseUrl)?.modelExample ?? "model-id";

  // Other providers publish their own model lists; fetch the chosen one's.
  useEffect(() => {
    if (!provider || provider.kind === "anthropic") {
      setOffered([]);
      return;
    }
    let current = true;
    setOffered(null);
    api
      .providerModels(provider.id)
      .then((result) => current && setOffered(result.models))
      .catch(() => current && setOffered([]));
    return () => {
      current = false;
    };
  }, [provider?.id, provider?.kind]);

  const pickProvider = (id: string) => {
    const next = providers.find((p) => p.id === id) ?? null;
    setProviderId(next?.id ?? null);
    const isClaudeModel = CLAUDE_MODELS.some((option) => option.id === model);
    if (next?.kind === "anthropic") {
      if (!isClaudeModel) setModel(DEFAULT_CLAUDE_MODEL);
    } else if (isClaudeModel) {
      setModel("");
    }
  };

  const look = (part: Partial<AvatarConfig>) => setAvatar((current) => ({ ...current, ...part }));
  const ready = name.trim() !== "" && role.trim() !== "" && (provider === null || model.trim() !== "");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        role: role.trim(),
        personality: personality.trim(),
        avatar,
        providerId: provider?.id ?? null,
        model: model.trim(),
        effort,
        resume,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save. Try again.");
      setSaving(false);
    }
  };

  const formId = "bot-form";

  return (
    <Modal
      title={bot ? `Edit ${bot.name}` : "Hire a teammate"}
      onClose={onClose}
      footer={
        <>
          {bot && onDelete && (
            <button type="button" className="btn btn-danger-quiet" onClick={onDelete}>
              Let go
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={!ready || saving}>
            {saving ? "Saving…" : bot ? "Save" : "Hire"}
          </button>
        </>
      }
    >
      <form id={formId} className="bot-form" onSubmit={submit}>
        {!bot && (
          <div className="field">
            <span className="field-label">Start from a template (optional)</span>
            <div className="chips">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  className={`chip${role === preset.role && personality === preset.personality ? " is-on" : ""}`}
                  onClick={() => {
                    setRole(preset.role);
                    setPersonality(preset.personality);
                    setName((current) =>
                      current.trim() === "" || PRESETS.some((p) => p.name === current) ? preset.name : current,
                    );
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="look">
          <div className="look-preview">
            <Avatar config={avatar} size={112} />
            <button type="button" className="btn btn-small" onClick={() => setAvatar(randomAvatar())}>
              <DiceIcon size={16} /> Shuffle
            </button>
          </div>
          <div className="look-controls">
            <Swatches label="Skin" colors={SKIN_TONES} value={avatar.skin} onChange={(skin) => look({ skin })} />
            <Stepper label="Hair" options={HAIR_STYLES} value={avatar.hairStyle} onChange={(hairStyle) => look({ hairStyle })} />
            <Swatches label="Hair color" colors={HAIR_COLORS} value={avatar.hairColor} onChange={(hairColor) => look({ hairColor })} />
            <Swatches label="Shirt" colors={SHIRT_COLORS} value={avatar.shirt} onChange={(shirt) => look({ shirt })} />
            <Stepper label="Extra" options={ACCESSORIES} value={avatar.accessory} onChange={(accessory) => look({ accessory })} />
          </div>
        </div>

        <div className="field-pair">
          <label className="field">
            <span className="field-label">Name</span>
            <input
              value={name}
              maxLength={LIMITS.name}
              placeholder="e.g. Mira"
              onChange={(event) => setName(event.target.value)}
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span className="field-label">Job title</span>
            <input
              value={role}
              maxLength={LIMITS.role}
              placeholder="e.g. Blunt Editor"
              onChange={(event) => setRole(event.target.value)}
              autoComplete="off"
            />
          </label>
        </div>

        <label className="field">
          <span className="field-label">Personality and instructions</span>
          <textarea
            value={personality}
            rows={5}
            maxLength={LIMITS.personality}
            placeholder="How should this teammate think, talk and help? Write it the way you would brief a new colleague."
            onChange={(event) => setPersonality(event.target.value)}
          />
        </label>

        {resume && (
          <div className="field">
            <span className="field-label">Resume from HR</span>
            <div className="resume resume-inline">
              <ResumeSections resume={resume} />
            </div>
            <p className="field-hint">
              {name.trim() || "This teammate"} works from this as well as the instructions above.{" "}
              <button type="button" className="link-btn" onClick={() => setResume(null)}>
                Remove the resume
              </button>
            </p>
          </div>
        )}

        <div className="field-pair">
          <label className="field">
            <span className="field-label">Brain (AI provider)</span>
            <select value={provider?.id ?? ""} onChange={(event) => pickProvider(event.target.value)}>
              <option value="">Demo mode (canned replies)</option>
              {providers.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>

          {usesClaude && (
            <label className="field">
              <span className="field-label">Model</span>
              <select value={model} onChange={(event) => setModel(event.target.value)}>
                {!CLAUDE_MODELS.some((option) => option.id === model) && model !== "" && <option value={model}>{model}</option>}
                {CLAUDE_MODELS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label} ({option.blurb.toLowerCase()})
                  </option>
                ))}
              </select>
            </label>
          )}

          {provider && !usesClaude && (
            <label className="field">
              <span className="field-label">Model</span>
              <input
                value={model}
                maxLength={LIMITS.model}
                list="provider-models"
                placeholder={offered === null ? "Loading models…" : `e.g. ${modelExample}`}
                onChange={(event) => setModel(event.target.value)}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <datalist id="provider-models">
                {(offered ?? []).map((id) => (
                  <option key={id} value={id} />
                ))}
              </datalist>
            </label>
          )}
        </div>

        {provider && !usesClaude && offered !== null && offered.length > 0 && model.trim() === "" && (
          <div className="chips">
            {offered.slice(0, 8).map((id) => (
              <button key={id} type="button" className="chip" onClick={() => setModel(id)}>
                {id}
              </button>
            ))}
          </div>
        )}

        {providers.length === 0 && (
          <p className="field-hint">
            No AI provider yet, so this teammate will give canned demo replies.{" "}
            <button type="button" className="link-btn" onClick={onOpenSettings}>
              Add one in Settings
            </button>{" "}
            (Claude, DeepSeek, GLM and others), then pick it here.
          </p>
        )}

        {usesClaude && (
          <div className="field">
            <span className="field-label">Thinking</span>
            <div className="segmented" role="radiogroup" aria-label="Thinking">
              {EFFORTS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={effort === option.id}
                  className={effort === option.id ? "is-on" : ""}
                  title={option.blurb}
                  onClick={() => setEffort(option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

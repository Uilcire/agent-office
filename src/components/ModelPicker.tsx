import { useEffect, useState } from "react";
import { defaultModel, modelExample, modelListKey } from "../../shared/models";
import { CLAUDE_MODELS, LIMITS, type Provider } from "../../shared/types";
import { api } from "../api";

/** Model lists already fetched, so reopening a picker does not wait again. */
const fetched = new Map<string, string[]>();

/**
 * The model ids a provider offers: null while they are being fetched, and
 * an empty list if the provider has none to give or could not be reached.
 * Claude's models are fixed, so its list is always empty here.
 */
export function useProviderModels(provider: Provider | null): string[] | null {
  const key = provider && provider.kind !== "anthropic" ? modelListKey(provider) : null;
  const [lists, setLists] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (!provider || !key || fetched.has(key)) return;
    let current = true;
    api
      .providerModels(provider.id)
      .then((result) => result.models)
      .catch(() => [] as string[])
      .then((models) => {
        // An empty answer is not kept, so a provider that was briefly unreachable is asked again next time.
        if (models.length > 0) fetched.set(key, models);
        if (current) setLists((all) => ({ ...all, [key]: models }));
      });
    return () => {
      current = false;
    };
  }, [key, provider?.id]);

  if (!key) return [];
  return fetched.get(key) ?? lists[key] ?? null;
}

const TYPE_IT = "\u0000type";

/**
 * Picks a model for a provider from the models that provider offers. Typing
 * a name is the fallback: for a model the list leaves out, or when the
 * provider gives no list.
 */
export function ModelPicker({
  provider,
  model,
  onChange,
  detailed = false,
}: {
  provider: Provider;
  model: string;
  onChange: (model: string) => void;
  /** Show what each Claude model is good for beside its name. */
  detailed?: boolean;
}) {
  const offered = useProviderModels(provider);
  const [typing, setTyping] = useState(false);
  const usesClaude = provider.kind === "anthropic";

  // A change of provider starts again from the list.
  useEffect(() => setTyping(false), [provider.id]);

  // With nothing picked yet, start on the provider's usual model, so nobody has to choose before they can chat.
  useEffect(() => {
    if (usesClaude || typing || model.trim() !== "" || !offered || offered.length === 0) return;
    onChange(defaultModel(provider, offered));
  }, [usesClaude, typing, model, offered, provider, onChange]);

  if (usesClaude) {
    return (
      <select aria-label="Model" value={model} onChange={(event) => onChange(event.target.value)}>
        {!CLAUDE_MODELS.some((option) => option.id === model) && model !== "" && <option value={model}>{model}</option>}
        {CLAUDE_MODELS.map((option) => (
          <option key={option.id} value={option.id}>
            {detailed ? `${option.label} (${option.blurb.toLowerCase()})` : option.label.replace("Claude ", "")}
          </option>
        ))}
      </select>
    );
  }

  if (offered === null) {
    return (
      <select aria-label="Model" disabled value="">
        <option value="">Loading {provider.name}'s models…</option>
      </select>
    );
  }

  if (typing || offered.length === 0) {
    return (
      <span className="model-typed">
        <input
          aria-label="Model"
          value={model}
          maxLength={LIMITS.model}
          placeholder={`Model name, e.g. ${modelExample(provider)}`}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={typing}
        />
        {offered.length > 0 ? (
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setTyping(false);
              if (!offered.includes(model.trim())) onChange(defaultModel(provider, offered));
            }}
          >
            Pick from the list
          </button>
        ) : (
          <span className="field-hint">{provider.name} did not send a list of its models, so type the model's name.</span>
        )}
      </span>
    );
  }

  return (
    <select
      aria-label="Model"
      value={model}
      onChange={(event) => {
        if (event.target.value === TYPE_IT) {
          setTyping(true);
          onChange("");
        } else {
          onChange(event.target.value);
        }
      }}
    >
      {model !== "" && !offered.includes(model) && <option value={model}>{model}</option>}
      {offered.map((id) => (
        <option key={id} value={id}>
          {id}
        </option>
      ))}
      <option value={TYPE_IT}>Another model… (type its name)</option>
    </select>
  );
}

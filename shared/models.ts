// Picking a model from the list a provider offers. Used by the web app and the phone app.

import { CLAUDE_MODELS, DEFAULT_CLAUDE_MODEL, PROVIDER_PRESETS, type Provider } from "./types";

/** A short name for a model id, for showing in a picker. */
export function modelLabel(id: string): string {
  return CLAUDE_MODELS.find((option) => option.id === id)?.label ?? id;
}

/**
 * The model to start with when the user has not picked one: for Claude the
 * usual default, otherwise the provider's best-known model if it is in the
 * list it offers, otherwise the first one. Empty if the provider offers no list.
 */
export function defaultModel(provider: Provider, offered: string[]): string {
  if (provider.kind === "anthropic") return DEFAULT_CLAUDE_MODEL;
  const known = PROVIDER_PRESETS.find((preset) => preset.kind === "openai" && preset.baseUrl !== "" && preset.baseUrl === provider.baseUrl);
  if (known && offered.includes(known.modelExample)) return known.modelExample;
  return offered[0] ?? "";
}

/** An example model id for this provider, for placeholder text. */
export function modelExample(provider: Provider | null): string {
  return PROVIDER_PRESETS.find((preset) => preset.baseUrl === provider?.baseUrl)?.modelExample ?? "model-id";
}

/** Tells apart two states of a provider whose model lists may differ (a changed address or key). */
export function modelListKey(provider: Provider): string {
  return `${provider.id}|${provider.baseUrl ?? ""}|${provider.keyHint}`;
}

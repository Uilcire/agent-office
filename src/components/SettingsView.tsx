import { useState } from "react";
import { LIMITS, PROVIDER_PRESETS, presetFor, type Bot, type Provider, type ProviderInput, type Settings } from "../../shared/types";
import { ApiError } from "../api";
import { PencilIcon, PlusIcon, TrashIcon } from "./Icons";
import { ConfirmDialog, Modal } from "./Modal";

function message(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Try again.";
}

/** Add a provider, or edit a saved one (its key can be left blank to keep it). */
function ProviderForm({
  provider,
  onSave,
  onClose,
}: {
  provider: Provider | null;
  onSave: (input: ProviderInput) => Promise<void>;
  onClose: () => void;
}) {
  const [presetId, setPresetId] = useState(PROVIDER_PRESETS[0].id);
  const preset = PROVIDER_PRESETS.find((p) => p.id === presetId) ?? PROVIDER_PRESETS[0];
  const kind = provider?.kind ?? preset.kind;
  const keyPreset = provider ? presetFor(provider) : preset;

  const [name, setName] = useState(provider?.name ?? "Claude");
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickPreset = (id: string) => {
    const next = PROVIDER_PRESETS.find((p) => p.id === id) ?? PROVIDER_PRESETS[0];
    setPresetId(next.id);
    setName(next.id === "custom" ? "" : next.label.replace(/ \(.*\)$/, ""));
    setBaseUrl(next.baseUrl ?? "");
  };

  const ready =
    name.trim() !== "" && (kind === "anthropic" || baseUrl.trim() !== "") && (provider !== null || apiKey.trim() !== "");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        kind,
        name: name.trim(),
        baseUrl: kind === "anthropic" ? null : baseUrl.trim(),
        apiKey: apiKey.trim() || undefined,
      });
    } catch (err) {
      setError(message(err));
      setSaving(false);
    }
  };

  const formId = "provider-form";

  return (
    <Modal
      title={provider ? `Edit ${provider.name}` : "Add an AI provider"}
      onClose={onClose}
      footer={
        <>
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={!ready || saving}>
            {saving ? "Checking the key…" : "Save"}
          </button>
        </>
      }
    >
      <form id={formId} className="bot-form" onSubmit={submit}>
        {!provider && (
          <label className="field">
            <span className="field-label">Provider</span>
            <select value={presetId} onChange={(event) => pickPreset(event.target.value)}>
              {PROVIDER_PRESETS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="field">
          <span className="field-label">Name shown in the office</span>
          <input
            value={name}
            maxLength={LIMITS.providerName}
            placeholder="e.g. DeepSeek"
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
          />
        </label>

        {kind === "openai" && (
          <label className="field">
            <span className="field-label">API address</span>
            <input
              value={baseUrl}
              placeholder="https://api.example.com/v1"
              onChange={(event) => setBaseUrl(event.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              inputMode="url"
            />
            <span className="field-hint">
              The provider's OpenAI-compatible address. Their API docs call it the "base URL".
            </span>
          </label>
        )}

        <label className="field">
          <span className="field-label">{provider ? "New API key (leave blank to keep the saved one)" : "API key"}</span>
          <input
            type="password"
            value={apiKey}
            placeholder={provider ? `Saved key ends in ${provider.keyHint}` : "Paste the key"}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setApiKey(event.target.value)}
          />
          <span className="field-hint">
            {keyPreset?.keyUrl && (
              <>
                No key yet?{" "}
                <a href={keyPreset.keyUrl} target="_blank" rel="noreferrer">
                  Get one from {keyPreset.label.replace(/ \(.*\)$/, "")}
                </a>
                .{" "}
              </>
            )}
            The key is checked with the provider, stored on this office's own server, and never sent back to this page.
          </span>
        </label>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

type Dialog = { kind: "add" } | { kind: "edit"; provider: Provider } | { kind: "remove"; provider: Provider } | null;

export function SettingsView({
  settings,
  providers,
  bots,
  onAddProvider,
  onUpdateProvider,
  onRemoveProvider,
  onSaveOfficeName,
}: {
  settings: Settings;
  providers: Provider[];
  bots: Bot[];
  onAddProvider: (input: ProviderInput) => Promise<unknown>;
  onUpdateProvider: (id: string, input: ProviderInput) => Promise<void>;
  onRemoveProvider: (id: string) => Promise<void>;
  onSaveOfficeName: (name: string) => Promise<void>;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [providerError, setProviderError] = useState<string | null>(null);

  const [officeName, setOfficeName] = useState(settings.officeName);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);

  const saveName = async (event: React.FormEvent) => {
    event.preventDefault();
    if (officeName.trim() === "" || nameBusy) return;
    setNameBusy(true);
    setNameError(null);
    setNameNotice(null);
    try {
      await onSaveOfficeName(officeName.trim());
      setNameNotice("Saved.");
    } catch (err) {
      setNameError(message(err));
    } finally {
      setNameBusy(false);
    }
  };

  const usedBy = (provider: Provider) => bots.filter((bot) => bot.providerId === provider.id).length;

  return (
    <section className="settings" aria-label="Settings">
      <div className="settings-inner">
        <h1>Settings</h1>

        <div className="card">
          <h2>AI providers</h2>
          <p className="card-text">
            A provider is a company whose AI your teammates think with, reached with your own API key. Add as many as
            you like, then choose one for each teammate. Each provider bills its own usage per message.
          </p>

          {providers.length === 0 ? (
            <div className="key-status">
              <span className="key-dot" />
              <span>No provider yet. Teammates give canned demo replies.</span>
            </div>
          ) : (
            <ul className="provider-list">
              {providers.map((provider) => {
                const count = usedBy(provider);
                return (
                  <li key={provider.id} className="provider-row">
                    <span className="key-dot is-on" />
                    <span className="provider-text">
                      <strong>{provider.name}</strong>
                      <span>
                        {provider.kind === "anthropic" ? "Claude API" : provider.baseUrl} · key ending in{" "}
                        <code>{provider.keyHint}</code> · {count === 0 ? "not used yet" : `${count} teammate${count === 1 ? "" : "s"}`}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setDialog({ kind: "edit", provider })}
                      aria-label={`Edit ${provider.name}`}
                      title="Edit"
                    >
                      <PencilIcon size={18} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setDialog({ kind: "remove", provider })}
                      aria-label={`Remove ${provider.name}`}
                      title="Remove"
                    >
                      <TrashIcon size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="card-actions">
            <button type="button" className="btn btn-primary" onClick={() => setDialog({ kind: "add" })}>
              <PlusIcon size={16} /> Add provider
            </button>
          </div>

          {providerError && (
            <p className="form-error" role="alert">
              {providerError}
            </p>
          )}

          <p className="card-foot">
            Works with Claude and with any provider that offers an OpenAI-compatible API, such as DeepSeek, GLM, Kimi,
            Grok, OpenAI or OpenRouter. You create the key on the provider's own website.
          </p>
        </div>

        <form className="card" onSubmit={saveName}>
          <h2>Office</h2>
          <label className="field">
            <span className="field-label">Office name</span>
            <input
              value={officeName}
              maxLength={LIMITS.officeName}
              onChange={(event) => setOfficeName(event.target.value)}
              autoComplete="off"
            />
          </label>
          <div className="card-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={officeName.trim() === "" || officeName.trim() === settings.officeName || nameBusy}
            >
              {nameBusy ? "Saving…" : "Save name"}
            </button>
          </div>
          {nameError && (
            <p className="form-error" role="alert">
              {nameError}
            </p>
          )}
          {nameNotice && (
            <p className="form-notice" role="status">
              {nameNotice}
            </p>
          )}
        </form>
      </div>

      {dialog?.kind === "add" && (
        <ProviderForm
          provider={null}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            await onAddProvider(input);
            setDialog(null);
          }}
        />
      )}

      {dialog?.kind === "edit" && (
        <ProviderForm
          provider={dialog.provider}
          onClose={() => setDialog(null)}
          onSave={async (input) => {
            await onUpdateProvider(dialog.provider.id, input);
            setDialog(null);
          }}
        />
      )}

      {dialog?.kind === "remove" && (
        <ConfirmDialog
          title={`Remove ${dialog.provider.name}?`}
          message={
            usedBy(dialog.provider) === 0
              ? "Its saved key will be deleted from the office server."
              : `Its saved key will be deleted, and the ${usedBy(dialog.provider)} teammate${usedBy(dialog.provider) === 1 ? "" : "s"} using it will go back to demo mode until you pick another provider for them.`
          }
          confirmLabel="Remove"
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            const { provider } = dialog;
            setDialog(null);
            setProviderError(null);
            onRemoveProvider(provider.id).catch((err) => setProviderError(message(err)));
          }}
        />
      )}
    </section>
  );
}

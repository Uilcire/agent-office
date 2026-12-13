import { useState } from "react";
import { LIMITS, type Settings } from "../../shared/types";
import { ApiError } from "../api";

function message(err: unknown): string {
  return err instanceof ApiError ? err.message : "Something went wrong. Try again.";
}

export function SettingsView({
  settings,
  onSaveApiKey,
  onRemoveApiKey,
  onSaveOfficeName,
}: {
  settings: Settings;
  onSaveApiKey: (apiKey: string) => Promise<void>;
  onRemoveApiKey: () => Promise<void>;
  onSaveOfficeName: (name: string) => Promise<void>;
}) {
  const [apiKey, setApiKey] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [keyNotice, setKeyNotice] = useState<string | null>(null);

  const [officeName, setOfficeName] = useState(settings.officeName);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameNotice, setNameNotice] = useState<string | null>(null);

  const saveKey = async (event: React.FormEvent) => {
    event.preventDefault();
    if (apiKey.trim() === "" || keyBusy) return;
    setKeyBusy(true);
    setKeyError(null);
    setKeyNotice(null);
    try {
      await onSaveApiKey(apiKey.trim());
      setApiKey("");
      setKeyNotice("Key checked with Anthropic and saved. Your teammates can answer for real now.");
    } catch (err) {
      setKeyError(message(err));
    } finally {
      setKeyBusy(false);
    }
  };

  const removeKey = async () => {
    setKeyBusy(true);
    setKeyError(null);
    setKeyNotice(null);
    try {
      await onRemoveApiKey();
      setKeyNotice("Key removed. Teammates are back in demo mode.");
    } catch (err) {
      setKeyError(message(err));
    } finally {
      setKeyBusy(false);
    }
  };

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

  return (
    <section className="settings" aria-label="Settings">
      <div className="settings-inner">
        <h1>Settings</h1>

        <form className="card" onSubmit={saveKey}>
          <h2>Anthropic API key</h2>
          <p className="card-text">
            Your teammates think with Claude, paid for through this key. API usage is billed by Anthropic per message,
            separately from any Claude subscription.
          </p>

          <div className={`key-status${settings.hasKey ? " is-on" : ""}`}>
            <span className="key-dot" />
            {settings.hasKey ? (
              <span>
                Key saved, ending in <code>{settings.keyHint}</code>
              </span>
            ) : (
              <span>No key yet. Teammates give canned demo replies.</span>
            )}
          </div>

          <label className="field">
            <span className="field-label">{settings.hasKey ? "Replace the key" : "Paste your key"}</span>
            <input
              type="password"
              value={apiKey}
              placeholder="sk-ant-…"
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setApiKey(event.target.value)}
            />
          </label>

          <div className="card-actions">
            <button type="submit" className="btn btn-primary" disabled={apiKey.trim() === "" || keyBusy}>
              {keyBusy ? "Checking…" : "Save key"}
            </button>
            {settings.hasKey && (
              <button type="button" className="btn btn-danger-quiet" onClick={() => void removeKey()} disabled={keyBusy}>
                Remove key
              </button>
            )}
          </div>

          {keyError && (
            <p className="form-error" role="alert">
              {keyError}
            </p>
          )}
          {keyNotice && (
            <p className="form-notice" role="status">
              {keyNotice}
            </p>
          )}

          <p className="card-foot">
            Create a key in the{" "}
            <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer noopener">
              Claude Console
            </a>
            . The key is stored on the office server and is never sent back to this page; only its last four characters
            are shown.
          </p>
        </form>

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
    </section>
  );
}

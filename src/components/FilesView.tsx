import { useCallback, useEffect, useMemo, useState } from "react";
import type { Bot } from "../../shared/types";
import type { FileEntry, OfficeFile } from "../../shared/tools";
import { api } from "../api";
import { BotText } from "./ChatPane";
import { shouldFold, splitDoc } from "../../shared/doc";
import { Avatar } from "./Face";
import { BackIcon, FileIcon, PencilIcon, PlusIcon, TrashIcon } from "./Icons";

function changedLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { month: "short", day: "numeric" });
}

/**
 * The office's shared workspace: Markdown files that teammates write with
 * their tools and that the user can read, edit, add and delete.
 */
export function FilesView({
  bots,
  openPath,
  onOpen,
}: {
  bots: Bot[];
  openPath: string | null;
  onOpen: (path: string | null) => void;
}) {
  const [files, setFiles] = useState<FileEntry[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const botsById = useMemo(() => new Map(bots.map((bot) => [bot.id, bot])), [bots]);

  const refresh = useCallback(() => {
    api
      .files()
      .then((list) => {
        setFiles(list);
        setListError(null);
      })
      .catch((err: Error) => setListError(err.message));
  }, []);

  // Teammates write files while they reply, so look again whenever the window comes back into focus.
  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  const shown = (files ?? []).filter((f) => f.path.toLowerCase().includes(query.trim().toLowerCase()));
  const paneOpen = openPath !== null || creating;

  return (
    <div className={`files${paneOpen ? " has-file" : ""}`}>
      <section className="files-list" aria-label="Files">
        <div className="chatlist-header">
          <h1>Files</h1>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              onOpen(null);
              setCreating(true);
            }}
          >
            <PlusIcon size={16} /> New file
          </button>
        </div>
        <div className="chatlist-tools">
          <label className="chatlist-search">
            <FileIcon size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a file" aria-label="Find a file" />
          </label>
        </div>
        {listError && <p className="files-error">{listError}</p>}
        {files && files.length === 0 ? (
          <div className="chatlist-empty">
            <FileIcon size={36} />
            <p>
              No files yet. Ask a teammate to write something down, such as "put the plan in a file", or make one
              yourself.
            </p>
          </div>
        ) : (
          <ul>
            {shown.map((file) => {
              const author = file.updatedBy ? botsById.get(file.updatedBy) : null;
              const folder = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/") + 1) : "";
              const name = file.path.slice(folder.length);
              return (
                <li key={file.path}>
                  <button
                    type="button"
                    className={`chatlist-row files-row${file.path === openPath ? " is-selected" : ""}`}
                    onClick={() => {
                      setCreating(false);
                      onOpen(file.path);
                    }}
                  >
                    <span className="files-icon">
                      <FileIcon size={18} />
                    </span>
                    <span className="chatlist-text">
                      <span className="chatlist-top">
                        <strong>{name}</strong>
                        <time>{changedLabel(file.updatedAt)}</time>
                      </span>
                      <span className="chatlist-preview">
                        {folder && <span className="files-folder">{folder} · </span>}
                        {author ? `by ${author.name}` : file.updatedBy ? "by a former teammate" : "by you"}
                      </span>
                    </span>
                    {author && <Avatar config={author.avatar} size={26} />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {creating ? (
        <FilePane
          key="new"
          path={null}
          bots={botsById}
          onBack={() => setCreating(false)}
          onSaved={(path) => {
            setCreating(false);
            refresh();
            onOpen(path);
          }}
          onDeleted={() => undefined}
        />
      ) : openPath ? (
        <FilePane
          key={openPath}
          path={openPath}
          bots={botsById}
          onBack={() => onOpen(null)}
          onSaved={refresh}
          onDeleted={() => {
            refresh();
            onOpen(null);
          }}
        />
      ) : (
        <div className="chat-placeholder files-placeholder">
          <FileIcon size={40} />
          <p>Pick a file to read it.</p>
        </div>
      )}
    </div>
  );
}

function FilePane({
  path,
  bots,
  onBack,
  onSaved,
  onDeleted,
}: {
  /** The file to show, or null to write a new one. */
  path: string | null;
  bots: Map<string, Bot>;
  onBack: () => void;
  onSaved: (path: string) => void;
  onDeleted: () => void;
}) {
  const [file, setFile] = useState<OfficeFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(path === null);
  const [draftPath, setDraftPath] = useState("notes/untitled.md");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (path === null) return;
    api
      .readFile(path)
      .then((loaded) => {
        setFile(loaded);
        setDraft(loaded.content);
      })
      .catch((err: Error) => setError(err.message));
  }, [path]);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await api.writeFile(path ?? draftPath, draft);
      setFile(saved);
      setEditing(false);
      onSaved(saved.path);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the file.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!path) return;
    setBusy(true);
    try {
      await api.deleteFile(path);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the file.");
      setBusy(false);
    }
  };

  const author = file?.updatedBy ? bots.get(file.updatedBy) : null;

  return (
    <section className="file-pane" aria-label={path ?? "New file"}>
      <header className="file-header">
        <button type="button" className="icon-btn file-back" onClick={onBack} aria-label="Back to files">
          <BackIcon />
        </button>
        <div className="file-title">
          {path === null ? (
            <input
              className="file-path-input"
              value={draftPath}
              onChange={(e) => setDraftPath(e.target.value)}
              aria-label="File path"
              placeholder="notes/plan.md"
            />
          ) : (
            <strong>{path}</strong>
          )}
          {file && (
            <span>
              Changed {changedLabel(file.updatedAt)} by {author ? author.name : file.updatedBy ? "a former teammate" : "you"}
            </span>
          )}
        </div>
        {path !== null && !editing && (
          <>
            <button type="button" className="btn btn-small" onClick={() => setEditing(true)} disabled={!file}>
              <PencilIcon size={16} /> Edit
            </button>
            <button type="button" className="icon-btn" onClick={() => setConfirmDelete(true)} aria-label="Delete file" title="Delete">
              <TrashIcon size={18} />
            </button>
          </>
        )}
        {editing && (
          <>
            {path !== null && (
              <button
                type="button"
                className="btn btn-small"
                onClick={() => {
                  setDraft(file?.content ?? "");
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            )}
            <button type="button" className="btn btn-small btn-primary" onClick={save} disabled={busy}>
              Save
            </button>
          </>
        )}
      </header>

      {confirmDelete && (
        <div className="file-confirm" role="alert">
          <span>Delete {path}? Teammates will no longer see it.</span>
          <button type="button" className="btn btn-small" onClick={() => setConfirmDelete(false)}>
            Keep
          </button>
          <button type="button" className="btn btn-small btn-danger" onClick={remove} disabled={busy}>
            Delete
          </button>
        </div>
      )}
      {error && <p className="files-error">{error}</p>}

      <div className="file-body">
        {editing ? (
          <textarea
            className="file-editor"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="# Title&#10;&#10;Write in Markdown."
            aria-label="File content"
            autoFocus
          />
        ) : file ? (
          file.content.trim() ? (
            <article className="file-doc">
              <DocView text={file.content} />
            </article>
          ) : (
            <p className="file-empty">This file is empty.</p>
          )
        ) : (
          !error && <p className="file-empty">Loading…</p>
        )}
      </div>
    </section>
  );
}

/**
 * A doc laid out for reading. A long file opens as its summary (everything
 * before the first ## heading), a list of its sections, and each section
 * folded; short files show in full.
 */
function DocView({ text }: { text: string }) {
  const parts = useMemo(() => splitDoc(text), [text]);
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  useEffect(() => setOpen(new Set()), [text]);
  if (!shouldFold(text, parts)) return <BotText text={text} />;

  const allOpen = open.size === parts.sections.length;
  const show = (index: number) => {
    setOpen((current) => new Set(current).add(index));
    requestAnimationFrame(() =>
      document.getElementById(`doc-section-${index}`)?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };

  return (
    <>
      {parts.intro && <BotText text={parts.intro} />}
      <nav className="doc-toc" aria-label="In this doc">
        <div className="doc-toc-head">
          <span>In this doc</span>
          <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(parts.sections.map((_, i) => i)))}>
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
        </div>
        <ol>
          {parts.sections.map((section, i) => (
            <li key={i}>
              <button type="button" onClick={() => show(i)}>
                {section.title}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      {parts.sections.map((section, i) => (
        <details
          key={i}
          id={`doc-section-${i}`}
          className="doc-section"
          open={open.has(i)}
          onToggle={(event) => {
            const isOpen = (event.currentTarget as HTMLDetailsElement).open;
            setOpen((current) => {
              if (current.has(i) === isOpen) return current;
              const next = new Set(current);
              if (isOpen) next.add(i);
              else next.delete(i);
              return next;
            });
          }}
        >
          <summary>{section.title}</summary>
          {section.body && <BotText text={section.body} />}
        </details>
      ))}
    </>
  );
}

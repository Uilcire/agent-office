// A teammate's role workspace: Developer build console, PM status board,
// Designer studio, Verifier inspection and Ops status page, each in its own
// colors and type. Drawn from the teammate's board file (see shared/roles.ts).
// The phone app's copy is mobile/src/screens/RoleScreen.tsx.

import "@fontsource/barlow-condensed/latin-800.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow/latin-700.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-600.css";
import "@fontsource/figtree/latin-800.css";
import "@fontsource/fraunces/latin-500-italic.css";
import "@fontsource/fraunces/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/public-sans/latin-400.css";
import "@fontsource/public-sans/latin-600.css";
import "@fontsource/public-sans/latin-800.css";
import "@fontsource/space-grotesk/latin-700.css";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  boardPath,
  DEV_STATE,
  DEV_TONE,
  OPS_DAY,
  OPS_OVERALL,
  OPS_STATE,
  parseBoard,
  PM_GROUP_COLORS,
  PM_STATUS,
  pmProgress,
  ROLES,
  SAMPLE_BOARDS,
  type Board,
  type RoleKind,
} from "../../shared/roles";
import type { Bot } from "../../shared/types";
import { api } from "../api";
import { BackIcon, SendIcon } from "./Icons";

type BoardOf<K extends RoleKind> = Extract<Board, { kind: K }>["data"];

interface ScreenProps<K extends RoleKind> {
  bot: Bot;
  board: BoardOf<K> | null;
  busy: boolean;
  onBack: () => void;
  send: (text: string) => void;
  onSample: () => void;
}

const BG: Record<RoleKind, string> = { developer: "#0b0f0c", pm: "#f6f7fb", designer: "#f4efe6", verifier: "#f4f1e8", ops: "#ffffff" };

export function RoleScreen({
  bot,
  kind,
  busy,
  refreshKey,
  onBack,
  onSend,
}: {
  bot: Bot;
  kind: RoleKind;
  busy: boolean;
  /** Changes whenever the chat changes, so the board is read again. */
  refreshKey: string;
  onBack: () => void;
  onSend: (text: string) => void;
}) {
  /** undefined while loading; null when the teammate has no board yet. */
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  const [sample, setSample] = useState(false);
  const path = boardPath(bot.name);

  useEffect(() => {
    let live = true;
    api
      .readFile(path)
      .then((file) => live && setBoard(parseBoard(kind, file.content)))
      .catch(() => live && setBoard(null));
    return () => {
      live = false;
    };
  }, [path, kind, refreshKey]);

  const shown = board ?? (sample ? SAMPLE_BOARDS[kind] : null);
  const common = { bot, busy, onBack, send: onSend, onSample: () => setSample(true) };
  return (
    <div className="role-screen" style={{ background: BG[kind] }}>
      {sample && !board && (
        <button type="button" onClick={() => setSample(false)} style={S.sampleBar}>
          EXAMPLE · not real work · click to hide
        </button>
      )}
      {board === undefined ? null : kind === "developer" ? (
        <DevScreen {...common} board={(shown?.data as BoardOf<"developer">) ?? null} />
      ) : kind === "pm" ? (
        <PmScreen {...common} board={(shown?.data as BoardOf<"pm">) ?? null} />
      ) : kind === "designer" ? (
        <DesignScreen {...common} board={(shown?.data as BoardOf<"designer">) ?? null} />
      ) : kind === "verifier" ? (
        <VerifierScreen {...common} board={(shown?.data as BoardOf<"verifier">) ?? null} />
      ) : (
        <OpsScreen {...common} board={(shown?.data as BoardOf<"ops">) ?? null} />
      )}
    </div>
  );
}

function possessive(name: string): string {
  return name.endsWith("s") ? `${name}'` : `${name}'s`;
}

const S: Record<string, CSSProperties> = {
  col: { display: "flex", flexDirection: "column" },
  row: { display: "flex", alignItems: "center" },
  scroll: { flex: 1, overflow: "auto", display: "flex", flexDirection: "column", minHeight: 0 },
  btn: { flex: 1, minHeight: 46, cursor: "pointer", border: 0, background: "transparent", padding: "0 10px" },
  sampleBar: { border: 0, background: "#ff3b8a", color: "#fff", fontSize: 11, fontWeight: 700, letterSpacing: "0.05em", padding: "4px 0", cursor: "pointer" },
};

function Back({ color, onBack }: { color: string; onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} aria-label="Back to the chat" style={{ width: 40, height: 44, marginLeft: -10, border: 0, background: "transparent", color, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
      <BackIcon />
    </button>
  );
}

function Composer({ placeholder, box, sendColor, onSend, inputRef, extra }: { placeholder: string; box: CSSProperties; sendColor: string; onSend: (t: string) => void; inputRef?: React.RefObject<HTMLInputElement | null>; extra?: (draft: string, clear: () => void) => ReactNode }) {
  const [draft, setDraft] = useState("");
  const submit = () => {
    const value = draft.trim();
    if (!value) return;
    setDraft("");
    onSend(value);
  };
  return (
    <form
      style={{ ...S.row, gap: 8 }}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <input ref={inputRef} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} aria-label={placeholder} style={{ flex: 1, minHeight: 44, padding: "0 12px", outline: "none", ...box }} />
      {extra ? (
        extra(draft, () => setDraft(""))
      ) : (
        <button type="submit" aria-label="Send" style={{ ...box, width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}>
          <span style={{ color: sendColor, display: "flex" }}><SendIcon size={18} /></span>
        </button>
      )}
    </form>
  );
}

function Empty({ title, body, card, titleStyle, bodyStyle, linkStyle, onSample }: { title: string; body: string; card: CSSProperties; titleStyle: CSSProperties; bodyStyle: CSSProperties; linkStyle: CSSProperties; onSample: () => void }) {
  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 8, ...card }}>
      <div style={{ whiteSpace: "pre-line", ...titleStyle }}>{title}</div>
      <div style={bodyStyle}>{body}</div>
      <button type="button" onClick={onSample} style={{ alignSelf: "flex-start", border: 0, background: "transparent", padding: "4px 0", cursor: "pointer", ...linkStyle }}>
        See an example →
      </button>
    </div>
  );
}

const ask = (text: string, confirmText: string | null, send: (t: string) => void) => () => {
  if (confirmText === null || window.confirm(confirmText)) send(text);
};

// ---------- Developer: build console ----------

const DEV = { ink: "#d7e4da", muted: "#8aa392", card: "#111a14", line: "#1d3a26", green: "#00e676", yellow: "#ffc400" };
const MONO = "'IBM Plex Mono', monospace";
const GROTESK = "'Space Grotesk', sans-serif";

function DevScreen({ bot, board: b, busy, onBack, send, onSample }: ScreenProps<"developer">) {
  const input = useRef<HTMLInputElement>(null);
  const live = busy ? DEV.yellow : DEV.green;
  return (
    <div style={{ ...S.col, flex: 1, minHeight: 0, color: DEV.ink, fontFamily: MONO }}>
      <div style={{ ...S.row, padding: "14px 16px 10px", gap: 10 }}>
        <Back color={DEV.ink} onBack={onBack} />
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: GROTESK, fontWeight: 700, fontSize: 18, color: "#fff" }}>{bot.name.toUpperCase()} / BUILD</div>
          <div style={{ fontSize: 11, color: DEV.muted }}>developer console{b?.run ? ` · run ${b.run}` : ""}</div>
        </div>
        <span style={{ ...S.row, gap: 6, fontSize: 11, fontWeight: 600, color: live }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: live, boxShadow: `0 0 8px ${live}` }} />
          {busy ? "WORKING" : "ONLINE"}
        </span>
      </div>
      <div style={{ ...S.scroll, padding: "4px 16px 12px", gap: 12 }}>
        {!b ? (
          <Empty
            title={`$ ${bot.name.toLowerCase()} status\n> no build yet`}
            body={`${bot.name} hasn't started a build. Ask for one in the chat, or see what the console looks like with work on it.`}
            card={{ background: DEV.card, border: `1px solid ${DEV.line}`, borderRadius: 12 }}
            titleStyle={{ fontSize: 15, color: DEV.green, lineHeight: 1.5 }}
            bodyStyle={{ fontSize: 12, color: DEV.muted, lineHeight: 1.5 }}
            linkStyle={{ fontFamily: MONO, fontWeight: 600, fontSize: 12, color: DEV.green }}
            onSample={onSample}
          />
        ) : (
          <>
            {b.stats.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.stats.length}, minmax(0, 1fr))`, gap: 8 }}>
                {b.stats.map((s, i) => (
                  <div key={i} style={{ background: DEV.card, border: `1px solid ${DEV.line}`, borderRadius: 10, padding: 10 }}>
                    <div style={{ fontSize: 10, color: DEV.muted, letterSpacing: "0.08em" }}>{s.label}</div>
                    <div style={{ fontFamily: GROTESK, fontSize: 22, fontWeight: 700, color: DEV_TONE[s.tone] }}>{s.value}</div>
                  </div>
                ))}
              </div>
            )}
            {b.pipeline.length > 0 && (
              <div style={{ background: DEV.card, border: `1px solid ${DEV.line}`, borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ fontSize: 10, color: DEV.muted, letterSpacing: "0.08em", marginBottom: 8 }}>PIPELINE</div>
                {b.pipeline.map((s, i) => {
                  const st = DEV_STATE[s.state];
                  const last = i === b.pipeline.length - 1;
                  return (
                    <div key={i} style={{ display: "flex", gap: 10 }}>
                      <div style={{ ...S.col, alignItems: "center", width: 14, flex: "none" }}>
                        <span style={{ width: 12, height: 12, borderRadius: "50%", border: `2px solid ${st.color}`, background: st.filled ? st.color : "transparent", boxSizing: "border-box", marginTop: 3 }} />
                        {!last && <span style={{ flex: 1, width: 2, background: DEV.line, minHeight: 14 }} />}
                      </div>
                      <div style={{ flex: 1, paddingBottom: last ? 0 : 10 }}>
                        <div style={{ fontSize: 13, color: "#fff", fontWeight: 500 }}>{s.step}</div>
                        {s.detail && <div style={{ fontSize: 11, color: DEV.muted }}>{s.detail}</div>}
                      </div>
                      <span style={{ fontSize: 11, color: st.color, fontWeight: 600 }}>{st.tag}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {b.diff && (
              <div style={{ background: "#050806", border: `1px solid ${DEV.line}`, borderRadius: 12, overflow: "hidden" }}>
                <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", borderBottom: `1px solid ${DEV.line}`, fontSize: 11, color: DEV.muted }}>
                  <span>{b.diff.file}</span>
                  <span>
                    <span style={{ color: DEV.green }}>+{b.diff.added}</span> <span style={{ color: "#ff6b6b" }}>−{b.diff.removed}</span>
                  </span>
                </div>
                <div style={{ padding: "8px 0", fontSize: 12, lineHeight: 1.7, overflowX: "auto" }}>
                  {b.diff.lines.map((line, i) => {
                    const add = line.startsWith("+");
                    const del = line.startsWith("-");
                    return (
                      <div key={i} style={{ whiteSpace: "pre", padding: "0 12px", width: "max-content", minWidth: "100%", boxSizing: "border-box", background: add ? "rgba(0,230,118,0.10)" : del ? "rgba(255,107,107,0.10)" : "transparent", color: add ? "#a6ffcf" : del ? "#ffb3b3" : DEV.ink }}>
                        {line}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
      <div style={{ ...S.col, padding: "10px 16px 16px", gap: 8, borderTop: `1px solid ${DEV.line}` }}>
        <div style={{ display: "flex", gap: 8 }}>
          {b?.previewUrl && (
            <a href={b.previewUrl} target="_blank" rel="noreferrer" style={{ ...S.btn, ...S.row, justifyContent: "center", borderRadius: 10, border: "1px solid #2f5a3c", color: DEV.ink, fontSize: 13, fontWeight: 600, textDecoration: "none" }}>
              Open preview
            </a>
          )}
          <button
            type="button"
            onClick={() => (b ? input.current?.focus() : send("Start on the next item in the spec and keep your build console up to date as you go."))}
            style={{ ...S.btn, borderRadius: 10, background: DEV.green, color: "#04140a", fontFamily: MONO, fontSize: 13, fontWeight: 700 }}
          >
            {b ? "Request change" : "Start a build"}
          </button>
        </div>
        <Composer inputRef={input} placeholder={`Message ${bot.name}…`} box={{ borderRadius: 10, background: DEV.card, border: `1px solid ${DEV.line}`, color: DEV.ink, fontFamily: MONO, fontSize: 13 }} sendColor={DEV.green} onSend={send} />
      </div>
    </div>
  );
}

// ---------- PM: status board ----------

const PM = { ink: "#323338", muted: "#676879", line: "#e6e9ef", blue: "#0073ea" };
const FIG = "Figtree, sans-serif";
const OWNER_COLORS = ["#00a9a5", "#579bfc", "#ff158a", "#fdab3d", "#a25ddc"];

function PmScreen({ bot, board: b, onBack, send, onSample }: ScreenProps<"pm">) {
  const items = b ? b.groups.flatMap((g) => g.items) : [];
  const owners = [...new Set(items.map((i) => i.owner).filter(Boolean))].slice(0, 3);
  const progress = b ? pmProgress(b) : [];
  return (
    <div style={{ ...S.col, flex: 1, minHeight: 0, color: PM.ink, fontFamily: FIG }}>
      <div style={{ background: "#fff", padding: "12px 16px", ...S.row, gap: 10, borderBottom: `1px solid ${PM.line}` }}>
        <Back color={PM.ink} onBack={onBack} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 20, fontWeight: 800 }}>{b?.project || `${possessive(bot.name)} board`}</div>
          <div style={{ fontSize: 12, color: PM.muted }}>
            Run by {bot.name} (PM){b ? ` · ${items.length} items` : ""}
          </div>
        </div>
        <div style={{ display: "flex" }}>
          {owners.map((o, i) => (
            <span key={o} style={{ width: 28, height: 28, borderRadius: "50%", background: OWNER_COLORS[i], color: "#fff", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", border: "2px solid #fff", marginLeft: i ? -8 : 0 }}>
              {o[0]?.toUpperCase()}
            </span>
          ))}
        </div>
      </div>
      <div style={{ background: "#fff", padding: "0 16px", fontSize: 14, fontWeight: 600, borderBottom: `1px solid ${PM.line}` }}>
        <span style={{ display: "inline-block", padding: "10px 0", borderBottom: `3px solid ${PM.blue}` }}>Main table</span>
      </div>
      <div style={{ ...S.scroll, padding: "14px 12px", gap: 16 }}>
        {!b ? (
          <Empty
            title="No items yet"
            body={`${bot.name} hasn't set up the board. Ask for a plan in the chat, or see what a board looks like with work on it.`}
            card={{ background: "#fff", borderRadius: 8, borderLeft: `6px solid ${PM.blue}` }}
            titleStyle={{ fontSize: 18, fontWeight: 800 }}
            bodyStyle={{ fontSize: 14, color: PM.muted, lineHeight: 1.45 }}
            linkStyle={{ fontFamily: FIG, fontSize: 14, fontWeight: 600, color: PM.blue }}
            onSample={onSample}
          />
        ) : (
          <>
            {b.groups.map((g, gi) => {
              const color = PM_GROUP_COLORS[gi % PM_GROUP_COLORS.length];
              return (
                <div key={gi}>
                  <div style={{ fontSize: 15, fontWeight: 800, color, margin: "0 4px 6px" }}>{g.name}</div>
                  <div style={{ background: "#fff", borderRadius: 8, overflow: "hidden", borderLeft: `6px solid ${color}` }}>
                    {g.items.map((it, ii) => {
                      const st = PM_STATUS[it.status];
                      return (
                        <div key={ii} style={{ display: "flex", minHeight: 48, borderBottom: ii === g.items.length - 1 ? 0 : `1px solid ${PM.line}` }}>
                          <div style={{ flex: 1, minWidth: 0, padding: "8px 10px", ...S.col, justifyContent: "center" }}>
                            <div style={{ fontSize: 14, fontWeight: 600 }}>{it.title}</div>
                            <div style={{ fontSize: 12, color: PM.muted }}>{[it.owner, it.due].filter(Boolean).join(" · ")}</div>
                          </div>
                          <div style={{ width: 112, flex: "none", background: st.bg, color: st.fg, fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 6px" }}>{st.label}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {items.length > 0 && (
              <div style={{ background: "#fff", borderRadius: 8, padding: 12, ...S.col, gap: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Progress</div>
                <div style={{ display: "flex", height: 18, borderRadius: 4, overflow: "hidden" }}>
                  {progress.map((p) => (
                    <span key={p.status} style={{ flex: p.count, background: PM_STATUS[p.status].bg }} />
                  ))}
                </div>
                <div style={{ fontSize: 12, color: PM.muted }}>{progress.map((p) => `${p.count} ${PM_STATUS[p.status].label.toLowerCase()}`).join(" · ")}</div>
              </div>
            )}
          </>
        )}
      </div>
      <div style={{ background: "#fff", borderTop: `1px solid ${PM.line}`, padding: "10px 12px 16px" }}>
        <Composer
          placeholder={`Ask ${bot.name} or add an item…`}
          box={{ borderRadius: 8, border: "1px solid #c3c6d4", background: "#fff", color: PM.ink, fontFamily: FIG, fontSize: 14 }}
          sendColor={PM.blue}
          onSend={send}
          extra={(draft, clear) => (
            <button
              type="button"
              onClick={() => {
                const value = draft.trim();
                clear();
                send(value ? `Add this to the board: ${value}` : "Add a new item to the board. Ask me what it should be.");
              }}
              style={{ minHeight: 44, padding: "0 14px", borderRadius: 8, border: 0, background: PM.blue, color: "#fff", fontFamily: FIG, fontSize: 14, fontWeight: 700, cursor: "pointer" }}
            >
              + New
            </button>
          )}
        />
      </div>
    </div>
  );
}

// ---------- Designer: studio moodboard ----------

const DES = { ink: "#2b2320", muted: "#7a6a60", card: "#fffaf2", line: "#e4d9c8", rust: "#b2472a", bg: "#f4efe6" };
const SERIF = "Fraunces, serif";
const DM = "'DM Sans', sans-serif";

function DesignScreen({ bot, board: b, onBack, send, onSample }: ScreenProps<"designer">) {
  const [picked, setPicked] = useState<number | null>(null);
  const recommended = b ? Math.max(0, b.options.findIndex((o) => o.name === b.pick)) : 0;
  const index = b && b.options.length ? Math.min(picked ?? recommended, b.options.length - 1) : -1;
  const chosen = index >= 0 && b ? b.options[index] : undefined;
  return (
    <div style={{ ...S.col, flex: 1, minHeight: 0, color: DES.ink, fontFamily: DM }}>
      <div style={{ padding: "14px 18px 8px", ...S.row, gap: 10 }}>
        <Back color={DES.ink} onBack={onBack} />
        <div style={{ flex: 1, fontSize: 12, letterSpacing: "0.12em", color: DES.muted }}>{possessive(bot.name).toUpperCase()} STUDIO</div>
        {b && b.options.length > 1 && <span style={{ fontSize: 12, fontWeight: 700, color: DES.rust, border: `1px solid ${DES.rust}`, borderRadius: 999, padding: "4px 10px" }}>Pick one</span>}
      </div>
      <div style={{ ...S.scroll, padding: "0 18px 14px", gap: 14 }}>
        <div style={{ fontFamily: SERIF, fontSize: 32, fontWeight: 700, lineHeight: 1.05 }}>{b?.title || "A blank wall, for now"}</div>
        {!b || b.options.length === 0 ? (
          <Empty
            title="Nothing pinned up yet"
            body={`${bot.name} hasn't shared any directions. Ask for a few moods in the chat, or see what the studio looks like with work on it.`}
            card={{ background: DES.card, borderRadius: 16 }}
            titleStyle={{ fontFamily: SERIF, fontStyle: "italic", fontWeight: 500, fontSize: 20, color: DES.rust }}
            bodyStyle={{ fontSize: 14, color: DES.muted, lineHeight: 1.45 }}
            linkStyle={{ fontFamily: DM, fontWeight: 700, fontSize: 14, color: DES.rust }}
            onSample={onSample}
          />
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.options.length}, minmax(0, 1fr))`, gap: 10 }}>
              {b.options.map((o, i) => {
                const [accent, soft, bg, ink] = o.colors;
                const on = i === index;
                return (
                  <button key={i} type="button" onClick={() => setPicked(i)} aria-pressed={on} style={{ border: 0, padding: 0, background: "transparent", textAlign: "left", cursor: "pointer", ...S.col, gap: 6, fontFamily: DM }}>
                    <span style={{ ...S.col, gap: 5, height: 180, borderRadius: 14, background: bg, padding: "12px 8px", boxSizing: "border-box", outline: on ? `2px solid ${DES.rust}` : "none", outlineOffset: 3, width: "100%" }}>
                      <span style={{ fontFamily: SERIF, fontSize: 13, fontWeight: 700, color: ink }}>Today</span>
                      <span style={{ alignSelf: "center", width: 50, height: 50, borderRadius: "50%", border: `6px solid ${soft}`, borderTopColor: accent, borderRightColor: accent, boxSizing: "border-box", margin: "6px 0" }} />
                      {[0, 1, 2].map((k) => (
                        <span key={k} style={{ height: 14, borderRadius: 4, background: soft }} />
                      ))}
                    </span>
                    <span style={{ fontSize: 13, fontWeight: 700, color: DES.ink }}>{o.name}</span>
                    {o.note && <span style={{ fontSize: 11, color: DES.muted, lineHeight: 1.3 }}>{o.note}</span>}
                  </button>
                );
              })}
            </div>
            {chosen && (
              <div style={{ background: DES.card, borderRadius: 16, padding: 14, ...S.col, gap: 10 }}>
                <div style={{ fontSize: 11, letterSpacing: "0.12em", color: DES.muted }}>PALETTE · {chosen.name.toUpperCase()}</div>
                <div style={{ display: "flex", gap: 6 }}>
                  {chosen.colors.map((c, i) => (
                    <div key={i} style={{ flex: 1, ...S.col, gap: 4 }}>
                      <span style={{ height: 44, borderRadius: 10, background: c, border: "1px solid rgba(0,0,0,0.06)" }} />
                      <span style={{ fontSize: 10, color: DES.muted }}>{c}</span>
                    </div>
                  ))}
                </div>
                {b.fonts && (
                  <div style={{ display: "flex", alignItems: "baseline", gap: 12, borderTop: "1px solid #eadfcf", paddingTop: 10 }}>
                    <span style={{ fontFamily: SERIF, fontSize: 34, fontWeight: 700 }}>Aa</span>
                    <span style={{ fontSize: 12, color: "#5a4a40", lineHeight: 1.4 }}>
                      {b.fonts.title} for titles
                      <br />
                      {b.fonts.body} for body
                    </span>
                  </div>
                )}
              </div>
            )}
            {b.note && (
              <div style={{ background: DES.card, borderRadius: 16, padding: "12px 14px", fontSize: 13, lineHeight: 1.45 }}>
                <span style={{ fontFamily: SERIF, fontStyle: "italic", color: DES.rust }}>{bot.name}:</span> {b.note}
              </div>
            )}
          </>
        )}
      </div>
      <div style={{ padding: "10px 18px 16px", display: "flex", gap: 8, borderTop: `1px solid ${DES.line}` }}>
        <button
          type="button"
          onClick={() => send(chosen ? `None of these yet. Give me a new direction for ${b?.title || "this"}.` : "Show me three visual directions for the app, each with a palette, and pin them up in your studio.")}
          style={{ ...S.btn, minHeight: 48, borderRadius: 999, border: `1.5px solid ${DES.ink}`, color: DES.ink, fontFamily: DM, fontSize: 14, fontWeight: 700 }}
        >
          {chosen ? "New direction" : "Ask for moods"}
        </button>
        {chosen && (
          <button type="button" onClick={() => send(`Let's go with ${chosen.name}.`)} style={{ ...S.btn, flex: 1.2, minHeight: 48, borderRadius: 999, background: DES.ink, color: DES.bg, fontFamily: DM, fontSize: 14, fontWeight: 700 }}>
            Use {chosen.name}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------- Verifier: safety inspector ----------

const VER = { ink: "#111111", yellow: "#ffd60a", red: "#b3001b", green: "#1a7f37", grey: "#77736a" };
const BARLOW = "Barlow, sans-serif";
const COND = "'Barlow Condensed', sans-serif";

function VerifierScreen({ bot, board: b, onBack, send, onSample }: ScreenProps<"verifier">) {
  const failed = b?.checks.filter((c) => c.result === "fail") ?? [];
  const others = b?.checks.filter((c) => c.result !== "fail") ?? [];
  const build = b?.build ? `build ${b.build}` : "this build";
  const verdict = !b ? "NO VERDICT\nYET" : b.verdict === "fail" ? "NOT READY\nTO SHIP" : b.verdict === "pass" ? "READY\nTO SHIP" : "TESTING\nIN PROGRESS";
  const summary = b ? b.summary || (failed.length ? `${failed.length} check${failed.length === 1 ? "" : "s"} failed.` : "") : "Nothing has been inspected.";
  const sendBack = b?.sendBackTo || "the developer";
  const plural = failed.length === 1 ? "" : "s";
  const outline: CSSProperties = { ...S.btn, minHeight: 50, border: `2px solid ${VER.yellow}`, color: VER.yellow, fontFamily: BARLOW, fontSize: 14, fontWeight: 700 };
  const solid: CSSProperties = { ...S.btn, flex: 1.4, minHeight: 50, background: VER.yellow, color: VER.ink, fontFamily: BARLOW, fontSize: 15, fontWeight: 800 };
  return (
    <div style={{ ...S.col, flex: 1, minHeight: 0, color: VER.ink, fontFamily: BARLOW }}>
      <div style={{ background: VER.yellow, padding: "10px 16px 16px", ...S.col, gap: 6 }}>
        <div style={{ ...S.row, gap: 8 }}>
          <Back color={VER.ink} onBack={onBack} />
          <div style={{ flex: 1, fontWeight: 700, fontSize: 14 }}>{bot.name.toUpperCase()} · VERIFIER</div>
          {b?.build && <span style={{ fontWeight: 700, fontSize: 12, background: VER.ink, color: VER.yellow, padding: "4px 8px" }}>BUILD {b.build.toUpperCase()}</span>}
        </div>
        <div style={{ fontFamily: COND, fontWeight: 800, fontSize: 46, lineHeight: 0.95, whiteSpace: "pre-line", color: b?.verdict === "pass" ? VER.green : VER.ink }}>{verdict}</div>
        {summary && <div style={{ fontSize: 14, fontWeight: 600 }}>{summary}</div>}
      </div>
      <div aria-hidden="true" style={{ height: 12, flex: "none", background: `repeating-linear-gradient(-45deg, ${VER.ink} 0 10px, ${VER.yellow} 10px 20px)` }} />
      <div style={{ ...S.scroll, padding: "14px 16px", gap: 10 }}>
        {!b ? (
          <Empty
            title="NO INSPECTION ON FILE"
            body={`${bot.name} hasn't checked a build yet. Hand one over in the chat, or see what an inspection looks like.`}
            card={{ background: "#fff", border: `3px solid ${VER.ink}` }}
            titleStyle={{ fontFamily: COND, fontWeight: 800, fontSize: 22 }}
            bodyStyle={{ fontSize: 14, lineHeight: 1.45, fontWeight: 500 }}
            linkStyle={{ fontFamily: BARLOW, fontWeight: 700, fontSize: 14, color: VER.ink, textDecoration: "underline" }}
            onSample={onSample}
          />
        ) : (
          <>
            {b.checks.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 6 }}>
                {b.checks.map((c, i) => (
                  <div key={i} style={{ height: 54, background: c.result === "fail" ? VER.red : c.result === "pass" ? VER.green : VER.grey, color: "#fff", ...S.col, alignItems: "center", justifyContent: "center", fontFamily: COND, fontWeight: 800 }}>
                    <span style={{ fontSize: 22, lineHeight: 1 }}>{i + 1}</span>
                    <span style={{ fontSize: 11 }}>{c.result === "pending" ? "WAIT" : c.result.toUpperCase()}</span>
                  </div>
                ))}
              </div>
            )}
            {failed.map((c) => (
              <div key={c.name} style={{ background: "#fff", border: `3px solid ${VER.ink}`, padding: "12px 14px", ...S.col, gap: 6 }}>
                <div style={{ fontFamily: COND, fontWeight: 800, fontSize: 20, color: VER.red }}>CHECK {b.checks.indexOf(c) + 1} · FAILED</div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{c.name}</div>
                {c.found && (
                  <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                    <b>Found:</b> {c.found}
                  </div>
                )}
                {c.repro && (
                  <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                    <b>Repro:</b> {c.repro}
                  </div>
                )}
                {!!c.evidence?.length && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                    {c.evidence.map((e) => (
                      <span key={e} style={{ fontSize: 12, fontWeight: 700, border: `2px solid ${VER.ink}`, padding: "3px 8px" }}>
                        {e.toUpperCase()}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {others.map((c) => (
              <div key={c.name} style={{ ...S.row, gap: 10, background: "#fff", padding: "10px 12px", borderLeft: `6px solid ${c.result === "pass" ? VER.green : VER.grey}` }}>
                <span style={{ fontFamily: COND, fontWeight: 800, fontSize: 16, color: c.result === "pass" ? VER.green : VER.grey, width: 44 }}>{c.result === "pass" ? "PASS" : "WAIT"}</span>
                <span style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{c.name}</span>
              </div>
            ))}
          </>
        )}
      </div>
      <div style={{ padding: "10px 16px 16px", display: "flex", gap: 8, background: VER.ink }}>
        {!b ? (
          <button type="button" onClick={() => send("Inspect the latest build against the acceptance criteria and post your verdict.")} style={{ ...solid, flex: 1 }}>
            ASK FOR AN INSPECTION
          </button>
        ) : b.verdict === "fail" ? (
          <>
            <button
              type="button"
              style={outline}
              onClick={ask(
                `I'm overriding the failed check${plural} on ${build}. I accept the risk; mark it cleared to ship.`,
                `${bot.name} found ${failed.length || "a"} failed check${plural} on ${build}. Ship anyway?`,
                send,
              )}
            >
              OVERRIDE
            </button>
            <button type="button" style={solid} onClick={() => send(`Send ${build} back to ${sendBack} with the failed checks and repro steps, and write them up in a file they can work from.`)}>
              SEND BACK TO {sendBack.toUpperCase()}
            </button>
          </>
        ) : (
          <>
            <button type="button" style={outline} onClick={() => send(`Run every check on ${build} again and update the verdict.`)}>
              RUN AGAIN
            </button>
            <button type="button" style={solid} onClick={() => send(b.verdict === "pass" ? `Good. Mark ${build} as cleared to ship.` : `Where are you on ${build}? What's left to check?`)}>
              {b.verdict === "pass" ? "CLEAR TO SHIP" : "WHERE ARE WE?"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Ops: status page ----------

const OPS = { ink: "#1b1f23", muted: "#5c6670", line: "#e6e8eb" };
const PUB = "'Public Sans', sans-serif";

function OpsScreen({ bot, board: b, onBack, send, onSample }: ScreenProps<"ops">) {
  const overall = b ? OPS_OVERALL[b.overall] : null;
  return (
    <div style={{ ...S.col, flex: 1, minHeight: 0, color: OPS.ink, fontFamily: PUB }}>
      <div style={{ padding: "10px 16px", ...S.row, gap: 8, borderBottom: `1px solid ${OPS.line}` }}>
        <Back color={OPS.ink} onBack={onBack} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{b?.app ? `${b.app} status` : "Status"}</div>
          <div style={{ fontSize: 12, color: OPS.muted }}>{bot.name} · Release/Ops</div>
        </div>
      </div>
      <div style={{ ...S.scroll, padding: "14px 16px", gap: 14 }}>
        {!b || !overall ? (
          <Empty
            title="No status yet"
            body={`${bot.name} isn't watching a release yet. Ask for a status check in the chat, or see what the status page looks like.`}
            card={{ border: `1px solid ${OPS.line}`, borderRadius: 10 }}
            titleStyle={{ fontWeight: 800, fontSize: 17 }}
            bodyStyle={{ fontSize: 14, color: OPS.muted, lineHeight: 1.45 }}
            linkStyle={{ fontFamily: PUB, fontWeight: 600, fontSize: 14, color: "#0a6b3d" }}
            onSample={onSample}
          />
        ) : (
          <>
            <div style={{ background: overall.bg, border: `1px solid ${overall.border}`, borderRadius: 10, padding: 14, ...S.row, gap: 12 }}>
              <span style={{ width: 28, height: 28, flex: "none", borderRadius: "50%", background: overall.dot, color: "#fff", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{b.overall === "normal" ? "✓" : "!"}</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 17, color: overall.ink }}>{overall.title}</div>
                {b.summary && <div style={{ fontSize: 12, color: overall.sub }}>{b.summary}</div>}
              </div>
            </div>
            {b.stats.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${b.stats.length}, minmax(0, 1fr))`, gap: 8 }}>
                {b.stats.map((s, i) => (
                  <div key={i} style={{ border: `1px solid ${OPS.line}`, borderRadius: 10, padding: 10 }}>
                    <div style={{ fontSize: 20, fontWeight: 800 }}>{s.value}</div>
                    <div style={{ fontSize: 11, color: OPS.muted }}>{s.label}</div>
                  </div>
                ))}
              </div>
            )}
            {b.systems.map((sys, i) => {
              const st = OPS_STATE[sys.state];
              return (
                <div key={i} style={{ ...S.col, gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <span style={{ fontWeight: 600 }}>{sys.name}</span>
                    <span style={{ color: st.color, fontWeight: 600 }}>{st.label}</span>
                  </div>
                  <div style={{ display: "flex", gap: 2, height: 26 }}>
                    {sys.days.split("").map((d, k) => (
                      <span key={k} style={{ flex: 1, borderRadius: 2, background: OPS_DAY[d] ?? OPS_DAY["-"] }} />
                    ))}
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: OPS.muted }}>
                    <span>30 days ago</span>
                    <span>{sys.note}</span>
                    <span>Today</span>
                  </div>
                </div>
              );
            })}
            {b.incidents.length > 0 && (
              <div style={{ borderTop: `1px solid ${OPS.line}`, paddingTop: 12, ...S.col, gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Past incidents</div>
                {b.incidents.map((inc, i) => (
                  <div key={i} style={{ fontSize: 13, lineHeight: 1.45 }}>
                    <b style={{ color: /resolved/i.test(inc.status) ? "#b42318" : "#8a5a00" }}>{[inc.date, inc.status].filter(Boolean).join(" · ")}</b>
                    <br />
                    {inc.text}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div style={{ padding: "10px 16px 16px", display: "flex", gap: 8, borderTop: `1px solid ${OPS.line}` }}>
        {!b ? (
          <button type="button" onClick={() => send("Check how the app is doing and put the results on your status page.")} style={{ ...S.btn, borderRadius: 8, background: OPS.ink, color: "#fff", fontFamily: PUB, fontSize: 13, fontWeight: 700 }}>
            Run a status check
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={ask("Roll back to the last good build and tell me what changed.", `Ask ${bot.name} to roll back to the last good build?`, send)}
              style={{ ...S.btn, borderRadius: 8, border: "1px solid #c9ced4", background: "#fff", color: OPS.ink, fontFamily: PUB, fontSize: 13, fontWeight: 700 }}
            >
              Roll back
            </button>
            <button
              type="button"
              onClick={ask("Approved: submit the current build for App Store release, and keep the status page up to date.", `Tell ${bot.name} you approve submitting the current build to the App Store?`, send)}
              style={{ ...S.btn, flex: 1.5, borderRadius: 8, background: OPS.ink, color: "#fff", fontFamily: PUB, fontSize: 13, fontWeight: 700 }}
            >
              Approve App Store release
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** The bar in a chat that opens the teammate's role screen. */
export function RoleBar({ bot, kind, onOpen }: { bot: Bot; kind: RoleKind; onOpen: () => void }) {
  const role = ROLES[kind];
  return (
    <button type="button" className="role-bar" onClick={onOpen} style={{ background: role.color, color: role.ink }}>
      <span>
        Open {possessive(bot.name)} {role.screen}
      </span>
      <span aria-hidden="true">›</span>
    </button>
  );
}

// Role workspaces: a screen of its own for each kind of teammate on an app
// team (Developer, PM, Designer, Verifier, Release/Ops), each in its own
// design language so the user can tell at a glance whose desk they are at.
//
// A teammate keeps their screen up to date by writing a "board": a workspace
// file at boards/<Name>.md that holds one JSON block in the shape below. The
// web app (src/components/RoleScreen.tsx) and the phone app
// (mobile/src/screens/RoleScreen.tsx) draw it. The designs come from the
// Claude Design canvas "App pod: org chart and role screens", page "v2".

import type { Bot } from "./types";

export type RoleKind = "developer" | "pm" | "designer" | "verifier" | "ops";

export interface RoleInfo {
  kind: RoleKind;
  /** What the screen is called, after the teammate's name: "Leo's build console". */
  screen: string;
  /** The color the chat uses for the button that opens the screen. */
  color: string;
  ink: string;
}

export const ROLES: Record<RoleKind, RoleInfo> = {
  developer: { kind: "developer", screen: "build console", color: "#0b0f0c", ink: "#00e676" },
  pm: { kind: "pm", screen: "status board", color: "#0073ea", ink: "#ffffff" },
  designer: { kind: "designer", screen: "studio", color: "#f4efe6", ink: "#b2472a" },
  verifier: { kind: "verifier", screen: "inspection", color: "#ffd60a", ink: "#111111" },
  ops: { kind: "ops", screen: "status page", color: "#e8f6ee", ink: "#0a6b3d" },
};

/** Which workspace a teammate gets, read from their job title. Null for a job outside an app team. */
export function roleKindOf(role: string): RoleKind | null {
  const r = ` ${role.toLowerCase()} `;
  if (/verif|\bqa\b|quality|tester|\btest|inspector|acceptance|审核|测试|验证/.test(r)) return "verifier";
  if (/\bops\b|devops|release|\bsre\b|reliability|operations|deploy|infra|运维|发布/.test(r)) return "ops";
  if (/product manager|\bpm\b|project manager|product owner|product lead|program manager|scrum|产品经理|项目经理/.test(r)) return "pm";
  if (/design|\bux\b|\bui\b|art director|illustrat|设计/.test(r)) return "designer";
  if (/develop|engineer|programmer|coder|\bdev\b|builder|full.?stack|front.?end|back.?end|\bios\b|android|开发|工程师|程序员/.test(r)) return "developer";
  if (/product|产品/.test(r)) return "pm";
  return null;
}

/** Where a teammate keeps their board in the shared workspace. */
export function boardPath(name: string): string {
  const safe = name.replace(/[^\p{L}\p{N} ._-]/gu, "").trim().replace(/^\.+/, "") || "teammate";
  return `boards/${safe}.md`;
}

// ---------- the boards ----------

export type Tone = "good" | "warn" | "bad" | "plain";

export interface DevBoard {
  run?: string;
  stats: { label: string; value: string; tone: Tone }[];
  pipeline: { step: string; detail: string; state: "done" | "running" | "blocked" | "todo" }[];
  diff: { file: string; added: number; removed: number; lines: string[] } | null;
  previewUrl?: string;
}

export type PmStatus = "your_call" | "working" | "verifying" | "stuck" | "done" | "not_started";

export interface PmBoard {
  project: string;
  groups: { name: string; items: { title: string; owner: string; due: string; status: PmStatus }[] }[];
}

export interface DesignBoard {
  title: string;
  options: { name: string; note: string; colors: string[] }[];
  /** The option the designer recommends, by name. */
  pick?: string;
  fonts?: { title: string; body: string };
  note?: string;
}

export interface VerifierBoard {
  build: string;
  verdict: "pass" | "fail" | "testing";
  summary: string;
  checks: { name: string; result: "pass" | "fail" | "pending"; found?: string; repro?: string; evidence?: string[] }[];
  /** Who a failed build goes back to, such as the developer's name. */
  sendBackTo?: string;
}

export type SystemState = "operational" | "degraded" | "outage" | "not_built";

export interface OpsBoard {
  app: string;
  overall: "normal" | "degraded" | "outage";
  summary: string;
  stats: { label: string; value: string }[];
  /** days: the last 30 days, oldest first, one letter a day: g ok, y degraded, r down, - no data. */
  systems: { name: string; state: SystemState; note: string; days: string }[];
  incidents: { date: string; status: string; text: string }[];
}

export type Board =
  | { kind: "developer"; data: DevBoard }
  | { kind: "pm"; data: PmBoard }
  | { kind: "designer"; data: DesignBoard }
  | { kind: "verifier"; data: VerifierBoard }
  | { kind: "ops"; data: OpsBoard };

// ---------- reading a board out of its file ----------

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, max = 200): string => (typeof v === "string" ? v.trim().slice(0, max) : typeof v === "number" ? String(v) : "");
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.round(v)) : Number.parseInt(str(v), 10) || 0);
function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  const s = str(v).toLowerCase().replace(/[\s-]+/g, "_");
  return (options as readonly string[]).includes(s) ? (s as T) : fallback;
}
const COLOR = /^#[0-9a-f]{6}$/i;

/** The JSON inside a board file: its first ```json block, or the whole file if it is bare JSON. */
export function boardJson(content: string): unknown {
  const fenced = content.match(/```(?:json)?\s*\n([\s\S]*?)\n```/);
  const text = fenced ? fenced[1] : content.trim().startsWith("{") ? content : null;
  if (text === null) throw new Error("The board has no ```json block.");
  return JSON.parse(text);
}

/** Read a board for a role. Null when the file has no usable JSON. Missing fields become empty. */
export function parseBoard(kind: RoleKind, content: string): Board | null {
  let raw: Obj;
  try {
    raw = obj(boardJson(content));
  } catch {
    return null;
  }
  switch (kind) {
    case "developer": {
      const diff = obj(raw.diff);
      return {
        kind,
        data: {
          run: str(raw.run, 20) || undefined,
          stats: arr(raw.stats)
            .slice(0, 3)
            .map((s) => ({ label: str(obj(s).label, 12), value: str(obj(s).value, 10), tone: oneOf(obj(s).tone, ["good", "warn", "bad", "plain"] as const, "plain") })),
          pipeline: arr(raw.pipeline)
            .slice(0, 10)
            .map((s) => ({ step: str(obj(s).step, 60), detail: str(obj(s).detail, 120), state: oneOf(obj(s).state, ["done", "running", "blocked", "todo"] as const, "todo") })),
          diff: str(diff.file)
            ? { file: str(diff.file, 80), added: num(diff.added), removed: num(diff.removed), lines: arr(diff.lines).slice(0, 12).map((l) => str(l, 160)) }
            : null,
          previewUrl: /^https?:\/\//.test(str(raw.previewUrl, 500)) ? str(raw.previewUrl, 500) : undefined,
        },
      };
    }
    case "pm":
      return {
        kind,
        data: {
          project: str(raw.project, 60),
          groups: arr(raw.groups)
            .slice(0, 6)
            .map((g) => ({
              name: str(obj(g).name, 40),
              items: arr(obj(g).items)
                .slice(0, 20)
                .map((i) => ({
                  title: str(obj(i).title, 100),
                  owner: str(obj(i).owner, 30),
                  due: str(obj(i).due, 20),
                  status: oneOf(obj(i).status, ["your_call", "working", "verifying", "stuck", "done", "not_started"] as const, "not_started"),
                })),
            })),
        },
      };
    case "designer": {
      const fonts = obj(raw.fonts);
      return {
        kind,
        data: {
          title: str(raw.title, 80),
          options: arr(raw.options)
            .slice(0, 3)
            .map((o) => ({
              name: str(obj(o).name, 20),
              note: str(obj(o).note, 60),
              colors: arr(obj(o).colors).map((c) => str(c, 7)).filter((c) => COLOR.test(c)).slice(0, 5),
            }))
            .filter((o) => o.colors.length >= 4),
          pick: str(raw.pick, 20) || undefined,
          fonts: str(fonts.title) ? { title: str(fonts.title, 40), body: str(fonts.body, 40) } : undefined,
          note: str(raw.note, 400) || undefined,
        },
      };
    }
    case "verifier":
      return {
        kind,
        data: {
          build: str(raw.build, 20),
          verdict: oneOf(raw.verdict, ["pass", "fail", "testing"] as const, "testing"),
          summary: str(raw.summary, 120),
          checks: arr(raw.checks)
            .slice(0, 20)
            .map((c) => ({
              name: str(obj(c).name, 100),
              result: oneOf(obj(c).result, ["pass", "fail", "pending"] as const, "pending"),
              found: str(obj(c).found, 240) || undefined,
              repro: str(obj(c).repro, 240) || undefined,
              evidence: arr(obj(c).evidence).map((e) => str(e, 24)).filter(Boolean).slice(0, 4),
            })),
          sendBackTo: str(raw.sendBackTo, 30) || undefined,
        },
      };
    case "ops":
      return {
        kind,
        data: {
          app: str(raw.app, 60),
          overall: oneOf(raw.overall, ["normal", "degraded", "outage"] as const, "normal"),
          summary: str(raw.summary, 120),
          stats: arr(raw.stats)
            .slice(0, 3)
            .map((s) => ({ label: str(obj(s).label, 16), value: str(obj(s).value, 10) })),
          systems: arr(raw.systems)
            .slice(0, 6)
            .map((s) => ({
              name: str(obj(s).name, 40),
              state: oneOf(obj(s).state, ["operational", "degraded", "outage", "not_built"] as const, "operational"),
              note: str(obj(s).note, 60),
              days: str(obj(s).days, 30).padStart(30, "-").replace(/[^gyr-]/gi, "-").toLowerCase(),
            })),
          incidents: arr(raw.incidents)
            .slice(0, 5)
            .map((i) => ({ date: str(obj(i).date, 20), status: str(obj(i).status, 20), text: str(obj(i).text, 240) })),
        },
      };
  }
}

/** Throws a message the model can act on when a board file it is about to write cannot be read. */
export function checkBoardFile(content: string): void {
  try {
    boardJson(content);
  } catch (err) {
    throw new Error(
      `This board file must hold one valid \`\`\`json block (${err instanceof Error ? err.message : "unreadable"}). Fix the JSON and write the file again.`,
    );
  }
}

// ---------- what a teammate is told ----------

const SHAPES: Record<RoleKind, string> = {
  developer: `{"run": "42", "stats": [{"label": "TESTS", "value": "12/12", "tone": "good"}, {"label": "FILES", "value": "6", "tone": "plain"}, {"label": "TASK", "value": "4/9", "tone": "plain"}], "pipeline": [{"step": "Read spec", "detail": "Criterion 3: streaks", "state": "done"}, {"step": "Write code", "detail": "streak.ts, Today.tsx", "state": "done"}, {"step": "Run tests", "detail": "12 passed", "state": "running"}, {"step": "Merge", "detail": "Unlocks when the verifier passes", "state": "blocked"}], "diff": {"file": "Today.tsx", "added": 38, "removed": 6, "lines": ["- return <Row title={habit.name} />;", "+ const streak = getStreak(habit.log);"]}, "previewUrl": "https://..."}
tone is good, warn, bad or plain. state is done, running, blocked or todo. diff and previewUrl are optional; diff shows a few key lines of your latest change.`,
  pm: `{"project": "Habit tracker", "groups": [{"name": "Needs you", "items": [{"title": "Sign in with Apple in MVP?", "owner": "Sam", "due": "Today", "status": "your_call"}]}, {"name": "This sprint", "items": [{"title": "Streak counter", "owner": "Leo", "due": "Dec 18", "status": "verifying"}]}]}
status is your_call (the user must decide), working, verifying, stuck, done or not_started. Put decisions the user owes first, in a group called "Needs you".`,
  designer: `{"title": "Three moods for Today", "options": [{"name": "Calm", "note": "Quiet blues, lots of air", "colors": ["#3a6ea5", "#d6e3f0", "#eef3f8", "#1d2b3a", "#ffffff"]}], "pick": "Calm", "fonts": {"title": "Fraunces", "body": "DM Sans"}, "note": "Why you recommend your pick, in one or two sentences."}
Give two or three options. Each has exactly five colors in this order: accent, soft accent, background, text, surface. pick is the option you recommend.`,
  verifier: `{"build": "42", "verdict": "fail", "summary": "1 check failed. Merge stays locked.", "checks": [{"name": "Streak survives midnight", "result": "fail", "found": "Streak dropped from 5 to 0 at 00:00.", "repro": "Set the clock to 23:59, open Today, wait 1 min.", "evidence": ["TEST LOG"]}, {"name": "Tap marks a habit done", "result": "pass"}], "sendBackTo": "Leo"}
verdict is pass, fail or testing; result is pass, fail or pending. Give found and repro for every failed check. sendBackTo names whoever fixes failures. Never pass a build you have not checked.`,
  ops: `{"app": "Habit tracker", "overall": "normal", "summary": "Build 42 on TestFlight, checked 2 min ago", "stats": [{"label": "crash-free", "value": "99.8%"}, {"label": "app start", "value": "1.2s"}, {"label": "testers", "value": "1"}], "systems": [{"name": "iOS app (TestFlight)", "state": "operational", "note": "99.8% crash-free", "days": "ggggggggggggggggggggggggggggrg"}], "incidents": [{"date": "Dec 17", "status": "Resolved", "text": "Build 41 crashed on launch on iOS 17. Rolled back in 6 min."}]}
overall is normal, degraded or outage. state is operational, degraded, outage or not_built. days is the last 30 days, oldest first, one letter a day: g fine, y degraded, r down, - no data.`,
};

const PURPOSE: Record<RoleKind, string> = {
  developer: "your build console: the pipeline of the change you are working on, from spec to merge, with test results and the key lines of the diff",
  pm: "your status board: every work item with its owner, due date and status, and the decisions the user owes",
  designer: "your studio: the design directions you are offering, each with its palette, plus your recommendation",
  verifier: "your inspection: the verdict on the latest build and the result of every check, with what you found and how to reproduce each failure",
  ops: "your status page: whether the app is healthy, its key numbers, each system's last 30 days, and past incidents",
};

/** Added to the instructions of a teammate with a role workspace. Empty for everyone else. */
export function boardPrompt(bot: Pick<Bot, "name" | "role">): string {
  const kind = roleKindOf(bot.role);
  if (!kind) return "";
  const path = boardPath(bot.name);
  return `The office app gives you a workspace screen of your own: ${PURPOSE[kind]}. The user opens it from your chat. It is drawn from the workspace file ${path}, which you keep up to date with write_file whenever your work changes: start the file with a one-line Markdown heading, then exactly one \`\`\`json block in this shape:
${SHAPES[kind]}
Only write what is true: leave out what you do not know rather than inventing numbers. Keep text short; the screen is read on a phone. After updating it, mention it briefly in your reply, like [your ${ROLES[kind].screen}](file:${path}).`;
}

// ---------- examples ----------

/** What each screen looks like with work on it, shown from the empty state so the user can see it before any work exists. */
export const SAMPLE_BOARDS: { [K in RoleKind]: Extract<Board, { kind: K }> } = {
  developer: {
    kind: "developer",
    data: {
      run: "42",
      stats: [
        { label: "TESTS", value: "12/12", tone: "good" },
        { label: "FILES", value: "6", tone: "plain" },
        { label: "TASK", value: "4/9", tone: "plain" },
      ],
      pipeline: [
        { step: "Read spec", detail: "Criterion 3: streaks", state: "done" },
        { step: "Write code", detail: "streak.ts, Today.tsx", state: "done" },
        { step: "Run tests", detail: "12 passed in 3.1s", state: "done" },
        { step: "Build preview", detail: "iOS bundle #42", state: "done" },
        { step: "Verifier", detail: "Vera is testing the app", state: "running" },
        { step: "Merge", detail: "Unlocks when Vera passes", state: "blocked" },
      ],
      diff: {
        file: "Today.tsx",
        added: 38,
        removed: 6,
        lines: ["- return <Row title={habit.name} />;", "+ const streak = getStreak(habit.log);", "+ return <Row badge={`${streak} days`} />;"],
      },
    },
  },
  pm: {
    kind: "pm",
    data: {
      project: "Habit tracker",
      groups: [
        {
          name: "Needs you",
          items: [
            { title: "Sign in with Apple in MVP?", owner: "Sam", due: "Today", status: "your_call" },
            { title: "Reminder time: fixed or user-set?", owner: "Sam", due: "Today", status: "your_call" },
          ],
        },
        {
          name: "This sprint",
          items: [
            { title: "Streak counter", owner: "Leo", due: "Dec 18", status: "verifying" },
            { title: "Today screen, warm theme", owner: "Mia", due: "Dec 19", status: "working" },
            { title: "Reminder notifications", owner: "Leo", due: "Dec 20", status: "stuck" },
            { title: "Acceptance criteria v3", owner: "Sam", due: "Dec 17", status: "done" },
          ],
        },
      ],
    },
  },
  designer: {
    kind: "designer",
    data: {
      title: "Three moods for Today",
      options: [
        { name: "Calm", note: "Quiet blues, lots of air", colors: ["#3a6ea5", "#d6e3f0", "#eef3f8", "#1d2b3a", "#ffffff"] },
        { name: "Warm", note: "Coral ring as the hero", colors: ["#e2552d", "#fbd9c8", "#fff1e8", "#3a1d12", "#ffffff"] },
        { name: "Night", note: "Dark, for bedtime habits", colors: ["#a98bff", "#3a3550", "#1d1b26", "#f3eefe", "#000000"] },
      ],
      pick: "Warm",
      fonts: { title: "Fraunces", body: "DM Sans" },
      note: "I'd go with Warm. The ring reads well at a glance and matches the icon.",
    },
  },
  verifier: {
    kind: "verifier",
    data: {
      build: "42",
      verdict: "fail",
      summary: "1 check failed. Merge stays locked.",
      checks: [
        { name: "Tap marks a habit done", result: "pass" },
        { name: "Streak grows each day", result: "pass" },
        { name: "Missed day resets", result: "pass" },
        {
          name: "Streak survives midnight and time zones",
          result: "fail",
          found: "Walk streak dropped from 5 to 0 at 00:00.",
          repro: "Set the clock to 23:59, open Today, wait 1 min.",
          evidence: ["CLIP 0:18", "2 PHOTOS", "TEST LOG"],
        },
        { name: "20 habits, no lag", result: "pass" },
      ],
      sendBackTo: "Leo",
    },
  },
  ops: {
    kind: "ops",
    data: {
      app: "Habit tracker",
      overall: "normal",
      summary: "Build 42 on TestFlight, checked 2 min ago",
      stats: [
        { label: "crash-free", value: "99.8%" },
        { label: "app start", value: "1.2s" },
        { label: "tester", value: "1" },
      ],
      systems: [
        { name: "iOS app (TestFlight)", state: "operational", note: "99.8% crash-free", days: "ggggggggggggggggggggggggggggrg" },
        { name: "Sync backend", state: "not_built", note: "Planned for v2", days: "------------------------------" },
        { name: "Reminder notifications", state: "degraded", note: "2 late reminders", days: "gggggggggggggggggggggggggg" + "yggy" },
      ],
      incidents: [{ date: "Dec 17", status: "Resolved", text: "Build 41 crashed on launch on iOS 17. Rolled back in 6 min." }],
    },
  },
};

// ---------- shared bits of the screens ----------

export const PM_STATUS: Record<PmStatus, { label: string; bg: string; fg: string }> = {
  your_call: { label: "Your call", bg: "#a25ddc", fg: "#ffffff" },
  working: { label: "Working on it", bg: "#fdab3d", fg: "#323338" },
  verifying: { label: "Verifying", bg: "#579bfc", fg: "#0b2545" },
  stuck: { label: "Stuck", bg: "#c1283f", fg: "#ffffff" },
  done: { label: "Done", bg: "#00c875", fg: "#123b26" },
  not_started: { label: "Not started", bg: "#c4c4c4", fg: "#323338" },
};

/** Group colors on the status board, in order. */
export const PM_GROUP_COLORS = ["#a25ddc", "#0073ea", "#00c875", "#fdab3d", "#ff158a", "#579bfc"];

export const OPS_DAY: Record<string, string> = { g: "#2fb36a", y: "#f2b01e", r: "#d63a2f", "-": "#e6e8eb" };
export const OPS_STATE: Record<SystemState, { label: string; color: string }> = {
  operational: { label: "Operational", color: "#0a6b3d" },
  degraded: { label: "Degraded", color: "#8a5a00" },
  outage: { label: "Outage", color: "#b42318" },
  not_built: { label: "Not built yet", color: "#5c6670" },
};
export const OPS_OVERALL: Record<OpsBoard["overall"], { title: string; bg: string; border: string; ink: string; sub: string; dot: string }> = {
  normal: { title: "All systems normal", bg: "#e8f6ee", border: "#b7e2c8", ink: "#0a6b3d", sub: "#2f5d43", dot: "#1f9d55" },
  degraded: { title: "Some systems degraded", bg: "#fff6e0", border: "#f2d58a", ink: "#8a5a00", sub: "#6b4a07", dot: "#f2b01e" },
  outage: { title: "Major outage", bg: "#fdecea", border: "#f4b9b2", ink: "#b42318", sub: "#7a271a", dot: "#d63a2f" },
};

export const DEV_TONE: Record<Tone, string> = { good: "#00e676", warn: "#ffc400", bad: "#ff6b6b", plain: "#ffffff" };
export const DEV_STATE: Record<DevBoard["pipeline"][number]["state"], { color: string; filled: boolean; tag: string }> = {
  done: { color: "#00e676", filled: true, tag: "DONE" },
  running: { color: "#ffc400", filled: false, tag: "RUNNING" },
  blocked: { color: "#5f7a68", filled: false, tag: "LOCKED" },
  todo: { color: "#5f7a68", filled: false, tag: "TODO" },
};

/** The status board's progress bar: how many items are in each state. */
export function pmProgress(board: PmBoard): { status: PmStatus; count: number }[] {
  const order: PmStatus[] = ["done", "working", "verifying", "stuck", "your_call", "not_started"];
  const all = board.groups.flatMap((g) => g.items);
  return order.map((status) => ({ status, count: all.filter((i) => i.status === status).length })).filter((p) => p.count > 0);
}

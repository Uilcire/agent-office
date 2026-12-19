// What each bot is told and shown: its standing instructions, and the
// conversation so far from its own point of view.

import { HR_CHAT_ID, HR_ROOM_NAME, type Bot, type Message, type Resume, type Room } from "../shared/types";
import { boardPrompt } from "../shared/roles";
import type { ChatTurn } from "./llm";

/** What a bot replies in a room when it has nothing to add. Never shown to the user. */
export const PASS = "[pass]";

/** Who wrote a room message, as the transcript names them. HR speaks in a room only to brief a new team. */
function speakerName(message: Message, botsById: Map<string, Bot>): string {
  if (message.sender === "user") return "User";
  if (message.authorId === HR_CHAT_ID) return HR_ROOM_NAME;
  return (message.authorId && botsById.get(message.authorId)?.name) || "Former teammate";
}

function resumeText(resume: Resume): string {
  const list = (title: string, items: string[]) => (items.length ? `${title}:\n${items.map((item) => `- ${item}`).join("\n")}` : "");
  return [
    resume.summary,
    list("What you can do", resume.capabilities),
    list("Skills", resume.skills),
    list("Qualities", resume.qualities),
  ]
    .filter(Boolean)
    .join("\n");
}

function identity(bot: Bot, officeName: string): string {
  const personality = bot.personality.trim() || "No particular personality was given; be a friendly, capable colleague.";
  return [
    `You are ${bot.name}, the ${bot.role} at "${officeName}", a small virtual office where one person (the user) works alongside AI teammates. Each teammate has their own desk, job and personality.`,
    `Your personality and how you work, as the user described it when they hired you:\n${personality}`,
    boardPrompt(bot),
    bot.resume ? `Your resume, which HR wrote from what the user asked for when hiring you:\n${resumeText(bot.resume)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Standing instructions for a one-to-one chat. */
export function dmSystemPrompt(bot: Bot, officeName: string): string {
  return [
    identity(bot, officeName),
    `The user is messaging you one-to-one in the office chat app, the way they would message a colleague. Stay in character as ${bot.name} for the whole conversation, and bring real substance to the job in your title. Write the way a colleague would in a messaging app: conversational, and as short as the question allows. Save longer, structured answers for requests that need them.`,
  ].join("\n\n");
}

/** Standing instructions for a task force: a small group chat about one project. */
export function roomSystemPrompt(bot: Bot, room: Room, members: Bot[], officeName: string): string {
  const others = members.filter((m) => m.id !== bot.id);
  const roster =
    others.length === 0
      ? "No other teammates are on this task force; it is just you and the user."
      : `The other teammates on the task force are: ${others.map((m) => `${m.name} (${m.role})`).join(", ")}.`;
  const example = others[0]?.name ?? "Name";
  return [
    identity(bot, officeName),
    `You are on a task force called "${room.name}" with the user: a small group chat focused on that one project. ${roster} Keep the discussion on that project. It runs like a good working session: whoever has the most to contribute to what was just said speaks next, and not everyone needs to speak. You have been given the floor now.`,
    `How the transcript is written: a message from someone else starts with their name in square brackets, such as "[User]: ..." for the user or "[${example}]: ..." for a teammate. Your own earlier messages appear with no prefix. A message from "[${HR_ROOM_NAME}]" is HR, who hired the team, passing on what the user wants from it; HR does not take part in the work.`,
    `Write only your own message, as ${bot.name}, with no name prefix, and never write lines for anyone else. Speak the way people do in a working session: usually a few sentences. Respond to what the others actually said: build on it, disagree with it, or move the work forward, and bring the angle your job gives you. Do not repeat a point that has already been made.`,
    others.length > 0
      ? `If a teammate should weigh in, mention them with @ and their name, for example "@${example}, can you check that?", and they will speak next.`
      : "",
    `If you have nothing useful to add right now, reply with exactly ${PASS} and nothing else. Nobody sees it, and staying quiet is better than repeating others.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Join neighbouring turns from the same side, since some providers require strict alternation. */
function merge(turns: ChatTurn[]): ChatTurn[] {
  const merged: ChatTurn[] = [];
  for (const turn of turns) {
    const last = merged[merged.length - 1];
    if (last && last.role === turn.role) last.content += `\n\n${turn.content}`;
    else merged.push({ ...turn });
  }
  return merged;
}

/** A one-to-one chat as the bot sees it. */
export function dmTurns(history: Message[]): ChatTurn[] {
  // Messages with no text (a reply stopped before its first word) are skipped.
  const turns = history
    .filter((m) => m.content.trim() !== "")
    .map<ChatTurn>((m) => ({ role: m.sender === "user" ? "user" : "assistant", content: m.content }));
  return merge(turns);
}

/**
 * A room's transcript as one bot sees it: its own messages are its side of
 * the conversation, and everyone else's are labelled with their name.
 * `nudge` is an optional stage direction added at the end.
 */
export function roomTurns(history: Message[], self: Bot, botsById: Map<string, Bot>, nudge: string | null): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const message of history) {
    if (message.content.trim() === "") continue;
    if (message.sender === "user") {
      turns.push({ role: "user", content: `[User]: ${message.content}` });
    } else if (message.authorId === self.id) {
      turns.push({ role: "assistant", content: message.content });
    } else {
      turns.push({ role: "user", content: `[${speakerName(message, botsById)}]: ${message.content}` });
    }
  }
  const merged = merge(turns);
  if (merged[0]?.role === "assistant") merged.unshift({ role: "user", content: "(The meeting begins.)" });

  // The transcript must end on someone else's turn for the bot to answer it.
  const last = merged[merged.length - 1];
  const closing =
    nudge ?? (last?.role === "assistant" ? `(It is your turn again. Add to the discussion, or reply with exactly ${PASS}.)` : null);
  if (closing) {
    if (last?.role === "user") last.content += `\n\n${closing}`;
    else merged.push({ role: "user", content: closing });
  }
  return merged;
}

/** Added when HR has just briefed a new team, so the first speaker starts the work instead of saying hello. */
export const KICKOFF_NUDGE = `(HR has just briefed the team and the work starts now. If you are the right person to start, or the brief names you, say in a few sentences how you will begin and what you need from the user or a teammate, then begin. Do not just introduce yourself or repeat the brief. If a teammate has already started and you have nothing the work needs right now, reply with exactly ${PASS}.)`;

export const CONTINUE_NUDGE = `(The user asked the team to keep the discussion going without them. Respond to your teammates' latest points: build on them, challenge them, or move the work forward. If you have nothing useful to add, reply with exactly ${PASS}.)`;

/** Teammates named with @ in a text (for example "@Mira what do you think?"), in the order they are named. */
export function mentionedIn(members: Bot[], content: string): Bot[] {
  const lower = content.toLowerCase();
  return members
    .map((bot) => ({ bot, at: lower.indexOf(`@${bot.name.toLowerCase()}`) }))
    .filter((entry) => entry.at !== -1)
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.bot);
}

// ---------- who speaks next in a room ----------

/**
 * Asks someone (in practice, a quick model call) who should speak next among
 * `candidates`. Resolves with that teammate, null when the discussion should
 * end, or undefined when no answer could be had.
 */
export type AskFloor = (candidates: Bot[], mustPick: boolean) => Promise<Bot | null | undefined>;

/** The fast, cheap Claude model that picks who speaks next, when the room has a Claude provider. */
export const FLOOR_CLAUDE_MODEL = "claude-haiku-5-5";

/** The most turns teammates take in a room before the user gets the floor back. */
export function turnLimit(memberCount: number): number {
  return Math.min(12, Math.max(4, memberCount * 2));
}

/**
 * Runs the floor in a meeting, like a real one: the most relevant teammate
 * speaks first, then whoever is most relevant to what was just said, and so
 * on, until nobody has anything to add. Not everyone has to speak.
 *
 * - Teammates the user names with @ speak first, in the order named.
 * - A teammate named with @ by another teammate speaks next.
 * - Otherwise `ask` picks the next speaker, or ends the discussion. Nobody
 *   speaks twice in a row, and a teammate who passed is not asked again
 *   unless someone names them.
 * - Without `ask` (demo mode), or if it fails, teammates go in seat order,
 *   each at most once. In demo mode, naming people with @ asks only them.
 */
export class Floor {
  private readonly queue: Bot[] = [];
  private readonly passed = new Set<string>();
  private readonly hadTurn = new Set<string>();
  private lastSpeaker: string | null = null;
  private turns = 0;
  /** True until a teammate has actually said something, so the user always gets an answer. */
  private mustPick = true;

  private readonly members: Bot[];
  private readonly ask: AskFloor | null;
  /** In demo mode, a user who names people with @ hears from only them. */
  private readonly onlyNamed: boolean;

  constructor(members: Bot[], userText: string | null, ask: AskFloor | null) {
    this.members = members;
    this.ask = ask;
    if (userText !== null) this.queue.push(...mentionedIn(members, userText));
    this.onlyNamed = ask === null && this.queue.length > 0;
  }

  /** The next teammate to speak, or null when the discussion is over. */
  async next(): Promise<Bot | null> {
    if (this.turns >= turnLimit(this.members.length)) return null;
    const named = this.queue.shift();
    if (named) return named;
    if (this.onlyNamed) return null;

    const candidates = this.members.filter((bot) => bot.id !== this.lastSpeaker && !this.passed.has(bot.id));
    if (candidates.length === 0) return null;
    const inSeatOrder = candidates.find((bot) => !this.hadTurn.has(bot.id)) ?? null;
    if (!this.ask) return inSeatOrder;
    if (candidates.length === 1 && this.mustPick) return candidates[0];

    const pick = await this.ask(candidates, this.mustPick);
    if (pick === undefined) return inSeatOrder;
    if (pick === null) return this.mustPick ? (inSeatOrder ?? candidates[0]) : null;
    return pick;
  }

  /** Record a turn: `text` is what the teammate said, or null if it passed or failed. */
  record(bot: Bot, text: string | null): void {
    this.turns += 1;
    this.hadTurn.add(bot.id);
    if (text === null) {
      this.passed.add(bot.id);
      return;
    }
    this.lastSpeaker = bot.id;
    this.mustPick = false;
    this.passed.clear();
    for (const named of mentionedIn(this.members, text)) {
      if (named.id !== bot.id && !this.queue.some((queued) => queued.id === named.id)) this.queue.push(named);
    }
  }
}

function clip(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max)}…` : trimmed;
}

/** Standing instructions for the quick call that decides who speaks next. */
export function floorSystemPrompt(members: Bot[], officeName: string): string {
  const team = members
    .map((bot) => {
      const about = clip(bot.personality, 300);
      return `- ${bot.name} (${bot.role})${about ? `: ${about.replace(/\s+/g, " ")}` : ""}`;
    })
    .join("\n");
  return [
    `You chair a meeting at "${officeName}", a small virtual office where one person (the user) works with AI teammates. You never speak in the meeting. Your only job is to decide who talks next, the way it goes in a good real meeting: the teammate whose job and knowledge make them most relevant to what was just said speaks next, people with nothing to add stay quiet, and the meeting stops once the user's latest message has been properly answered and nobody has something important left to add.`,
    `The teammates:\n${team}`,
    `If the user named people with @, they wanted those people's view: add someone else only for an important gap. Do not pick someone just so that everyone gets a turn.`,
    `Reply with exactly one name from the list you are given, or NONE to end the discussion. Write nothing else.`,
  ].join("\n\n");
}

/** What the floor call is shown: the recent transcript and who may speak now. */
export function floorTurns(
  history: Message[],
  botsById: Map<string, Bot>,
  candidates: Bot[],
  opts: { mustPick: boolean; continuing: boolean; kickoff?: boolean },
): ChatTurn[] {
  const lines = history
    .filter((m) => m.content.trim() !== "")
    .slice(-40)
    .map((m) => `[${speakerName(m, botsById)}]: ${clip(m.content, 1500)}`);
  const situation = opts.continuing
    ? "The user asked the team to keep the discussion going without them."
    : opts.kickoff
      ? opts.mustPick
        ? "HR has just briefed this new team on what the user wants, and nobody has spoken yet. Pick the teammate whose job makes them the right one to start the work."
        : "HR briefed this new team and the work has started. Pick someone else only if they have something the work needs right now, such as a question for the user or a first step that does not wait on a teammate."
      : opts.mustPick
        ? "Nobody has answered the user's latest message yet."
        : "";
  const ask = opts.mustPick
    ? `Who should speak next? Pick one of: ${candidates.map((b) => b.name).join(", ")}.`
    : `Who should speak next? Pick one of: ${candidates.map((b) => b.name).join(", ")}. Or reply NONE if the discussion has reached a natural stopping point.`;
  return [
    {
      role: "user",
      content: [`The meeting so far:\n\n${lines.join("\n\n")}`, situation, ask].filter(Boolean).join("\n\n"),
    },
  ];
}

/** Read the floor call's answer: a teammate, null for NONE, or undefined if it named nobody it may pick. */
export function parseFloorPick(text: string, candidates: Bot[]): Bot | null | undefined {
  const lower = text.trim().toLowerCase();
  let best: { bot: Bot; at: number } | null = null;
  for (const bot of candidates) {
    const at = lower.indexOf(bot.name.toLowerCase());
    if (at !== -1 && (!best || at < best.at || (at === best.at && bot.name.length > best.bot.name.length))) best = { bot, at };
  }
  if (best) return best.bot;
  if (/\bnone\b/.test(lower)) return null;
  return undefined;
}

/** True for a room reply that says nothing: "[pass]", or no text at all. */
export function isPass(text: string): boolean {
  const trimmed = text.trim();
  return trimmed === "" || /^\[pass\]\.?$/i.test(trimmed);
}

/**
 * Wrap a text callback so that a reply which turns out to be "[pass]" is
 * never shown: text is held back while it could still be the start of
 * "[pass]", and released as soon as it clearly is something else.
 */
export function holdBackPass(onText: (delta: string) => void): (delta: string) => void {
  let held = "";
  let released = false;
  return (delta) => {
    if (released) {
      onText(delta);
      return;
    }
    held += delta;
    const soFar = held.trim().toLowerCase();
    if (PASS.startsWith(soFar) || soFar === `${PASS}.`) return;
    released = true;
    onText(held);
  };
}

export function demoLine(bot: Bot, inRoom: boolean): string {
  return inRoom
    ? `I'm ${bot.name}, in demo mode, so this line is canned. Add an AI provider in **Settings** and pick it for me, and I'll join the discussion for real.`
    : `Hi, I'm ${bot.name}, your ${bot.role}. I have no AI provider yet, so this is a canned demo reply and I can't actually read your message. Add a provider in **Settings**, then pick it for me with the pencil button above, and I'll start answering for real.`;
}

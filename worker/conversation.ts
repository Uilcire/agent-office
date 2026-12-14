// What each bot is told and shown: its standing instructions, and the
// conversation so far from its own point of view.

import type { Bot, Message, Resume, Room } from "../shared/types";
import type { ChatTurn } from "./llm";

/** What a bot replies in a room when it has nothing to add. Never shown to the user. */
export const PASS = "[pass]";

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

/** Standing instructions for a group meeting. */
export function roomSystemPrompt(bot: Bot, room: Room, members: Bot[], officeName: string): string {
  const others = members.filter((m) => m.id !== bot.id);
  const roster =
    others.length === 0
      ? "No other teammates are in the room; it is just you and the user."
      : `The other teammates in the room are: ${others.map((m) => `${m.name} (${m.role})`).join(", ")}.`;
  return [
    identity(bot, officeName),
    `You are in a group meeting in the room "${room.name}" with the user. ${roster} Everyone takes turns speaking, and you are being asked for your turn now.`,
    `How the transcript is written: a message from someone else starts with their name in square brackets, such as "[User]: ..." for the user or "[${others[0]?.name ?? "Name"}]: ..." for a teammate. Your own earlier messages appear with no prefix.`,
    `Write only your own message, as ${bot.name}, with no name prefix, and never write lines for anyone else. Speak the way people do in a meeting: usually a few sentences. Respond to what the others actually said: build on it, disagree with it, or move the work forward, and bring the angle your job gives you. Do not repeat a point that has already been made. If you have nothing useful to add right now, reply with exactly ${PASS} and nothing else.`,
  ].join("\n\n");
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
      const name = (message.authorId && botsById.get(message.authorId)?.name) || "Former teammate";
      turns.push({ role: "user", content: `[${name}]: ${message.content}` });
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

export const CONTINUE_NUDGE = `(The user asked the team to keep the discussion going without them. Respond to your teammates' latest points: build on them, challenge them, or move the work forward. If you have nothing useful to add, reply with exactly ${PASS}.)`;

/**
 * Who answers a message in a room. Naming teammates with @ (for example
 * "@Mira what do you think?") asks only them, in the order they are named.
 * Otherwise everyone answers, in seat order.
 */
export function pickResponders(members: Bot[], content: string): Bot[] {
  const lower = content.toLowerCase();
  const mentioned = members
    .map((bot) => ({ bot, at: lower.indexOf(`@${bot.name.toLowerCase()}`) }))
    .filter((entry) => entry.at !== -1)
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.bot);
  return mentioned.length > 0 ? mentioned : members;
}

export function isPass(text: string): boolean {
  return /^\[pass\]\.?$/i.test(text.trim());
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

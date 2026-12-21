// The Recap of a task force: who said what to whom, round by round, so the
// user can catch up without reading every message. Built from the saved
// messages alone, in the same way on the web and on the phone. Only the short
// "while you were away" paragraph comes from a model (see recapPrompt).

import { HR_CHAT_ID, HR_ROOM_NAME, type Bot, type Message } from "./types";
import { filesMentioned } from "./tools";

/** The lane id of the user. Teammates' lanes use their bot ids. */
export const YOU = "you";

/** One message, drawn as an arrow from its author's lane to the lanes it went to. */
export interface RecapEvent {
  messageId: string;
  /** A bot id, YOU, or HR_CHAT_ID for Harper's brief. */
  from: string;
  /** The lanes it went to; empty when it went to the whole task force. */
  to: string[];
  /** Why `to` is what it is: named with @, answering the user, or answering the last speaker. */
  reason: "mention" | "answer" | "reply" | "everyone";
  /** A few words for the arrow. */
  label: string;
  /** The first sentence or two, for the detail card. */
  gist: string;
  /** Workspace files the message links to. */
  files: string[];
  createdAt: number;
}

export interface RecapRound {
  /** What started the round. */
  opener: "user" | "hr" | "continued" | "start";
  startedAt: number;
  events: RecapEvent[];
}

export interface Recap {
  /** Lanes left to right: the user first, then teammates in seat order, then anyone else who spoke. */
  lanes: string[];
  rounds: RecapRound[];
  /** How many of the last rounds are "while you were away": from the user's last message on. */
  recentRounds: number;
  /** The newest message, to know when a saved summary is out of date. */
  lastMessageId: string | null;
}

/** A pause this long between teammates' messages starts a new round ("they kept talking"). */
const ROUND_GAP_MS = 5 * 60 * 1000;

/** Plain text from Markdown, good enough for a one-line gist. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/\|/g, " ")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut text to at most `max` characters at a word boundary, with an ellipsis if cut. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}

/** The first `count` sentences of a text. */
function sentences(text: string, count: number): string {
  const parts = text.match(/[^.!?。！？]+[.!?。！？]*\s*/g) ?? [text];
  return parts.slice(0, count).join("").trim();
}

/** Drop a leading "@Name," so the arrow label says what was asked, not who. */
function withoutLeadingMentions(text: string, names: string[]): string {
  let out = text;
  for (;;) {
    const lower = out.toLowerCase();
    const hit = names.find((name) => lower.startsWith(`@${name.toLowerCase()}`));
    if (!hit) return out;
    out = out.slice(hit.length + 1).replace(/^[\s,:;-]+/, "");
  }
}

/** Teammates named with @ in a text, in the order they are named. */
function mentioned(members: Bot[], content: string): Bot[] {
  const lower = content.toLowerCase();
  return members
    .map((bot) => ({ bot, at: lower.indexOf(`@${bot.name.toLowerCase()}`) }))
    .filter((entry) => entry.at !== -1)
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.bot);
}

/**
 * Turn a task force's messages into lanes, rounds and arrows.
 *
 * Who a message went to: the teammates it names with @; otherwise, the first
 * answer after the user (or after HR's brief) goes back to them, and any other
 * message answers whoever spoke just before. That last one is a guess, so the
 * event carries its reason and the detail card says "replying to".
 */
export function buildRecap(messages: Message[], members: Bot[], everyone: Bot[]): Recap {
  const byId = new Map(everyone.map((bot) => [bot.id, bot]));
  const names = everyone.map((bot) => bot.name);
  const rounds: RecapRound[] = [];
  const spoke = new Set<string>();
  let round: RecapRound | null = null;
  let previous: Message | null = null;
  let lastUserRound = -1;

  for (const message of messages) {
    const from = message.sender === "user" ? YOU : (message.authorId ?? "gone");
    const isOpener = message.sender === "user" || message.authorId === HR_CHAT_ID;
    const paused = previous !== null && message.createdAt - previous.createdAt > ROUND_GAP_MS;
    if (!round || isOpener || paused) {
      round = {
        opener: message.sender === "user" ? "user" : message.authorId === HR_CHAT_ID ? "hr" : round ? "continued" : "start",
        startedAt: message.createdAt,
        events: [],
      };
      rounds.push(round);
      if (message.sender === "user") lastUserRound = rounds.length - 1;
    }
    if (from !== YOU && from !== HR_CHAT_ID) spoke.add(from);

    const named = mentioned(members.length > 0 ? members : everyone, message.content).filter((bot) => bot.id !== from);
    let to: string[] = [];
    let reason: RecapEvent["reason"] = "everyone";
    if (named.length > 0) {
      to = named.map((bot) => bot.id);
      reason = "mention";
    } else if (from !== YOU && from !== HR_CHAT_ID && previous) {
      const prevFrom = previous.sender === "user" ? YOU : (previous.authorId ?? "");
      if (prevFrom === YOU || prevFrom === HR_CHAT_ID) {
        to = [prevFrom];
        reason = "answer";
      } else if (prevFrom && prevFrom !== from && round.events.length > 0) {
        to = [prevFrom];
        reason = "reply";
      }
    }

    const plain = withoutLeadingMentions(plainText(message.content), names);
    round.events.push({
      messageId: message.id,
      from,
      to,
      reason,
      // A first sentence like "Great." says little: take the next one too.
      label: clip(sentences(plain, sentences(plain, 1).length < 16 ? 2 : 1), 40),
      gist: clip(sentences(plain, 2), 220),
      files: filesMentioned(message.content, []),
      createdAt: message.createdAt,
    });
    previous = message;
  }

  const lanes = [YOU, ...members.map((bot) => bot.id)];
  for (const id of spoke) if (!lanes.includes(id) && byId.has(id)) lanes.push(id);
  if (rounds.some((r) => r.events.some((e) => e.from === HR_CHAT_ID))) lanes.push(HR_CHAT_ID);
  // An arrow to someone who has no lane (a former teammate) goes to everyone instead.
  for (const r of rounds) {
    for (const event of r.events) {
      if (!lanes.includes(event.from)) event.from = "gone";
      event.to = event.to.filter((id) => lanes.includes(id));
      if (event.to.length === 0 && event.reason !== "everyone") event.reason = "everyone";
    }
  }

  return {
    lanes,
    rounds,
    recentRounds: lastUserRound === -1 ? rounds.length : rounds.length - lastUserRound,
    lastMessageId: messages.length > 0 ? messages[messages.length - 1].id : null,
  };
}

/** The name a lane goes by. */
export function laneName(id: string, everyone: Bot[]): string {
  if (id === YOU) return "You";
  if (id === HR_CHAT_ID) return HR_ROOM_NAME;
  return everyone.find((bot) => bot.id === id)?.name ?? "Former teammate";
}

// ---------- the "while you were away" paragraph ----------

/** The paragraph at the top of the Recap, and which message it is up to date with. */
export interface RecapSummary {
  summary: string;
  /** True when a model wrote it; false for the plain count used without one. */
  ai: boolean;
  lastMessageId: string | null;
}

/** What the summarizer is told. */
export const RECAP_SYSTEM = [
  "You summarize a group chat between AI teammates and their boss (the user) for the user, who was away and reads on a phone.",
  "Write at most 3 short sentences, 60 words in total, as plain text with no lists, headings or Markdown.",
  "Say what the teammates did and decided, and who handed what to whom, using their names. Mention a disagreement if there was one.",
  "If a teammate asked the user a question or is waiting for the user's decision or approval, end with that, starting with the teammate's name.",
  "Only state what the messages say. Do not add advice.",
].join(" ");

/** The transcript the summarizer reads: the recent rounds, oldest first. */
export function recapTranscript(rounds: RecapRound[], messages: Message[], everyone: Bot[]): string {
  const content = new Map(messages.map((m) => [m.id, m.content]));
  const lines: string[] = [];
  for (const r of rounds) {
    for (const event of r.events) {
      const from = laneName(event.from, everyone);
      const to = event.to.length > 0 ? event.to.map((id) => laneName(id, everyone)).join(", ") : "everyone";
      lines.push(`${from} to ${to}: ${clip(plainText(content.get(event.messageId) ?? event.gist), 700)}`);
    }
  }
  return clip(lines.join("\n"), 12000);
}

/** A summary without a model: who spoke, how much, and the last thing said. */
export function plainRecapSummary(rounds: RecapRound[], everyone: Bot[]): string {
  const events = rounds.flatMap((r) => r.events).filter((e) => e.from !== YOU);
  if (events.length === 0) return "Nobody has said anything since your last message.";
  const people = [...new Set(events.map((e) => laneName(e.from, everyone)))];
  const who = people.length <= 2 ? people.join(" and ") : `${people.slice(0, -1).join(", ")} and ${people[people.length - 1]}`;
  const last = events[events.length - 1];
  return `${who} sent ${events.length} message${events.length === 1 ? "" : "s"}. Last, ${laneName(last.from, everyone)}: ${last.gist}`;
}

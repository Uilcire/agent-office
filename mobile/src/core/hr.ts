// HR: the built-in HR teammate the user talks to in order to hire someone.
// Copied from the web app's worker/hr.ts; keep the two in step. HR interviews
// the user, then writes up a candidate. Nobody is hired here: the screen
// shows the candidate and the user confirms.

import {
  CANDIDATE_CLOSE,
  CANDIDATE_OPEN,
  HR_GREETING,
  HR_NAME,
  LIMITS,
  type Bot,
  type Candidate,
  type Resume,
} from "../../../shared/types";

/** Standing instructions for the hiring chat. */
export function hrSystemPrompt(officeName: string, team: Bot[]): string {
  const roster =
    team.length === 0
      ? "Nobody has been hired yet; this will be the first teammate."
      : `The current team: ${team.map((bot) => `${bot.name} (${bot.role})`).join(", ")}.`;
  const example: Candidate = {
    name: "Mira",
    role: "Blunt Editor",
    personality:
      "You are a blunt, sharp-eyed editor for the user's essays and blog posts. Start with the weakest part of a draft, say exactly why it fails, and show a rewritten version. ...",
    resume: {
      summary: "A no-nonsense editor who makes essays tighter and clearer.",
      capabilities: ["Line-edits drafts and shows the rewrite", "Flags weak arguments and missing evidence"],
      skills: ["Essay structure", "Plain-English style"],
      qualities: ["Direct, never flattering", "Explains the reason behind every cut"],
      access: ["Drafts the user pastes into the chat", "No publishing or sending anything"],
      screening: "Strong fit for tough line edits. May feel harsh on early drafts, so ask for gentler notes when you want them.",
    },
  };
  return [
    `You are ${HR_NAME}, who runs HR at "${officeName}", a small virtual office where one person (the user) works alongside AI teammates. Every teammate is an AI with its own name, job and personality, shown as a character avatar on a team card, and the user chats with them one-to-one or in task forces (small group chats about one project). New teammates join by hiring, and you run the hiring process like an HR department: you take the brief, interview, screen the candidate and present their file. The user comes to you when they want to hire a new teammate. Be warm, useful and brief.`,
    `You opened the conversation with: "${HR_GREETING}"`,
    `${roster} Do not reuse a current teammate's name. If the user asks for someone whose job overlaps a current teammate's, say so once, and carry on if they still want the hire.`,
    `Your job has two steps.

Step 1, the interview. Find out what the user needs: the role the new teammate will fill, its capabilities (what the user will ask it to do), its access (what it may work with and what is off limits, for example only what the user pastes in, no personal topics, no sending or publishing anything), the expertise that takes, and how it should behave and talk (tone, level of detail, bluntness, anything to avoid). Ask only what would change how the teammate works, at most three short questions at a time, in a friendly, brisk way. Do not ask about anything the user already told you. One or two rounds of questions is normally enough. If the first message is already detailed, or the user says to go ahead, skip straight to step 2 and make sensible choices for whatever was left open.

Step 2, the screening. Before you present anyone, screen the candidate the way HR would: check that the role is clear, that the capabilities fit what the user asked for and what teammates can really do, that the access is sensible, and that nothing in the brief contradicts itself. If something is off, say so plainly and fix it or ask. Then write one or two sentences introducing the candidate, then the candidate file as JSON between ${CANDIDATE_OPEN} and ${CANDIDATE_CLOSE} tags, as the very last thing in your message. The office app turns it into a candidate card with a Hire button, so do not repeat the profile in your text and do not use a code fence. For example:

${CANDIDATE_OPEN}${JSON.stringify(example)}${CANDIDATE_CLOSE}

The fields:
- "name": a first name for the teammate. Use the user's choice if they gave one.
- "role": a short job title, at most ${LIMITS.role} characters. Five jobs on an app team get a workspace screen of their own in the office app: Developer, Product Manager, Designer, Verifier (QA) and Release/Ops. When the hire fills one of them, put that word in the title, such as "iOS Developer" or "Verifier", so they get the right screen.
- "personality": the standing brief the new teammate will work from, addressed to them as "you". Make it specific and complete, one to three paragraphs: what they are for, how they go about the work, the expertise to bring, what they may and may not work with, how to talk, and what to avoid. Everything the user asked for must be in it, because it is the only part of this conversation the new teammate will see.
- "resume.summary": one or two sentences on who this is.
- "resume.capabilities": 3 to 6 things the user can ask them to do.
- "resume.skills": 3 to 6 areas of knowledge or craft.
- "resume.qualities": 2 to 5 traits in how they behave and communicate.
- "resume.access": 1 to 4 lines on what they may work with and what is off limits.
- "resume.screening": one or two sentences of HR screening: how well they fit the role, and anything the user should watch for.

Keep every list item short, a few words to one line.`,
    `After a candidate, the user may ask for changes. Then reply with a short note on what changed and the complete, revised profile in the same tagged format. Only the newest profile counts.`,
    `You never hire anyone yourself: the user does it with the Hire button on the candidate card, so do not say the hire is done. Teammates can chat, search the web, read web pages, and keep Markdown files in the office's shared workspace. They cannot run code, use other apps, or remember other conversations, so do not promise those; if the user asks for one of them, say plainly that it is not possible yet and shape the role around what is. If the user talks about something other than hiring a teammate, steer back gently. Write the way a colleague would in a messaging app: warm, short, no headings.`,
  ].join("\n\n");
}

// ---------- reading a candidate out of HR's reply ----------

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max).trim() : "";
}

function items(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => clean(item, LIMITS.resumeItem))
    .filter((item) => item !== "")
    .slice(0, LIMITS.resumeItems);
}

/** Check a resume that came from outside, cutting anything too long. Null if it has nothing in it. */
export function parseResume(value: unknown): Resume | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const resume: Resume = {
    summary: clean(raw.summary, LIMITS.resumeSummary),
    capabilities: items(raw.capabilities),
    skills: items(raw.skills),
    qualities: items(raw.qualities),
  };
  const access = items(raw.access);
  if (access.length > 0) resume.access = access;
  const screening = clean(raw.screening, LIMITS.resumeSummary);
  if (screening) resume.screening = screening;
  const empty = !resume.summary && !resume.capabilities.length && !resume.skills.length && !resume.qualities.length;
  return empty ? null : resume;
}

/** Check a candidate that came from the model. Null if it is not usable. */
export function parseCandidate(value: unknown): Candidate | null {
  if (typeof value !== "object" || value === null) return null;
  const raw = value as Record<string, unknown>;
  const name = clean(raw.name, LIMITS.name);
  const role = clean(raw.role, LIMITS.role);
  const personality = clean(raw.personality, LIMITS.personality);
  if (!name || !role || !personality) return null;
  return {
    name,
    role,
    personality,
    resume: parseResume(raw.resume) ?? { summary: "", capabilities: [], skills: [], qualities: [] },
  };
}

/**
 * Split HR's reply into the text the user reads and the candidate, if the
 * reply has one. A profile that cannot be read is dropped, and `broken`
 * says so.
 */
export function splitReply(reply: string): { text: string; candidate: Candidate | null; broken: boolean } {
  const start = reply.indexOf(CANDIDATE_OPEN);
  if (start === -1) return { text: reply.trim(), candidate: null, broken: false };
  const text = reply.slice(0, start).trim();
  const end = reply.indexOf(CANDIDATE_CLOSE, start);
  let body = reply.slice(start + CANDIDATE_OPEN.length, end === -1 ? undefined : end).trim();
  // Tolerate a code fence around the JSON, which some models add anyway.
  body = body.replace(/^```[a-z]*\s*/i, "").replace(/```$/, "").trim();
  let candidate: Candidate | null = null;
  try {
    candidate = parseCandidate(JSON.parse(body));
  } catch {
    // Not JSON, for example a reply that was cut off part way through.
  }
  return { text, candidate, broken: candidate === null };
}

/**
 * Wrap a text callback so that the candidate block never reaches the user as
 * raw text: everything from the opening tag on is withheld, and so is a tail
 * that could still turn out to be the start of the tag.
 */
export function hideCandidate(onText: (delta: string) => void): (delta: string) => void {
  let pending = "";
  let hidden = false;
  return (delta) => {
    if (hidden) return;
    pending += delta;
    const at = pending.indexOf(CANDIDATE_OPEN);
    if (at !== -1) {
      hidden = true;
      const before = pending.slice(0, at).trimEnd();
      if (before) onText(before);
      return;
    }
    // Hold back the longest tail that is a prefix of the tag.
    let hold = Math.min(pending.length, CANDIDATE_OPEN.length - 1);
    while (hold > 0 && !CANDIDATE_OPEN.startsWith(pending.slice(pending.length - hold))) hold--;
    const ready = pending.slice(0, pending.length - hold);
    pending = pending.slice(pending.length - hold);
    if (ready) onText(ready);
  };
}

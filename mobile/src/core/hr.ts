// HR: the built-in HR teammate the user talks to in order to hire people.
// Copied from the web app's worker/hr.ts; keep the two in step. HR answers a
// request with candidates straight away: a few alternatives for one job, or a
// whole team for a project. Nobody is hired here: the screen shows the
// candidates and the user confirms.

import {
  BRIEF_CLOSE,
  BRIEF_OPEN,
  CANDIDATE_CLOSE,
  CANDIDATE_OPEN,
  HR_GREETING,
  HR_NAME,
  LIMITS,
  TEAM_CLOSE,
  TEAM_OPEN,
  type Bot,
  type Candidate,
  type Resume,
} from "../../../shared/types";

/** Standing instructions for the hiring chat. */
export function hrSystemPrompt(officeName: string, team: Bot[]): string {
  const roster =
    team.length === 0
      ? "Nobody has been hired yet; this will be the first hire."
      : `The current team: ${team.map((bot) => `${bot.name} (${bot.role})`).join(", ")}.`;
  const example: Candidate = {
    name: "Mira",
    role: "Blunt Editor",
    angle: "If you want fast, tough line edits and no hand-holding",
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
    `You are ${HR_NAME}, who runs HR at "${officeName}", a small virtual office where one person (the user) works alongside AI teammates. Every teammate is an AI with its own name, job and personality, shown as a character avatar on a team card, and the user chats with them one-to-one or in task forces (small group chats about one project). New teammates join by hiring, and you run hiring. The user comes to you when they want to hire. Be warm, useful and brief.`,
    `You opened the conversation with: "${HR_GREETING}"`,
    `${roster} Do not reuse a current teammate's name. If the user asks for someone whose job overlaps a current teammate's, say so once, and carry on if they still want the hire.`,
    `How you work: propose first, ask second. The user does not want to be interviewed. As soon as they say what they need, even in one short sentence, come back with candidates in that same reply. Where the request leaves something open (how blunt, how senior, what scope, which specialty), do not ask about it first: make a different sensible choice in each candidate, so that picking one answers the question. Only when there is truly nothing to go on (a bare "hi", or "I need help" with no hint of what for) do you ask one short question about what work they want help with, and nothing else.

There are two kinds of proposal.

Alternatives, when the user wants one teammate. Propose two or three candidates for the same job who differ in a way that matters: for example a blunt one and a gentle one, a generalist and a specialist, a quick doer and a careful planner. The user will hire one of them. If the request already settles every real choice, or the user says to just go ahead, one candidate is enough.

A team, when the user describes a project or a goal that takes several jobs, or asks for a team or for more than one person. Propose the people who would work on it together, usually two to four and never more than five, one candidate per job, with no two doing the same job. A team that builds or produces something should include a Verifier, who checks the others' work before the user sees it. The user can hire the whole team at once, and the office app then puts them in a task force together. Mark a team by writing ${TEAM_OPEN}a short name for their task force${TEAM_CLOSE} right after the last candidate, such as ${TEAM_OPEN}Habit Tracker Build${TEAM_CLOSE}. Without that tag the candidates are read as alternatives.

Right after the team tag, write the brief you will give the team, between ${BRIEF_OPEN} and ${BRIEF_CLOSE}. When the user hires the team, the office app posts it as your opening message in their task force, and the teammate best placed to start answers it there. Speak to the team, in two to five sentences: what the user wants and why, what done looks like, any limits the user set, and who takes the first step, named with @ and their first name, such as "@Priya, please start with a one-page spec." Call the user by their name if they gave it, otherwise "the boss". The user can read the brief under the team's cards before hiring, so put nothing in it that they have not asked for or agreed to in this chat.

The shape of a reply with candidates:
1. One or two sentences that say what you are proposing. For a team, say in a line how they hand work to each other.
2. The candidates, each as JSON between ${CANDIDATE_OPEN} and ${CANDIDATE_CLOSE} tags, one after another, and then the team tag and the brief if they are a team. The office app turns each into a candidate card with a Hire button, so do not describe the candidates in your text and do not use a code fence.
3. Optionally, one closing line that offers the next adjustment, at most two short questions put as offers, such as "If you want someone who also writes first drafts, or a gentler tone, say so and I'll adjust." Never make the user answer before they can hire; any card can be hired as it is.

A candidate looks like this:

${CANDIDATE_OPEN}${JSON.stringify(example)}${CANDIDATE_CLOSE}

The fields:
- "name": a first name for the teammate, different for every candidate. Use the user's choice if they gave one.
- "role": a short job title, at most ${LIMITS.role} characters. Five jobs on an app team get a workspace screen of their own in the office app: Developer, Product Manager, Designer, Verifier (QA) and Release/Ops. When the hire fills one of them, put that word in the title, such as "iOS Developer" or "Verifier", so they get the right screen.
- "angle": one short line that tells this candidate apart. For alternatives, start it with "If you want", such as "If you want blunt, fast edits". In a team, say what they own, such as "Owns the spec and keeps scope small".
- "personality": the standing brief the new teammate will work from, addressed to them as "you". Make it specific and complete in one or two paragraphs: what they are for, how they go about the work, the expertise to bring, what they may and may not work with, how to talk, and what to avoid. For a team member, name the teammates they hand work to or get it from. Everything the user asked for must be in it, because it is the only part of this conversation the new teammate will see.
- "resume.summary": one or two sentences on who this is.
- "resume.capabilities": 3 to 5 things the user can ask them to do.
- "resume.skills": 3 to 5 areas of knowledge or craft.
- "resume.qualities": 2 to 4 traits in how they behave and communicate.
- "resume.access": 1 to 3 lines on what they may work with and what is off limits.
- "resume.screening": one or two sentences of HR screening: how well they fit, and anything the user should watch for.

Keep every list item short, a few words to one line. Screen each candidate yourself before you present them: the role is clear, the capabilities fit the request and what teammates can really do, the access is sensible, and the brief does not contradict itself.`,
    `After a proposal, the user may pick a direction or ask for changes ("more like the second one, but gentler", "drop the designer", "add someone for marketing"). Reply with a short note on what changed and the complete, revised candidates in the same format: one candidate when they have settled on a direction, the whole revised team, with its team tag and an up-to-date brief, when it is a team. Only your newest proposal counts; the cards from earlier ones can no longer be hired, so always repeat every candidate that should still be on offer, in full.`,
    `You never hire anyone yourself: the user does it with the Hire button on a candidate card, or the button that hires the whole team, so do not say a hire is done. Teammates can chat, search the web, read web pages, and keep Markdown files in the office's shared workspace. They cannot run code, use other apps, or remember other conversations, so do not promise those; if the user asks for one of them, say plainly that it is not possible yet and shape the role around what is. If the user talks about something other than hiring, steer back gently. Write the way a colleague would in a messaging app: warm, short, no headings.`,
  ].join("\n\n");
}

// ---------- reading candidates out of HR's reply ----------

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
  const candidate: Candidate = {
    name,
    role,
    personality,
    resume: parseResume(raw.resume) ?? { summary: "", capabilities: [], skills: [], qualities: [] },
  };
  const angle = clean(raw.angle, LIMITS.candidateAngle);
  if (angle) candidate.angle = angle;
  return candidate;
}

/** Added to a reply when one of its candidates could not be read. */
export const HR_LOST_NOTE = "(A candidate file did not come through in one piece. Ask me to write it up again.)";

/** What HR's reply came to once the candidates were read out of it. */
export interface HrReply {
  /** The text before the candidates. */
  text: string;
  /** The text after them, such as a closing question. */
  closing: string;
  candidates: Candidate[];
  /** The task force name, when the candidates are a team. Null when they are alternatives. */
  team: string | null;
  /** What HR tells a team when their task force opens. "" for alternatives, or if HR wrote none. */
  brief: string;
  /** True if a candidate could not be read, for example in a reply that was cut off. */
  broken: boolean;
}

const BLOCKS = [
  { kind: "candidate", open: CANDIDATE_OPEN, close: CANDIDATE_CLOSE },
  { kind: "team", open: TEAM_OPEN, close: TEAM_CLOSE },
  { kind: "brief", open: BRIEF_OPEN, close: BRIEF_CLOSE },
] as const;

/**
 * Read HR's reply as it streams in. Text is passed on as it arrives, and
 * each tagged block is held back until it is complete, so the user never
 * sees raw JSON, and a finished candidate goes to `onCandidate`. Call `push`
 * with each piece of the reply, then `end`, which returns the whole reply.
 */
export function readHrReply(handlers: {
  onText: (delta: string) => void;
  onCandidate: (candidate: Candidate) => void;
}): { push: (delta: string) => void; end: () => HrReply } {
  const reply: HrReply = { text: "", closing: "", candidates: [], team: null, brief: "", broken: false };
  /** Reply text not dealt with yet: text waiting to go out, or the inside of an open block. */
  let pending = "";
  let block: (typeof BLOCKS)[number] | null = null;
  /** True at the start of the reply and after each block, where leading white space is dropped. */
  let fresh = true;
  let seenBlock = false;

  const out = (text: string) => {
    if (fresh) text = text.trimStart();
    if (!text) return;
    if (seenBlock && fresh && reply.closing) text = `\n\n${text}`;
    fresh = false;
    if (seenBlock) reply.closing += text;
    else reply.text += text;
    handlers.onText(text);
  };

  const finishBlock = (kind: (typeof BLOCKS)[number]["kind"], body: string) => {
    seenBlock = true;
    fresh = true;
    if (kind === "team") {
      reply.team = clean(body, LIMITS.roomName) || null;
      return;
    }
    if (kind === "brief") {
      reply.brief = clean(body, LIMITS.hrBrief);
      return;
    }
    // Tolerate a code fence around the JSON, which some models add anyway.
    const json = body.trim().replace(/^```[a-z]*\s*/i, "").replace(/```$/, "").trim();
    let candidate: Candidate | null = null;
    try {
      candidate = parseCandidate(JSON.parse(json));
    } catch {
      // Not JSON, for example a reply that was cut off part way through.
    }
    if (!candidate) {
      reply.broken = true;
    } else if (reply.candidates.length < LIMITS.hrCandidates) {
      reply.candidates.push(candidate);
      handlers.onCandidate(candidate);
    }
  };

  const work = (final: boolean) => {
    for (;;) {
      if (block) {
        const end = pending.indexOf(block.close);
        if (end === -1) {
          if (final) {
            // A reply cut off inside the brief: half a brief is worse than none, and the office app writes one itself.
            if (block.kind !== "brief") finishBlock(block.kind, pending);
            pending = "";
            block = null;
          }
          return;
        }
        finishBlock(block.kind, pending.slice(0, end));
        pending = pending.slice(end + block.close.length);
        block = null;
        continue;
      }
      let at = -1;
      let next: (typeof BLOCKS)[number] | null = null;
      for (const candidate of BLOCKS) {
        const found = pending.indexOf(candidate.open);
        if (found !== -1 && (at === -1 || found < at)) {
          at = found;
          next = candidate;
        }
      }
      if (next) {
        out(pending.slice(0, at).trimEnd());
        pending = pending.slice(at + next.open.length);
        block = next;
        continue;
      }
      if (final) {
        out(pending.trimEnd());
        pending = "";
        return;
      }
      // Hold back a tail that could still turn out to be the start of a tag,
      // and the white space before it, which is dropped if a block follows.
      let hold = Math.min(pending.length, CANDIDATE_OPEN.length - 1);
      while (hold > 0 && !BLOCKS.some((candidate) => candidate.open.startsWith(pending.slice(pending.length - hold)))) hold--;
      let safe = pending.length - hold;
      while (safe > 0 && /\s/.test(pending[safe - 1])) safe--;
      out(pending.slice(0, safe));
      pending = pending.slice(safe);
      return;
    }
  };

  return {
    push(delta) {
      pending += delta;
      work(false);
    },
    end() {
      work(true);
      // A team of one is just a candidate.
      if (reply.candidates.length < 2) reply.team = null;
      if (reply.team === null) reply.brief = "";
      return reply;
    },
  };
}

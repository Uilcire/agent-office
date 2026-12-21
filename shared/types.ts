// Types and constants shared by the server (worker/) and the web client (src/).

/** The characters a teammate can be. The drawings are in shared/faces.ts. */
export const CHARACTERS = [
  "mustache",
  "lumberjack",
  "manager",
  "professor",
  "designer",
  "punk",
  "dj",
  "scholar",
  "wizard",
  "knight",
  "astronaut",
  "ninja",
  "pirate",
  "chef",
  "detective",
  "cowboy",
  "viking",
  "skeleton",
  "zombie",
  "ghost",
  "robot",
  "alligator",
  "alien",
  "cyclops",
] as const;
export type Character = (typeof CHARACTERS)[number];

/** How a teammate looks: a character in their signature color ("#rrggbb"). */
export interface AvatarConfig {
  character: Character;
  /** The teammate's signature color, worn on their clothes and used in chat. */
  color: string;
}

export type Effort = "low" | "medium" | "high";

// ---------- providers ----------

/**
 * Which API a provider speaks. "anthropic" is Claude's own API. "openai" is
 * the OpenAI-style chat API that most other providers (DeepSeek, GLM, Kimi,
 * Grok, OpenRouter and so on) also accept.
 */
export type ProviderKind = "anthropic" | "openai";

/** A saved API key and where to send requests. The key itself never leaves the server. */
export interface Provider {
  id: string;
  kind: ProviderKind;
  name: string;
  /** Address of the API. Null for Claude, which uses Anthropic's own address. */
  baseUrl: string | null;
  /** Last four characters of the saved key, for display only. */
  keyHint: string;
  createdAt: number;
}

export interface ProviderInput {
  kind: ProviderKind;
  name: string;
  baseUrl: string | null;
  /** Required when adding a provider; when editing, omit it to keep the saved key. */
  apiKey?: string;
}

export interface ProviderPreset {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string | null;
  /** An example model id, shown only as placeholder text. */
  modelExample: string;
  /** The provider's own page where a user creates an API key; empty when unknown. */
  keyUrl: string;
}

// The addresses below are each provider's published OpenAI-style endpoint.
// They can be edited when adding the provider, in case one has moved.
export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: "anthropic", label: "Claude (Anthropic)", kind: "anthropic", baseUrl: null, modelExample: "claude-opus-5-5", keyUrl: "https://platform.claude.com/settings/keys" },
  { id: "deepseek", label: "DeepSeek", kind: "openai", baseUrl: "https://api.deepseek.com", modelExample: "deepseek-chat", keyUrl: "https://platform.deepseek.com/api_keys" },
  { id: "zhipu", label: "GLM (Zhipu)", kind: "openai", baseUrl: "https://open.bigmodel.cn/api/paas/v4", modelExample: "glm-4-plus", keyUrl: "https://bigmodel.cn/usercenter/proj-mgmt/apikeys" },
  { id: "openai", label: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1", modelExample: "gpt-4o", keyUrl: "https://platform.openai.com/api-keys" },
  { id: "moonshot", label: "Kimi (Moonshot)", kind: "openai", baseUrl: "https://api.moonshot.cn/v1", modelExample: "moonshot-v1-8k", keyUrl: "https://platform.moonshot.cn/console/api-keys" },
  { id: "xai", label: "Grok (xAI)", kind: "openai", baseUrl: "https://api.x.ai/v1", modelExample: "grok-3", keyUrl: "https://console.x.ai" },
  { id: "openrouter", label: "OpenRouter", kind: "openai", baseUrl: "https://openrouter.ai/api/v1", modelExample: "deepseek/deepseek-chat", keyUrl: "https://openrouter.ai/settings/keys" },
  { id: "custom", label: "Other (OpenAI-compatible)", kind: "openai", baseUrl: "", modelExample: "model-id", keyUrl: "" },
];

export interface ModelOption {
  id: string;
  label: string;
  blurb: string;
}

/** Claude models offered in the hire form. Other providers list their own models. */
export const CLAUDE_MODELS: ModelOption[] = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", blurb: "Smart all-rounder" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", blurb: "Fast and capable" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", blurb: "Fastest, lowest cost" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", blurb: "Most capable, highest cost" },
];

export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

export const EFFORTS: { id: Effort; label: string; blurb: string }[] = [
  { id: "low", label: "Quick", blurb: "Snappy chat replies" },
  { id: "medium", label: "Balanced", blurb: "Thinks a bit more" },
  { id: "high", label: "Deep", blurb: "Slower, most careful" },
];

// ---------- bots, rooms, messages ----------

export interface MessagePreview {
  content: string;
  sender: "user" | "bot";
  /** The bot that wrote it, when sender is "bot". */
  authorId: string | null;
  createdAt: number;
}

export interface Bot {
  id: string;
  name: string;
  /** Job title shown on the desk nameplate, e.g. "Blunt Editor". */
  role: string;
  /** Free-text personality and instructions, written by the user. */
  personality: string;
  avatar: AvatarConfig;
  /** The provider this bot thinks with. Null means demo mode (canned replies). */
  providerId: string | null;
  model: string;
  /** Thinking level. Only Claude models use it. */
  effort: Effort;
  /** The profile HR wrote when hiring this bot. Null for a bot made with the form. */
  resume: Resume | null;
  createdAt: number;
  /** Preview of the latest message in this bot's one-to-one chat, if any. */
  lastMessage: MessagePreview | null;
}

/** What a teammate brings to the job, as HR summed it up from the hiring chat. */
export interface Resume {
  /** One or two sentences on who this teammate is. */
  summary: string;
  /** What they can be asked to do. */
  capabilities: string[];
  /** The knowledge and craft they bring. */
  skills: string[];
  /** How they behave and communicate. */
  qualities: string[];
  /** What they may and may not work with, as agreed in the hiring chat. */
  access?: string[];
  /** HR's screening note: how well they fit the role, and anything to watch. */
  screening?: string;
}

export interface BotInput {
  name: string;
  role: string;
  personality: string;
  avatar: AvatarConfig;
  providerId: string | null;
  model: string;
  effort: Effort;
  resume: Resume | null;
}

/** A group chat: the user plus several bots around one table. */
export interface Room {
  id: string;
  name: string;
  /** Bot ids in seat order, left to right. */
  memberIds: string[];
  createdAt: number;
  lastMessage: MessagePreview | null;
}

export interface RoomInput {
  name: string;
  memberIds: string[];
}

/**
 * A message in a chat. A one-to-one chat uses the bot's id as its chat id; a
 * room uses the room's id.
 */
export interface Message {
  id: string;
  chatId: string;
  sender: "user" | "bot";
  /** The bot that wrote it, when sender is "bot"; HR_CHAT_ID for the brief HR opens a team's task force with. */
  authorId: string | null;
  content: string;
  createdAt: number;
  /** Set on a bot message that did not finish normally. */
  note: "stopped" | "truncated" | "refused" | "demo" | null;
}

export interface Settings {
  officeName: string;
}

export interface AppState {
  settings: Settings;
  providers: Provider[];
  bots: Bot[];
  rooms: Room[];
}

/**
 * One line of the streamed response to POST /api/chats/:id/messages
 * (newline-delimited JSON). In a room, several bots take turns within one
 * response: each turn is a "turn" event, some "delta" events, then "message",
 * "pass" or "turn-error".
 */
export type StreamEvent =
  /** `userMessage` is the message that opened this round: the user's, or HR's brief when HR kicks a task force off. */
  | { type: "start"; userMessage: Message | null }
  | { type: "turn"; authorId: string; messageId: string }
  | { type: "delta"; text: string }
  /** What the speaking teammate is doing with a tool, such as "Searching the web for …"; "" when it is done. */
  | { type: "activity"; label: string }
  | { type: "message"; message: Message }
  | { type: "pass"; authorId: string }
  | { type: "turn-error"; authorId: string; message: string }
  | { type: "done" }
  | { type: "error"; message: string };

// ---------- hiring through HR ----------

/** The id the HR chat uses wherever a chat id is expected, such as the address bar. */
export const HR_CHAT_ID = "hr";
export const HR_NAME = "Harper";
/** What HR says first. The client shows it, and HR is told that it said it. */
export const HR_GREETING = `Hi, I'm ${HR_NAME} and I run hiring here. Tell me who you need, or what you want to get done, in a sentence or two. I'll come straight back with a few candidates to choose from, or a whole team if the job needs one, and you can pick or tell me what to change.`;

/** A candidate HR proposes in the hiring chat. The user confirms before anyone is hired. */
export interface Candidate {
  name: string;
  role: string;
  /** One line on who this option suits, such as "If you want blunt, fast edits". */
  angle?: string;
  /** The standing instructions the new teammate will work from. */
  personality: string;
  resume: Resume;
}

/** One side's message in the hiring chat, as sent to POST /api/hr/messages. */
export interface HrTurn {
  role: "user" | "assistant";
  content: string;
}

export interface HrRequest {
  /** The conversation so far, ending with the user's newest message. */
  turns: HrTurn[];
  providerId: string;
  model: string;
}

/**
 * One line of the streamed response to POST /api/hr/messages
 * (newline-delimited JSON). A reply is some text, then any candidates, then
 * optionally more text (a closing question, say).
 */
export type HrStreamEvent =
  /** More of the reply's text. After the first candidate it belongs to the closing text. */
  | { type: "delta"; text: string }
  /** HR has written up a candidate. A reply can carry several. */
  | { type: "candidate"; candidate: Candidate }
  /**
   * The candidates in this reply are a team to hire together, not alternatives.
   * `name` names their task force, and `brief` is what HR tells the team when
   * the task force opens ("" if HR wrote none).
   */
  | { type: "team"; name: string; brief: string }
  /** The reply is finished. `text` is what came before the candidates and `closing` what came after. */
  | { type: "done"; text: string; closing: string; note: Message["note"] }
  | { type: "error"; message: string };

/**
 * How candidates are written inside an HR message: each as JSON between
 * these tags. The server reads them out of HR's reply, and the client puts
 * them back when sending the conversation, so HR can see what it proposed
 * earlier.
 */
export const CANDIDATE_OPEN = "<candidate>";
export const CANDIDATE_CLOSE = "</candidate>";
/** Written after the candidates when they are a team. Holds the task force's name. */
export const TEAM_OPEN = "<team>";
export const TEAM_CLOSE = "</team>";
/** Written after the team tag. Holds what HR tells the team when their task force opens. */
export const BRIEF_OPEN = "<brief>";
export const BRIEF_CLOSE = "</brief>";

export function candidateBlock(candidate: Candidate): string {
  return `${CANDIDATE_OPEN}${JSON.stringify(candidate)}${CANDIDATE_CLOSE}`;
}

/** An HR message as HR wrote it: the text, the candidates, the team marker, the team's brief and the closing text. */
export function hrMessageText(message: {
  content: string;
  candidates: Candidate[];
  team: string | null;
  brief?: string;
  closing: string;
}): string {
  const isTeam = message.team !== null && message.candidates.length > 0;
  return [
    message.content,
    ...message.candidates.map(candidateBlock),
    isTeam ? `${TEAM_OPEN}${message.team}${TEAM_CLOSE}` : "",
    isTeam && message.brief ? `${BRIEF_OPEN}${message.brief}${BRIEF_CLOSE}` : "",
    message.closing,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** How HR is named in a task force, where it speaks only to brief the team. */
export const HR_ROOM_NAME = `${HR_NAME} (HR)`;

/**
 * What HR says to open a team's task force when it wrote no brief of its own:
 * what the user asked for in the hiring chat, and who was hired for it.
 */
export function fallbackBrief(asks: string[], members: { name: string; role: string; angle?: string }[]): string {
  const asked = asks
    .map((ask) => ask.trim().replace(/\s*\n\s*/g, " "))
    .filter(Boolean)
    .join("\n");
  const clipped = (asked.length > 700 ? `${asked.slice(0, 700).trimEnd()}…` : asked).replace(/\n/g, "\n> ");
  const roster = members.map((member) => `- ${member.name}, ${member.role}${member.angle ? `: ${member.angle}` : ""}`).join("\n");
  return [
    clipped ? `Welcome, team. Here is what the boss asked me for:\n\n> ${clipped}` : "Welcome, team. The boss hired you to work on this together.",
    roster ? `Who is here:\n${roster}` : "",
    "Whoever is best placed to start, take it from here: say what you will do first and what you need from the boss or from a teammate.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export const LIMITS = {
  name: 40,
  role: 60,
  personality: 4000,
  candidateAngle: 160,
  /** The most candidates one HR message can carry. */
  hrCandidates: 6,
  /** The longest brief HR can give a new team. */
  hrBrief: 1500,
  message: 20000,
  officeName: 40,
  roomName: 40,
  roomMembers: 8,
  providerName: 40,
  model: 120,
  resumeSummary: 600,
  resumeItem: 200,
  resumeItems: 8,
  hrTurns: 80,
};

/** The preset a saved provider was made from, matched by kind and address. */
export function presetFor(provider: { kind: ProviderKind; baseUrl: string | null }): ProviderPreset | undefined {
  if (provider.kind === "anthropic") return PROVIDER_PRESETS.find((preset) => preset.kind === "anthropic");
  return PROVIDER_PRESETS.find((preset) => preset.kind === "openai" && preset.baseUrl !== "" && preset.baseUrl === provider.baseUrl);
}

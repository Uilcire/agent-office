// Types and constants shared by the server (worker/) and the web client (src/).

/** The cat breeds a teammate can be. The drawings are in src/pixel/character.tsx. */
export const BREEDS = [
  "ginger",
  "tuxedo",
  "siamese",
  "calico",
  "mainecoon",
  "scottish",
  "sphynx",
  "persian",
  "bombay",
  "bengal",
  "ragdoll",
  "british",
] as const;
export type Breed = (typeof BREEDS)[number];

/** Something a cat can wear besides its collar. */
export const CAT_EXTRAS = ["none", "bell", "bow", "glasses", "headphones"] as const;
export type CatExtra = (typeof CAT_EXTRAS)[number];

/** How a teammate looks: a pixel-art cat. Colors are "#rrggbb". */
export interface AvatarConfig {
  breed: Breed;
  /** Fur color. Empty means the breed's own colors. */
  coat: string;
  /** Eye color. Empty means the breed's own color. */
  eyes: string;
  /** The teammate's signature color, worn as a collar. */
  collar: string;
  extra: CatExtra;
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
}

// The addresses below are each provider's published OpenAI-style endpoint.
// They can be edited when adding the provider, in case one has moved.
export const PROVIDER_PRESETS: ProviderPreset[] = [
  { id: "anthropic", label: "Claude (Anthropic)", kind: "anthropic", baseUrl: null, modelExample: "claude-opus-5-5" },
  { id: "deepseek", label: "DeepSeek", kind: "openai", baseUrl: "https://api.deepseek.com", modelExample: "deepseek-chat" },
  { id: "zhipu", label: "GLM (Zhipu)", kind: "openai", baseUrl: "https://open.bigmodel.cn/api/paas/v4", modelExample: "glm-4-plus" },
  { id: "openai", label: "OpenAI", kind: "openai", baseUrl: "https://api.openai.com/v1", modelExample: "gpt-4o" },
  { id: "moonshot", label: "Kimi (Moonshot)", kind: "openai", baseUrl: "https://api.moonshot.cn/v1", modelExample: "moonshot-v1-8k" },
  { id: "xai", label: "Grok (xAI)", kind: "openai", baseUrl: "https://api.x.ai/v1", modelExample: "grok-3" },
  { id: "openrouter", label: "OpenRouter", kind: "openai", baseUrl: "https://openrouter.ai/api/v1", modelExample: "deepseek/deepseek-chat" },
  { id: "custom", label: "Other (OpenAI-compatible)", kind: "openai", baseUrl: "", modelExample: "model-id" },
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
  /** What they may and may not work with, as agreed in the adoption chat. */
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
  /** The bot that wrote it, when sender is "bot". */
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
  | { type: "start"; userMessage: Message | null }
  | { type: "turn"; authorId: string; messageId: string }
  | { type: "delta"; text: string }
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
export const HR_GREETING = `Meow, I'm ${HR_NAME}, the HR cat. I run adoptions here. Tell me about the cat you'd like to bring onto the team: the role, what they should be able to do, what they may and may not have access to, and the expertise they need. I'll ask a few questions, screen a candidate, and bring you their file.`;

/** The cat HR proposes at the end of an adoption chat. The user confirms before anyone is adopted. */
export interface Candidate {
  name: string;
  role: string;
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

/** One line of the streamed response to POST /api/hr/messages (newline-delimited JSON). */
export type HrStreamEvent =
  | { type: "delta"; text: string }
  /** HR has written up a candidate. Sent after the reply's text. */
  | { type: "candidate"; candidate: Candidate }
  /** The reply is finished. `text` is all of it, without the candidate. */
  | { type: "done"; text: string; note: Message["note"] }
  | { type: "error"; message: string };

/**
 * How a candidate is written inside an HR message: as JSON between these
 * tags. The server reads it out of HR's reply, and the client puts it back
 * when sending the conversation, so HR can see what it proposed earlier.
 */
export const CANDIDATE_OPEN = "<candidate>";
export const CANDIDATE_CLOSE = "</candidate>";

export function candidateBlock(candidate: Candidate): string {
  return `${CANDIDATE_OPEN}${JSON.stringify(candidate)}${CANDIDATE_CLOSE}`;
}

export const LIMITS = {
  name: 40,
  role: 60,
  personality: 4000,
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

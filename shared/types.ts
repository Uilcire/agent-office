// Types and constants shared by the server (worker/) and the web client (src/).

/** How a bot looks. Every field is an index or key into the lists in src/avatar.ts. */
export interface AvatarConfig {
  skin: number;
  hairStyle: number;
  hairColor: number;
  shirt: number;
  accessory: number;
}

export type Effort = "low" | "medium" | "high";

export interface Bot {
  id: string;
  name: string;
  /** Job title shown on the desk nameplate, e.g. "Blunt Editor". */
  role: string;
  /** Free-text personality and instructions, written by the user. */
  personality: string;
  avatar: AvatarConfig;
  model: string;
  effort: Effort;
  createdAt: number;
  /** Preview of the latest message in this bot's chat, if any. */
  lastMessage: { content: string; sender: "user" | "bot"; createdAt: number } | null;
}

export interface BotInput {
  name: string;
  role: string;
  personality: string;
  avatar: AvatarConfig;
  model: string;
  effort: Effort;
}

export interface Message {
  id: string;
  botId: string;
  sender: "user" | "bot";
  content: string;
  createdAt: number;
  /** Set on a bot message that did not finish normally. */
  note: "stopped" | "truncated" | "refused" | "demo" | null;
}

export interface Settings {
  officeName: string;
  hasKey: boolean;
  /** Last four characters of the saved key, for display only. */
  keyHint: string | null;
}

export interface AppState {
  settings: Settings;
  bots: Bot[];
}

/** One line of the streamed reply to POST /api/bots/:id/messages (newline-delimited JSON). */
export type StreamEvent =
  | { type: "start"; userMessage: Message; botMessageId: string }
  | { type: "delta"; text: string }
  | { type: "done"; message: Message }
  | { type: "error"; message: string };

export interface ModelOption {
  id: string;
  label: string;
  blurb: string;
}

export const MODELS: ModelOption[] = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", blurb: "Smart all-rounder" },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", blurb: "Fast and capable" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", blurb: "Fastest, lowest cost" },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", blurb: "Most capable, highest cost" },
];

export const DEFAULT_MODEL = "claude-opus-5-5";

export const EFFORTS: { id: Effort; label: string; blurb: string }[] = [
  { id: "low", label: "Quick", blurb: "Snappy chat replies" },
  { id: "medium", label: "Balanced", blurb: "Thinks a bit more" },
  { id: "high", label: "Deep", blurb: "Slower, most careful" },
];

export const LIMITS = {
  name: 40,
  role: 60,
  personality: 4000,
  message: 20000,
  officeName: 40,
};

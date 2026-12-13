import type { AvatarConfig, Bot, BotInput, Effort, Message, Settings } from "../shared/types";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS bots (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     role TEXT NOT NULL,
     personality TEXT NOT NULL,
     avatar TEXT NOT NULL,
     model TEXT NOT NULL,
     effort TEXT NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS messages (
     id TEXT PRIMARY KEY,
     bot_id TEXT NOT NULL,
     sender TEXT NOT NULL,
     content TEXT NOT NULL,
     note TEXT,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS messages_by_bot ON messages (bot_id, created_at)`,
];

// The tables are created on the first request each time the server starts, so
// there is no separate migration step to run locally or after a deploy.
let ready: Promise<unknown> | null = null;

export function ensureSchema(db: D1Database): Promise<unknown> {
  if (!ready) {
    ready = db.batch(SCHEMA.map((sql) => db.prepare(sql))).catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

// ---------- settings ----------

const KEY_API = "anthropic_api_key";
const KEY_OFFICE = "office_name";
const DEFAULT_OFFICE_NAME = "Agent Office";

async function getSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, value)
    .run();
}

export function getApiKey(db: D1Database): Promise<string | null> {
  return getSetting(db, KEY_API);
}

export function saveApiKey(db: D1Database, apiKey: string): Promise<void> {
  return setSetting(db, KEY_API, apiKey);
}

export async function deleteApiKey(db: D1Database): Promise<void> {
  await db.prepare("DELETE FROM settings WHERE key = ?").bind(KEY_API).run();
}

export function saveOfficeName(db: D1Database, name: string): Promise<void> {
  return setSetting(db, KEY_OFFICE, name);
}

/** Settings as the client may see them. The API key itself never leaves the server. */
export async function getSettings(db: D1Database): Promise<Settings> {
  const [apiKey, officeName] = await Promise.all([getSetting(db, KEY_API), getSetting(db, KEY_OFFICE)]);
  return {
    officeName: officeName ?? DEFAULT_OFFICE_NAME,
    hasKey: apiKey !== null,
    keyHint: apiKey ? apiKey.slice(-4) : null,
  };
}

// ---------- bots ----------

interface BotRow {
  id: string;
  name: string;
  role: string;
  personality: string;
  avatar: string;
  model: string;
  effort: string;
  created_at: number;
}

function toBot(row: BotRow, lastMessage: Bot["lastMessage"] = null): Bot {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    personality: row.personality,
    avatar: JSON.parse(row.avatar) as AvatarConfig,
    model: row.model,
    effort: row.effort as Effort,
    createdAt: row.created_at,
    lastMessage,
  };
}

export async function listBots(db: D1Database): Promise<Bot[]> {
  const [bots, latest] = await db.batch<Record<string, unknown>>([
    db.prepare("SELECT * FROM bots ORDER BY created_at ASC"),
    // SQLite returns the other columns from the row that holds MAX(created_at).
    db.prepare("SELECT bot_id, sender, content, MAX(created_at) AS created_at FROM messages GROUP BY bot_id"),
  ]);
  const lastByBot = new Map<string, Bot["lastMessage"]>();
  for (const row of latest.results as unknown as { bot_id: string; sender: string; content: string; created_at: number }[]) {
    lastByBot.set(row.bot_id, {
      content: row.content.slice(0, 160),
      sender: row.sender === "user" ? "user" : "bot",
      createdAt: row.created_at,
    });
  }
  return (bots.results as unknown as BotRow[]).map((row) => toBot(row, lastByBot.get(row.id) ?? null));
}

export async function getBot(db: D1Database, id: string): Promise<Bot | null> {
  const row = await db.prepare("SELECT * FROM bots WHERE id = ?").bind(id).first<BotRow>();
  return row ? toBot(row) : null;
}

export async function createBot(db: D1Database, input: BotInput): Promise<Bot> {
  const row: BotRow = {
    id: crypto.randomUUID(),
    name: input.name,
    role: input.role,
    personality: input.personality,
    avatar: JSON.stringify(input.avatar),
    model: input.model,
    effort: input.effort,
    created_at: Date.now(),
  };
  await db
    .prepare(
      "INSERT INTO bots (id, name, role, personality, avatar, model, effort, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(row.id, row.name, row.role, row.personality, row.avatar, row.model, row.effort, row.created_at)
    .run();
  return toBot(row);
}

export async function updateBot(db: D1Database, id: string, input: BotInput): Promise<void> {
  await db
    .prepare("UPDATE bots SET name = ?, role = ?, personality = ?, avatar = ?, model = ?, effort = ? WHERE id = ?")
    .bind(input.name, input.role, input.personality, JSON.stringify(input.avatar), input.model, input.effort, id)
    .run();
}

export async function deleteBot(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM messages WHERE bot_id = ?").bind(id),
    db.prepare("DELETE FROM bots WHERE id = ?").bind(id),
  ]);
}

// ---------- messages ----------

interface MessageRow {
  id: string;
  bot_id: string;
  sender: string;
  content: string;
  note: string | null;
  created_at: number;
}

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    botId: row.bot_id,
    sender: row.sender === "user" ? "user" : "bot",
    content: row.content,
    note: row.note as Message["note"],
    createdAt: row.created_at,
  };
}

export async function listMessages(db: D1Database, botId: string): Promise<Message[]> {
  const { results } = await db
    .prepare("SELECT * FROM messages WHERE bot_id = ? ORDER BY created_at ASC, rowid ASC")
    .bind(botId)
    .all<MessageRow>();
  return results.map(toMessage);
}

export async function insertMessage(db: D1Database, message: Message): Promise<void> {
  await db
    .prepare("INSERT INTO messages (id, bot_id, sender, content, note, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(message.id, message.botId, message.sender, message.content, message.note, message.createdAt)
    .run();
}

export async function clearMessages(db: D1Database, botId: string): Promise<void> {
  await db.prepare("DELETE FROM messages WHERE bot_id = ?").bind(botId).run();
}

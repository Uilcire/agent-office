import type {
  Bot,
  BotInput,
  Effort,
  Message,
  MessagePreview,
  Provider,
  ProviderKind,
  Resume,
  Room,
  Settings,
} from "../shared/types";
import type { FileEntry, FileStore, OfficeFile } from "../shared/tools";
import { normalizeAvatar } from "../shared/avatar";

// ---------- schema ----------

// Each entry upgrades the database by one version. Never edit an entry that
// has shipped; add a new one instead, so existing databases upgrade cleanly.
const MIGRATIONS: string[][] = [
  // 1: bots and one-to-one chats
  [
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
  ],
  // 2: several providers, group rooms, and messages that belong to a chat
  [
    `CREATE TABLE providers (
       id TEXT PRIMARY KEY,
       kind TEXT NOT NULL,
       name TEXT NOT NULL,
       base_url TEXT,
       api_key TEXT NOT NULL,
       created_at INTEGER NOT NULL
     )`,
    `ALTER TABLE bots ADD COLUMN provider_id TEXT`,
    `ALTER TABLE messages RENAME COLUMN bot_id TO chat_id`,
    `ALTER TABLE messages ADD COLUMN author_id TEXT`,
    `UPDATE messages SET author_id = chat_id WHERE sender = 'bot'`,
    `CREATE TABLE rooms (
       id TEXT PRIMARY KEY,
       name TEXT NOT NULL,
       created_at INTEGER NOT NULL
     )`,
    `CREATE TABLE room_members (
       room_id TEXT NOT NULL,
       bot_id TEXT NOT NULL,
       seat INTEGER NOT NULL,
       PRIMARY KEY (room_id, bot_id)
     )`,
  ],
  // 3: the resume HR writes when it hires a bot
  [`ALTER TABLE bots ADD COLUMN resume TEXT`],
  // 4: the shared workspace of Markdown files teammates read and write
  [
    `CREATE TABLE files (
       path TEXT PRIMARY KEY,
       content TEXT NOT NULL,
       updated_at INTEGER NOT NULL,
       updated_by TEXT
     )`,
  ],
];

const KEY_SCHEMA = "schema_version";
const KEY_OFFICE = "office_name";
const KEY_LEGACY_API_KEY = "anthropic_api_key";
const DEFAULT_OFFICE_NAME = "Agent Office";

async function getSetting(db: D1Database, key: string): Promise<string | null> {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first<{ value: string }>();
  return row?.value ?? null;
}

function setSettingStatement(db: D1Database, key: string, value: string): D1PreparedStatement {
  return db
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, value);
}

async function migrate(db: D1Database): Promise<void> {
  await db.prepare("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();

  let version = Number((await getSetting(db, KEY_SCHEMA)) ?? 0);
  if (version === 0) {
    // Databases made before versions were recorded already hold the version 1 tables.
    const bots = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'bots'").first();
    if (bots) version = 1;
  }

  for (; version < MIGRATIONS.length; version++) {
    // A batch is one transaction: an upgrade step either fully applies or not at all.
    await db.batch([
      ...MIGRATIONS[version].map((sql) => db.prepare(sql)),
      setSettingStatement(db, KEY_SCHEMA, String(version + 1)),
    ]);
  }

  // Milestone 1 kept a single Anthropic key in settings. Turn it into a
  // provider and attach the existing bots to it.
  const legacyKey = await getSetting(db, KEY_LEGACY_API_KEY);
  if (legacyKey) {
    const id = crypto.randomUUID();
    await db.batch([
      db
        .prepare("INSERT INTO providers (id, kind, name, base_url, api_key, created_at) VALUES (?, 'anthropic', 'Claude', NULL, ?, ?)")
        .bind(id, legacyKey, Date.now()),
      db.prepare("UPDATE bots SET provider_id = ? WHERE provider_id IS NULL").bind(id),
      db.prepare("DELETE FROM settings WHERE key = ?").bind(KEY_LEGACY_API_KEY),
    ]);
  }
}

let ready: Promise<void> | null = null;

/** Bring the database up to date. Runs once each time the server starts. */
export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = migrate(db).catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

// ---------- settings ----------

export async function saveOfficeName(db: D1Database, name: string): Promise<void> {
  await setSettingStatement(db, KEY_OFFICE, name).run();
}

export async function getSettings(db: D1Database): Promise<Settings> {
  return { officeName: (await getSetting(db, KEY_OFFICE)) ?? DEFAULT_OFFICE_NAME };
}

// ---------- providers ----------

interface ProviderRow {
  id: string;
  kind: string;
  name: string;
  base_url: string | null;
  api_key: string;
  created_at: number;
}

/** A provider including its key. Stays on the server. */
export interface ProviderSecret {
  id: string;
  kind: ProviderKind;
  name: string;
  baseUrl: string | null;
  apiKey: string;
}

function toProvider(row: ProviderRow): Provider {
  return {
    id: row.id,
    kind: row.kind as ProviderKind,
    name: row.name,
    baseUrl: row.base_url,
    keyHint: row.api_key.slice(-4),
    createdAt: row.created_at,
  };
}

export async function listProviders(db: D1Database): Promise<Provider[]> {
  const { results } = await db.prepare("SELECT * FROM providers ORDER BY created_at ASC").all<ProviderRow>();
  return results.map(toProvider);
}

export async function getProviderSecret(db: D1Database, id: string): Promise<ProviderSecret | null> {
  const row = await db.prepare("SELECT * FROM providers WHERE id = ?").bind(id).first<ProviderRow>();
  if (!row) return null;
  return { id: row.id, kind: row.kind as ProviderKind, name: row.name, baseUrl: row.base_url, apiKey: row.api_key };
}

export async function createProvider(db: D1Database, input: Omit<ProviderSecret, "id">): Promise<Provider> {
  const row: ProviderRow = {
    id: crypto.randomUUID(),
    kind: input.kind,
    name: input.name,
    base_url: input.baseUrl,
    api_key: input.apiKey,
    created_at: Date.now(),
  };
  await db
    .prepare("INSERT INTO providers (id, kind, name, base_url, api_key, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(row.id, row.kind, row.name, row.base_url, row.api_key, row.created_at)
    .run();
  return toProvider(row);
}

export async function updateProvider(db: D1Database, provider: ProviderSecret): Promise<void> {
  await db
    .prepare("UPDATE providers SET name = ?, base_url = ?, api_key = ? WHERE id = ?")
    .bind(provider.name, provider.baseUrl, provider.apiKey, provider.id)
    .run();
}

/** Remove a provider. Bots that used it fall back to demo mode. */
export async function deleteProvider(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare("UPDATE bots SET provider_id = NULL WHERE provider_id = ?").bind(id),
    db.prepare("DELETE FROM providers WHERE id = ?").bind(id),
  ]);
}

// ---------- latest-message previews ----------

interface PreviewRow {
  chat_id: string;
  sender: string;
  author_id: string | null;
  content: string;
  created_at: number;
}

async function latestByChat(db: D1Database): Promise<Map<string, MessagePreview>> {
  // SQLite returns the other columns from the row that holds MAX(created_at).
  const { results } = await db
    .prepare("SELECT chat_id, sender, author_id, content, MAX(created_at) AS created_at FROM messages GROUP BY chat_id")
    .all<PreviewRow>();
  const map = new Map<string, MessagePreview>();
  for (const row of results) {
    map.set(row.chat_id, {
      content: row.content.slice(0, 160),
      sender: row.sender === "user" ? "user" : "bot",
      authorId: row.author_id,
      createdAt: row.created_at,
    });
  }
  return map;
}

// ---------- bots ----------

interface BotRow {
  id: string;
  name: string;
  role: string;
  personality: string;
  avatar: string;
  provider_id: string | null;
  model: string;
  effort: string;
  resume: string | null;
  created_at: number;
}

function toBot(row: BotRow, lastMessage: MessagePreview | null = null): Bot {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    personality: row.personality,
    avatar: normalizeAvatar(JSON.parse(row.avatar), row.id),
    providerId: row.provider_id,
    model: row.model,
    effort: row.effort as Effort,
    resume: row.resume ? (JSON.parse(row.resume) as Resume) : null,
    createdAt: row.created_at,
    lastMessage,
  };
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
    provider_id: input.providerId,
    model: input.model,
    effort: input.effort,
    resume: input.resume ? JSON.stringify(input.resume) : null,
    created_at: Date.now(),
  };
  await db
    .prepare(
      "INSERT INTO bots (id, name, role, personality, avatar, provider_id, model, effort, resume, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(row.id, row.name, row.role, row.personality, row.avatar, row.provider_id, row.model, row.effort, row.resume, row.created_at)
    .run();
  return toBot(row);
}

export async function updateBot(db: D1Database, id: string, input: BotInput): Promise<void> {
  await db
    .prepare(
      "UPDATE bots SET name = ?, role = ?, personality = ?, avatar = ?, provider_id = ?, model = ?, effort = ?, resume = ? WHERE id = ?",
    )
    .bind(
      input.name,
      input.role,
      input.personality,
      JSON.stringify(input.avatar),
      input.providerId,
      input.model,
      input.effort,
      input.resume ? JSON.stringify(input.resume) : null,
      id,
    )
    .run();
}

/** Remove a bot, its one-to-one chat, and its seat in any room. Its room messages stay. */
export async function deleteBot(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM messages WHERE chat_id = ?").bind(id),
    db.prepare("DELETE FROM room_members WHERE bot_id = ?").bind(id),
    db.prepare("DELETE FROM bots WHERE id = ?").bind(id),
  ]);
}

// ---------- rooms ----------

interface RoomRow {
  id: string;
  name: string;
  created_at: number;
}

interface MemberRow {
  room_id: string;
  bot_id: string;
}

async function setMembers(db: D1Database, roomId: string, memberIds: string[]): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM room_members WHERE room_id = ?").bind(roomId),
    ...memberIds.map((botId, seat) =>
      db.prepare("INSERT INTO room_members (room_id, bot_id, seat) VALUES (?, ?, ?)").bind(roomId, botId, seat),
    ),
  ]);
}

export async function getRoom(db: D1Database, id: string): Promise<Room | null> {
  const row = await db.prepare("SELECT * FROM rooms WHERE id = ?").bind(id).first<RoomRow>();
  if (!row) return null;
  const { results } = await db
    .prepare("SELECT room_id, bot_id FROM room_members WHERE room_id = ? ORDER BY seat ASC")
    .bind(id)
    .all<MemberRow>();
  return { id: row.id, name: row.name, memberIds: results.map((m) => m.bot_id), createdAt: row.created_at, lastMessage: null };
}

export async function createRoom(db: D1Database, name: string, memberIds: string[]): Promise<Room> {
  const room: Room = { id: crypto.randomUUID(), name, memberIds, createdAt: Date.now(), lastMessage: null };
  await db.prepare("INSERT INTO rooms (id, name, created_at) VALUES (?, ?, ?)").bind(room.id, name, room.createdAt).run();
  await setMembers(db, room.id, memberIds);
  return room;
}

export async function updateRoom(db: D1Database, id: string, name: string, memberIds: string[]): Promise<void> {
  await db.prepare("UPDATE rooms SET name = ? WHERE id = ?").bind(name, id).run();
  await setMembers(db, id, memberIds);
}

export async function deleteRoom(db: D1Database, id: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM messages WHERE chat_id = ?").bind(id),
    db.prepare("DELETE FROM room_members WHERE room_id = ?").bind(id),
    db.prepare("DELETE FROM rooms WHERE id = ?").bind(id),
  ]);
}

// ---------- everything the client needs on load ----------

export async function loadOffice(db: D1Database): Promise<{ bots: Bot[]; rooms: Room[] }> {
  const [botRows, roomRows, memberRows, latest] = await Promise.all([
    db.prepare("SELECT * FROM bots ORDER BY created_at ASC").all<BotRow>(),
    db.prepare("SELECT * FROM rooms ORDER BY created_at ASC").all<RoomRow>(),
    db.prepare("SELECT room_id, bot_id FROM room_members ORDER BY seat ASC").all<MemberRow>(),
    latestByChat(db),
  ]);
  const membersByRoom = new Map<string, string[]>();
  for (const member of memberRows.results) {
    const list = membersByRoom.get(member.room_id) ?? [];
    list.push(member.bot_id);
    membersByRoom.set(member.room_id, list);
  }
  return {
    bots: botRows.results.map((row) => toBot(row, latest.get(row.id) ?? null)),
    rooms: roomRows.results.map((row) => ({
      id: row.id,
      name: row.name,
      memberIds: membersByRoom.get(row.id) ?? [],
      createdAt: row.created_at,
      lastMessage: latest.get(row.id) ?? null,
    })),
  };
}

// ---------- messages ----------

interface MessageRow {
  id: string;
  chat_id: string;
  sender: string;
  author_id: string | null;
  content: string;
  note: string | null;
  created_at: number;
}

function toMessage(row: MessageRow): Message {
  return {
    id: row.id,
    chatId: row.chat_id,
    sender: row.sender === "user" ? "user" : "bot",
    authorId: row.author_id,
    content: row.content,
    note: row.note as Message["note"],
    createdAt: row.created_at,
  };
}

export async function listMessages(db: D1Database, chatId: string): Promise<Message[]> {
  const { results } = await db
    .prepare("SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC")
    .bind(chatId)
    .all<MessageRow>();
  return results.map(toMessage);
}

export async function insertMessage(db: D1Database, message: Message): Promise<void> {
  await db
    .prepare("INSERT INTO messages (id, chat_id, sender, author_id, content, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(message.id, message.chatId, message.sender, message.authorId, message.content, message.note, message.createdAt)
    .run();
}

export async function clearMessages(db: D1Database, chatId: string): Promise<void> {
  await db.prepare("DELETE FROM messages WHERE chat_id = ?").bind(chatId).run();
}

// ---------- the file workspace ----------

interface FileRow {
  path: string;
  content: string;
  size: number;
  updated_at: number;
  updated_by: string | null;
}

function toEntry(row: Omit<FileRow, "content">): FileEntry {
  return { path: row.path, size: row.size, updatedAt: row.updated_at, updatedBy: row.updated_by };
}

export async function listFiles(db: D1Database): Promise<FileEntry[]> {
  const { results } = await db
    .prepare("SELECT path, length(content) AS size, updated_at, updated_by FROM files ORDER BY path COLLATE NOCASE")
    .all<Omit<FileRow, "content">>();
  return results.map(toEntry);
}

export async function readFile(db: D1Database, path: string): Promise<OfficeFile | null> {
  const row = await db
    .prepare("SELECT path, content, length(content) AS size, updated_at, updated_by FROM files WHERE path = ?")
    .bind(path)
    .first<FileRow>();
  return row ? { ...toEntry(row), content: row.content } : null;
}

export async function writeFile(db: D1Database, path: string, content: string, authorId: string | null): Promise<void> {
  await db
    .prepare(
      `INSERT INTO files (path, content, updated_at, updated_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(path) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    )
    .bind(path, content, Date.now(), authorId)
    .run();
}

export async function deleteFile(db: D1Database, path: string): Promise<void> {
  await db.prepare("DELETE FROM files WHERE path = ?").bind(path).run();
}

/** The workspace as the tools see it. */
export function fileStore(db: D1Database): FileStore {
  return {
    list: () => listFiles(db),
    read: (path) => readFile(db, path),
    write: (path, content, authorId) => writeFile(db, path, content, authorId),
  };
}

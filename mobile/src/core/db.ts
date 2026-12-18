// The phone's own database: the same tables as worker/db.ts, kept in SQLite on
// the device. API keys are not stored here; they go to the iOS keychain.

import * as SecureStore from 'expo-secure-store';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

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
} from '../../../shared/types';
import { normalizeAvatar } from '../../../shared/avatar';
import type { FileEntry, FileStore, OfficeFile } from '../../../shared/tools';
import { uuid } from './id';

// Each entry upgrades the database by one version. Never edit an entry that
// has shipped; add a new one instead, so existing databases upgrade cleanly.
const MIGRATIONS: string[] = [
  // 1: the same shape as the web app's database after its second migration.
  `CREATE TABLE providers (
     id TEXT PRIMARY KEY,
     kind TEXT NOT NULL,
     name TEXT NOT NULL,
     base_url TEXT,
     key_hint TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE bots (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     role TEXT NOT NULL,
     personality TEXT NOT NULL,
     avatar TEXT NOT NULL,
     provider_id TEXT,
     model TEXT NOT NULL,
     effort TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE messages (
     id TEXT PRIMARY KEY,
     chat_id TEXT NOT NULL,
     sender TEXT NOT NULL,
     author_id TEXT,
     content TEXT NOT NULL,
     note TEXT,
     created_at INTEGER NOT NULL
   );
   CREATE INDEX messages_by_chat ON messages (chat_id, created_at);
   CREATE TABLE rooms (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE room_members (
     room_id TEXT NOT NULL,
     bot_id TEXT NOT NULL,
     seat INTEGER NOT NULL,
     PRIMARY KEY (room_id, bot_id)
   );`,
  // 2: the resume HR writes when a teammate is hired (the web app's third migration).
  `ALTER TABLE bots ADD COLUMN resume TEXT;`,
  // 3: the shared workspace of Markdown files (the web app's fourth migration).
  `CREATE TABLE files (
     path TEXT PRIMARY KEY,
     content TEXT NOT NULL,
     updated_at INTEGER NOT NULL,
     updated_by TEXT
   );`,
];

const KEY_SCHEMA = 'schema_version';
const KEY_OFFICE = 'office_name';
const DEFAULT_OFFICE_NAME = 'Agent Office';

let opened: Promise<SQLiteDatabase> | null = null;

/** The database, opened and brought up to date on first use. */
export function database(): Promise<SQLiteDatabase> {
  if (!opened) {
    opened = (async () => {
      const db = await openDatabaseAsync('agent-office.db');
      await db.execAsync('PRAGMA journal_mode = WAL;');
      await db.execAsync('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
      let version = Number((await getSettingIn(db, KEY_SCHEMA)) ?? 0);
      for (; version < MIGRATIONS.length; version++) {
        const next = version + 1;
        await db.withTransactionAsync(async () => {
          await db.execAsync(MIGRATIONS[version]);
          await setSettingIn(db, KEY_SCHEMA, String(next));
        });
      }
      return db;
    })().catch((err) => {
      opened = null;
      throw err;
    });
  }
  return opened;
}

async function getSettingIn(db: SQLiteDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row?.value ?? null;
}

async function setSettingIn(db: SQLiteDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    value,
  );
}

// ---------- settings ----------

/** A small value kept between app launches, such as the hiring chat with HR. Null if never saved. */
export async function getStored(key: string): Promise<string | null> {
  return getSettingIn(await database(), `store:${key}`);
}

export async function setStored(key: string, value: string): Promise<void> {
  await setSettingIn(await database(), `store:${key}`, value);
}

export async function saveOfficeName(name: string): Promise<void> {
  await setSettingIn(await database(), KEY_OFFICE, name);
}

export async function getSettings(): Promise<Settings> {
  return { officeName: (await getSettingIn(await database(), KEY_OFFICE)) ?? DEFAULT_OFFICE_NAME };
}

// ---------- providers ----------

interface ProviderRow {
  id: string;
  kind: string;
  name: string;
  base_url: string | null;
  key_hint: string;
  created_at: number;
}

/** A provider including its key. Only used on the phone, to call the provider. */
export interface ProviderSecret {
  id: string;
  kind: ProviderKind;
  name: string;
  baseUrl: string | null;
  apiKey: string;
}

const keyName = (id: string) => `provider-key-${id}`;

function toProvider(row: ProviderRow): Provider {
  return {
    id: row.id,
    kind: row.kind as ProviderKind,
    name: row.name,
    baseUrl: row.base_url,
    keyHint: row.key_hint,
    createdAt: row.created_at,
  };
}

export async function listProviders(): Promise<Provider[]> {
  const db = await database();
  const rows = await db.getAllAsync<ProviderRow>('SELECT * FROM providers ORDER BY created_at ASC');
  return rows.map(toProvider);
}

export async function getProviderSecret(id: string): Promise<ProviderSecret | null> {
  const db = await database();
  const row = await db.getFirstAsync<ProviderRow>('SELECT * FROM providers WHERE id = ?', id);
  if (!row) return null;
  const apiKey = (await SecureStore.getItemAsync(keyName(id))) ?? '';
  return { id: row.id, kind: row.kind as ProviderKind, name: row.name, baseUrl: row.base_url, apiKey };
}

export async function createProvider(input: Omit<ProviderSecret, 'id'>): Promise<Provider> {
  const db = await database();
  const row: ProviderRow = {
    id: uuid(),
    kind: input.kind,
    name: input.name,
    base_url: input.baseUrl,
    key_hint: input.apiKey.slice(-4),
    created_at: Date.now(),
  };
  await SecureStore.setItemAsync(keyName(row.id), input.apiKey);
  await db.runAsync(
    'INSERT INTO providers (id, kind, name, base_url, key_hint, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    row.id,
    row.kind,
    row.name,
    row.base_url,
    row.key_hint,
    row.created_at,
  );
  return toProvider(row);
}

export async function updateProvider(provider: ProviderSecret): Promise<void> {
  const db = await database();
  await SecureStore.setItemAsync(keyName(provider.id), provider.apiKey);
  await db.runAsync(
    'UPDATE providers SET name = ?, base_url = ?, key_hint = ? WHERE id = ?',
    provider.name,
    provider.baseUrl,
    provider.apiKey.slice(-4),
    provider.id,
  );
}

/** Remove a provider. Bots that used it fall back to demo mode. */
export async function deleteProvider(id: string): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE bots SET provider_id = NULL WHERE provider_id = ?', id);
    await db.runAsync('DELETE FROM providers WHERE id = ?', id);
  });
  await SecureStore.deleteItemAsync(keyName(id));
}

// ---------- latest-message previews ----------

interface PreviewRow {
  chat_id: string;
  sender: string;
  author_id: string | null;
  content: string;
  created_at: number;
}

async function latestByChat(db: SQLiteDatabase): Promise<Map<string, MessagePreview>> {
  // SQLite returns the other columns from the row that holds MAX(created_at).
  const rows = await db.getAllAsync<PreviewRow>(
    'SELECT chat_id, sender, author_id, content, MAX(created_at) AS created_at FROM messages GROUP BY chat_id',
  );
  const map = new Map<string, MessagePreview>();
  for (const row of rows) {
    map.set(row.chat_id, {
      content: row.content.slice(0, 160),
      sender: row.sender === 'user' ? 'user' : 'bot',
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

export async function getBot(id: string): Promise<Bot | null> {
  const db = await database();
  const row = await db.getFirstAsync<BotRow>('SELECT * FROM bots WHERE id = ?', id);
  return row ? toBot(row) : null;
}

export async function createBot(input: BotInput): Promise<Bot> {
  const db = await database();
  const row: BotRow = {
    id: uuid(),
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
  await db.runAsync(
    'INSERT INTO bots (id, name, role, personality, avatar, provider_id, model, effort, resume, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    row.id,
    row.name,
    row.role,
    row.personality,
    row.avatar,
    row.provider_id,
    row.model,
    row.effort,
    row.resume,
    row.created_at,
  );
  return toBot(row);
}

export async function updateBot(id: string, input: BotInput): Promise<void> {
  const db = await database();
  await db.runAsync(
    'UPDATE bots SET name = ?, role = ?, personality = ?, avatar = ?, provider_id = ?, model = ?, effort = ?, resume = ? WHERE id = ?',
    input.name,
    input.role,
    input.personality,
    JSON.stringify(input.avatar),
    input.providerId,
    input.model,
    input.effort,
    input.resume ? JSON.stringify(input.resume) : null,
    id,
  );
}

/** Remove a bot, its one-to-one chat, and its seat in any room. Its room messages stay. */
export async function deleteBot(id: string): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM messages WHERE chat_id = ?', id);
    await db.runAsync('DELETE FROM room_members WHERE bot_id = ?', id);
    await db.runAsync('DELETE FROM bots WHERE id = ?', id);
  });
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

async function setMembers(db: SQLiteDatabase, roomId: string, memberIds: string[]): Promise<void> {
  await db.runAsync('DELETE FROM room_members WHERE room_id = ?', roomId);
  for (const [seat, botId] of memberIds.entries()) {
    await db.runAsync('INSERT INTO room_members (room_id, bot_id, seat) VALUES (?, ?, ?)', roomId, botId, seat);
  }
}

export async function getRoom(id: string): Promise<Room | null> {
  const db = await database();
  const row = await db.getFirstAsync<RoomRow>('SELECT * FROM rooms WHERE id = ?', id);
  if (!row) return null;
  const members = await db.getAllAsync<MemberRow>(
    'SELECT room_id, bot_id FROM room_members WHERE room_id = ? ORDER BY seat ASC',
    id,
  );
  return { id: row.id, name: row.name, memberIds: members.map((m) => m.bot_id), createdAt: row.created_at, lastMessage: null };
}

export async function createRoom(name: string, memberIds: string[]): Promise<Room> {
  const db = await database();
  const room: Room = { id: uuid(), name, memberIds, createdAt: Date.now(), lastMessage: null };
  await db.withTransactionAsync(async () => {
    await db.runAsync('INSERT INTO rooms (id, name, created_at) VALUES (?, ?, ?)', room.id, name, room.createdAt);
    await setMembers(db, room.id, memberIds);
  });
  return room;
}

export async function updateRoom(id: string, name: string, memberIds: string[]): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE rooms SET name = ? WHERE id = ?', name, id);
    await setMembers(db, id, memberIds);
  });
}

export async function deleteRoom(id: string): Promise<void> {
  const db = await database();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM messages WHERE chat_id = ?', id);
    await db.runAsync('DELETE FROM room_members WHERE room_id = ?', id);
    await db.runAsync('DELETE FROM rooms WHERE id = ?', id);
  });
}

// ---------- everything the screens need on load ----------

/**
 * One-time reset Eric asked for on 2026-12-18: let every hired teammate go so he can test hiring
 * from a clean office. Runs once per phone (remembered in settings). Harper, providers, rooms and files stay.
 */
const TEAM_RESET_KEY = 'team-reset-2026-12-18';

async function resetTeamOnce(db: SQLiteDatabase): Promise<void> {
  if ((await getStored(TEAM_RESET_KEY)) !== null) return;
  const bots = await db.getAllAsync<{ id: string }>('SELECT id FROM bots');
  await db.withTransactionAsync(async () => {
    for (const { id } of bots) await db.runAsync('DELETE FROM messages WHERE chat_id = ?', id);
    await db.runAsync('DELETE FROM room_members');
    await db.runAsync('DELETE FROM bots');
  });
  await setStored(TEAM_RESET_KEY, String(Date.now()));
}

export async function loadOffice(): Promise<{ bots: Bot[]; rooms: Room[] }> {
  const db = await database();
  await resetTeamOnce(db);
  const botRows = await db.getAllAsync<BotRow>('SELECT * FROM bots ORDER BY created_at ASC');
  const roomRows = await db.getAllAsync<RoomRow>('SELECT * FROM rooms ORDER BY created_at ASC');
  const memberRows = await db.getAllAsync<MemberRow>('SELECT room_id, bot_id FROM room_members ORDER BY seat ASC');
  const latest = await latestByChat(db);
  const membersByRoom = new Map<string, string[]>();
  for (const member of memberRows) {
    const list = membersByRoom.get(member.room_id) ?? [];
    list.push(member.bot_id);
    membersByRoom.set(member.room_id, list);
  }
  return {
    bots: botRows.map((row) => toBot(row, latest.get(row.id) ?? null)),
    rooms: roomRows.map((row) => ({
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
    sender: row.sender === 'user' ? 'user' : 'bot',
    authorId: row.author_id,
    content: row.content,
    note: row.note as Message['note'],
    createdAt: row.created_at,
  };
}

export async function listMessages(chatId: string): Promise<Message[]> {
  const db = await database();
  const rows = await db.getAllAsync<MessageRow>(
    'SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC, rowid ASC',
    chatId,
  );
  return rows.map(toMessage);
}

export async function insertMessage(message: Message): Promise<void> {
  const db = await database();
  await db.runAsync(
    'INSERT INTO messages (id, chat_id, sender, author_id, content, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    message.id,
    message.chatId,
    message.sender,
    message.authorId,
    message.content,
    message.note,
    message.createdAt,
  );
}

export async function clearMessages(chatId: string): Promise<void> {
  const db = await database();
  await db.runAsync('DELETE FROM messages WHERE chat_id = ?', chatId);
}

// ---------- the file workspace ----------

interface FileRow {
  path: string;
  content: string;
  size: number;
  updated_at: number;
  updated_by: string | null;
}

function toEntry(row: Omit<FileRow, 'content'>): FileEntry {
  return { path: row.path, size: row.size, updatedAt: row.updated_at, updatedBy: row.updated_by };
}

export async function listFiles(): Promise<FileEntry[]> {
  const db = await database();
  const rows = await db.getAllAsync<Omit<FileRow, 'content'>>(
    'SELECT path, length(content) AS size, updated_at, updated_by FROM files ORDER BY path COLLATE NOCASE',
  );
  return rows.map(toEntry);
}

export async function readFile(path: string): Promise<OfficeFile | null> {
  const db = await database();
  const row = await db.getFirstAsync<FileRow>(
    'SELECT path, content, length(content) AS size, updated_at, updated_by FROM files WHERE path = ?',
    path,
  );
  return row ? { ...toEntry(row), content: row.content } : null;
}

export async function writeFile(path: string, content: string, authorId: string | null): Promise<void> {
  const db = await database();
  await db.runAsync(
    `INSERT INTO files (path, content, updated_at, updated_by) VALUES (?, ?, ?, ?)
     ON CONFLICT(path) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    path,
    content,
    Date.now(),
    authorId,
  );
}

export async function deleteFile(path: string): Promise<void> {
  const db = await database();
  await db.runAsync('DELETE FROM files WHERE path = ?', path);
}

/** The workspace as the tools see it. */
export const fileStore: FileStore = { list: listFiles, read: readFile, write: writeFile };

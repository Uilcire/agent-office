// The office "server", running on the phone. It offers the same calls as the
// web app's src/api.ts, with the checks and chat logic of worker/index.ts, so
// store.ts can stay close to the web version.

import {
  EFFORTS,
  HR_CHAT_ID,
  LIMITS,
  type AppState,
  type HrRequest,
  type HrStreamEvent,
  type HrTurn,
  type Bot,
  type BotInput,
  type Message,
  type Provider,
  type ProviderInput,
  type ProviderKind,
  type Room,
  type RoomInput,
  type Settings,
  type StreamEvent,
} from '../../../shared/types';
import { normalizeAvatar } from '../../../shared/avatar';
import {
  CONTINUE_NUDGE,
  KICKOFF_NUDGE,
  FLOOR_CLAUDE_MODEL,
  Floor,
  demoLine,
  dmSystemPrompt,
  dmTurns,
  floorSystemPrompt,
  floorTurns,
  holdBackPass,
  isPass,
  parseFloorPick,
  roomSystemPrompt,
  roomTurns,
  type AskFloor,
} from './conversation';
import * as db from './db';
import { HR_LOST_NOTE, hrSystemPrompt, parseResume, readHrReply } from './hr';
import { uuid } from './id';
import { describeError, listModels, streamCompletion, streamDemoReply, verifyProvider, type ReplyResult } from './llm';
import { PHONE_PROMPT, WRITING_PROMPT } from '../../../shared/tools';
import {
  RECAP_SYSTEM,
  YOU,
  buildRecap,
  plainRecapSummary,
  plainText,
  recapTranscript,
  type RecapSummary,
} from '../../../shared/recap';

/** A failure with a message to show the user. */
export class ApiError extends Error {}

// ---------- input checking ----------

function text(value: unknown, field: string, max: number, required = true): string {
  if (typeof value !== 'string') {
    if (!required && (value === undefined || value === null)) return '';
    throw new ApiError(`${field} is missing.`);
  }
  const trimmed = value.trim();
  if (required && trimmed === '') throw new ApiError(`${field} cannot be empty.`);
  if (trimmed.length > max) throw new ApiError(`${field} is too long (limit ${max} characters).`);
  return trimmed;
}

async function checkBotInput(b: BotInput): Promise<BotInput> {
  const effort = EFFORTS.find((e) => e.id === b.effort);
  if (!effort) throw new ApiError('Pick one of the listed thinking levels.');
  let providerId: string | null = null;
  if (b.providerId) {
    if (!(await db.getProviderSecret(b.providerId))) throw new ApiError('That AI provider no longer exists.');
    providerId = b.providerId;
  }
  const name = text(b.name, 'Name', LIMITS.name);
  // An old-style look (a person or a cat) becomes a character; the name picks which.
  const avatar = normalizeAvatar(b.avatar, name);
  return {
    name,
    role: text(b.role, 'Job title', LIMITS.role),
    personality: text(b.personality, 'Personality', LIMITS.personality, false),
    avatar,
    providerId,
    model: text(b.model, 'Model', LIMITS.model, providerId !== null),
    effort: effort.id,
    resume: parseResume(b.resume),
  };
}

async function checkRoomInput(b: RoomInput): Promise<RoomInput> {
  const name = text(b.name, 'Task force name', LIMITS.roomName);
  const { bots } = await db.loadOffice();
  const memberIds = [...new Set(b.memberIds)].filter((id) => bots.some((bot) => bot.id === id));
  if (memberIds.length === 0) throw new ApiError('Pick at least one teammate for the task force.');
  if (memberIds.length > LIMITS.roomMembers) throw new ApiError(`A task force has at most ${LIMITS.roomMembers} teammates.`);
  return { name, memberIds };
}

function checkBaseUrl(kind: ProviderKind, value: string | null): string | null {
  if (kind === 'anthropic') return null;
  const raw = text(value, 'API address', 300);
  if (!/^https?:\/\/[^\s/]+/i.test(raw)) {
    throw new ApiError('The API address must be a full web address, such as https://api.deepseek.com');
  }
  return raw.replace(/\/+$/, '');
}

/** Run a step, turning unexpected failures into a readable error. */
async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error('Office step failed:', err instanceof Error ? err.message : err);
    throw new ApiError('The office hit an unexpected error. Try again.');
  }
}

// ---------- the calls ----------

export const api = {
  state: () =>
    guard<AppState>(async () => {
      const [settings, providers, office] = [await db.getSettings(), await db.listProviders(), await db.loadOffice()];
      return { settings, providers, ...office };
    }),

  saveOfficeName: (officeName: string) =>
    guard<Settings>(async () => {
      await db.saveOfficeName(text(officeName, 'Office name', LIMITS.officeName));
      return db.getSettings();
    }),

  createProvider: (input: ProviderInput) =>
    guard<Provider>(async () => {
      const secret = {
        kind: input.kind,
        name: text(input.name, 'Name', LIMITS.providerName),
        baseUrl: checkBaseUrl(input.kind, input.baseUrl),
        apiKey: text(input.apiKey, 'API key', 400),
      };
      try {
        await verifyProvider({ id: '', ...secret });
      } catch (err) {
        throw new ApiError(describeError(err, secret.name));
      }
      return db.createProvider(secret);
    }),

  updateProvider: (id: string, input: ProviderInput) =>
    guard<Provider>(async () => {
      const existing = await db.getProviderSecret(id);
      if (!existing) throw new ApiError('That provider no longer exists.');
      const newKey = text(input.apiKey, 'API key', 400, false);
      const updated = {
        ...existing,
        name: text(input.name, 'Name', LIMITS.providerName),
        baseUrl: checkBaseUrl(existing.kind, input.baseUrl),
        apiKey: newKey || existing.apiKey,
      };
      try {
        await verifyProvider(updated);
      } catch (err) {
        throw new ApiError(describeError(err, updated.name));
      }
      await db.updateProvider(updated);
      const saved = (await db.listProviders()).find((p) => p.id === id);
      if (!saved) throw new ApiError('That provider no longer exists.');
      return saved;
    }),

  deleteProvider: (id: string) => guard(() => db.deleteProvider(id)),

  providerModels: (id: string) =>
    guard<{ models: string[] }>(async () => {
      const provider = await db.getProviderSecret(id);
      return { models: provider ? await listModels(provider) : [] };
    }),

  createBot: (input: BotInput) => guard<Bot>(async () => db.createBot(await checkBotInput(input))),

  updateBot: (id: string, input: BotInput) =>
    guard<Bot>(async () => {
      const checked = await checkBotInput(input);
      if (!(await db.getBot(id))) throw new ApiError('That teammate no longer exists.');
      await db.updateBot(id, checked);
      const saved = await db.getBot(id);
      if (!saved) throw new ApiError('That teammate no longer exists.');
      return saved;
    }),

  deleteBot: (id: string) => guard(() => db.deleteBot(id)),

  createRoom: (input: RoomInput) =>
    guard<Room>(async () => {
      const checked = await checkRoomInput(input);
      return db.createRoom(checked.name, checked.memberIds);
    }),

  updateRoom: (id: string, input: RoomInput) =>
    guard<Room>(async () => {
      if (!(await db.getRoom(id))) throw new ApiError('That task force no longer exists.');
      const checked = await checkRoomInput(input);
      await db.updateRoom(id, checked.name, checked.memberIds);
      const saved = await db.getRoom(id);
      if (!saved) throw new ApiError('That task force no longer exists.');
      return saved;
    }),

  deleteRoom: (id: string) => guard(() => db.deleteRoom(id)),

  messages: (chatId: string) => guard(() => db.listMessages(chatId)),
  clearMessages: (chatId: string) => guard(() => db.clearMessages(chatId)),
};

/**
 * Send a message to a chat (or, with `content` null, ask a room to keep
 * talking) and report the replies as they stream in through `onEvent`, with
 * the same events the web server streams. Rejects with an ApiError if the
 * message cannot be sent at all. Aborting `signal` stops the current reply,
 * keeps its text so far, and skips the teammates who had not spoken yet.
 */
// ---------- a task force's Recap ----------

/**
 * The "while you were away" paragraph for a task force's Recap, as the web
 * server's POST /api/rooms/:id/recap writes it: a quick, low-effort call to the
 * first teammate with a provider (Claude Haiku when that is Claude), or a plain
 * count when nobody has a provider or the call fails.
 */
export async function recapSummary(roomId: string): Promise<RecapSummary> {
  const room = await db.getRoom(roomId);
  if (!room) throw new ApiError('That task force no longer exists.');
  const [messages, office] = await Promise.all([db.listMessages(room.id), db.loadOffice()]);
  const members = room.memberIds.map((id) => office.bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => !!bot);
  const recap = buildRecap(messages, members, office.bots);
  const recent = recap.rounds.slice(-Math.max(1, recap.recentRounds));
  const fallback: RecapSummary = { summary: plainRecapSummary(recent, office.bots), ai: false, lastMessageId: recap.lastMessageId };
  if (!recent.some((r) => r.events.some((e) => e.from !== YOU))) return fallback;

  const chair = members.find((bot) => bot.providerId !== null);
  const provider = chair?.providerId ? await db.getProviderSecret(chair.providerId) : null;
  if (!chair || !provider) return fallback;
  const models = provider.kind === 'anthropic' && chair.model !== FLOOR_CLAUDE_MODEL ? [FLOOR_CLAUDE_MODEL, chair.model] : [chair.model];
  const transcript = recapTranscript(recent, messages, office.bots);
  for (const model of models) {
    try {
      const result = await streamCompletion({
        provider,
        model,
        effort: 'low',
        system: RECAP_SYSTEM,
        turns: [{ role: 'user', content: `The chat while the user was away:\n\n${transcript}\n\nWrite the summary now.` }],
        signal: new AbortController().signal,
        onText: () => {},
      });
      const summary = plainText(result.text).trim();
      if (summary) return { summary, ai: true, lastMessageId: recap.lastMessageId };
    } catch (err) {
      console.warn(`Writing the recap with ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }
  return fallback;
}

/** Save a message sent while teammates are still working in this chat; the running reply reads it at its next step. */
export async function steer(chatId: string, content: string): Promise<Message> {
  const checked = text(content, 'Message', LIMITS.message);
  return guard(async () => {
    const office = await db.loadOffice();
    if (!office.bots.some((bot) => bot.id === chatId) && !office.rooms.some((room) => room.id === chatId)) {
      throw new ApiError('That chat no longer exists.');
    }
    const message: Message = { id: uuid(), chatId, sender: 'user', authorId: null, content: checked, note: null, createdAt: Date.now() };
    await db.insertMessage(message);
    return message;
  });
}

export async function sendMessage(
  chatId: string,
  content: string | null,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
  /** "hr" when the message is HR's brief to a newly hired team rather than the user's own. */
  from: 'user' | 'hr' = 'user',
): Promise<void> {
  const continuing = content === null;
  const kickoff = !continuing && from === 'hr';
  const checked = continuing ? null : text(content, 'Message', LIMITS.message);

  const { history, dmBot, room, members, botsById, officeName } = await guard(async () => {
    const office = await db.loadOffice();
    const settings = await db.getSettings();
    const earlier = await db.listMessages(chatId);
    const byId = new Map(office.bots.map((bot) => [bot.id, bot]));
    const dmBot = byId.get(chatId) ?? null;
    const foundRoom = dmBot ? null : (office.rooms.find((r) => r.id === chatId) ?? null);
    if (!dmBot && !foundRoom) throw new ApiError('That chat no longer exists.');

    const seated = foundRoom
      ? foundRoom.memberIds.map((id) => byId.get(id)).filter((bot): bot is Bot => bot !== undefined)
      : [];
    if (dmBot) {
      if (continuing) throw new ApiError('Only a task force can keep a discussion going.');
      if (kickoff) throw new ApiError('HR briefs a task force, not one teammate.');
    } else {
      if (seated.length === 0) throw new ApiError('This task force has no teammates on it. Add some first.');
      if (continuing && earlier.length === 0) throw new ApiError('There is nothing to discuss yet. Send a message first.');
    }
    return { history: earlier, dmBot, room: foundRoom, members: seated, botsById: byId, officeName: settings.officeName };
  });

  let userMessage: Message | null = null;
  if (checked !== null) {
    userMessage = kickoff
      ? { id: uuid(), chatId, sender: 'bot', authorId: HR_CHAT_ID, content: checked, note: null, createdAt: Date.now() }
      : { id: uuid(), chatId, sender: 'user', authorId: null, content: checked, note: null, createdAt: Date.now() };
    await guard(() => db.insertMessage(userMessage!));
    history.push(userMessage);
  }

  // From here on the message is saved, so problems are reported as events.
  try {
    onEvent({ type: 'start', userMessage });

    // Messages the user sends while the teammates work (steering) are saved
    // by steer(). Each is picked up once: between a teammate's tool steps, or
    // before the next speaker is chosen.
    const seen = new Set(history.map((m) => m.id));
    const takeSteering = async (): Promise<Message[]> => {
      const fresh = (await db.listMessages(chatId)).filter((m) => m.sender === 'user' && !seen.has(m.id));
      for (const m of fresh) {
        seen.add(m.id);
        history.push(m);
      }
      return fresh;
    };

    // In a one-to-one chat the bot answers once. In a room the floor decides
    // who speaks, one after another, until nobody has more to add.
    let floor = room
      ? new Floor(members, checked, await floorAsker(members, history, botsById, officeName, { continuing, kickoff }, signal))
      : null;
    // True while the team is answering HR's brief; a message from the user ends it.
    let briefing = kickoff;
    let dmPending = dmBot;
    const nextSpeaker = async (): Promise<Bot | null> => {
      // A message that arrived after the last speaker finished gets its own answer.
      const late = await takeSteering();
      if (late.length > 0) {
        if (room) {
          const latest = late[late.length - 1].content;
          briefing = false;
          floor = new Floor(members, latest, await floorAsker(members, history, botsById, officeName, { continuing: false, kickoff: false }, signal));
        } else {
          dmPending = dmBot;
        }
      }
      if (!floor) {
        const bot = dmPending;
        dmPending = null;
        return bot;
      }
      return floor.next();
    };

    for (let bot = await nextSpeaker(); bot && !signal.aborted; bot = await nextSpeaker()) {
      const messageId = uuid();
      onEvent({ type: 'turn', authorId: bot.id, messageId });

      const sendText = (delta: string) => onEvent({ type: 'delta', text: delta });
      const onText = room ? holdBackPass(sendText) : sendText;
      const provider = bot.providerId ? await db.getProviderSecret(bot.providerId) : null;

      let result: ReplyResult;
      try {
        result = provider
          ? await streamCompletion({
              provider,
              model: bot.model,
              effort: bot.effort,
              // Everything here is read on a phone.
              system: `${room ? roomSystemPrompt(bot, room, members, officeName) : dmSystemPrompt(bot, officeName)}\n\n${WRITING_PROMPT}\n\n${PHONE_PROMPT}`,
              turns: room ? roomTurns(history, bot, botsById, continuing ? CONTINUE_NUDGE : briefing ? KICKOFF_NUDGE : null) : dmTurns(history),
              signal,
              onText,
              tools: { files: db.fileStore, authorId: bot.id, fetch: (url, init) => fetch(url, init), signal },
              onActivity: (label) => onEvent({ type: 'activity', label }),
              steer: async () => (await takeSteering()).map((m) => m.content),
            })
          : await streamDemoReply({ line: demoLine(bot, room !== null), signal, onText });
      } catch (err) {
        console.warn('Reply failed:', err instanceof Error ? err.message : err);
        onEvent({ type: 'turn-error', authorId: bot.id, message: describeError(err, provider?.name ?? 'The provider') });
        floor?.record(bot, null);
        continue;
      }

      // A reply stopped before any text arrived leaves nothing worth saving.
      if (result.text === '' && result.note === 'stopped') break;
      if (room && isPass(result.text)) {
        onEvent({ type: 'pass', authorId: bot.id });
        floor?.record(bot, null);
        continue;
      }

      const message: Message = {
        id: messageId,
        chatId,
        sender: 'bot',
        authorId: bot.id,
        content: result.text,
        note: result.note,
        createdAt: Date.now(),
      };
      await db.insertMessage(message);
      history.push(message);
      floor?.record(bot, message.content);
      onEvent({ type: 'message', message });
    }
    onEvent({ type: 'done' });
  } catch (err) {
    console.error('Chat failed:', err instanceof Error ? err.message : err);
    onEvent({ type: 'error', message: 'The office hit an unexpected error.' });
  }
}

/**
 * The quick model call that picks who speaks next in a room. It runs on the
 * provider of the first seated teammate who has one: on Claude it uses a fast,
 * cheap model and falls back to that teammate's own model; elsewhere it uses
 * that teammate's model. Null when nobody in the room has a provider (demo
 * mode), in which case teammates go in seat order.
 */
async function floorAsker(
  members: Bot[],
  history: Message[],
  botsById: Map<string, Bot>,
  officeName: string,
  mode: { continuing: boolean; kickoff: boolean },
  signal: AbortSignal,
): Promise<AskFloor | null> {
  const chair = members.find((bot) => bot.providerId !== null);
  const provider = chair?.providerId ? await db.getProviderSecret(chair.providerId) : null;
  if (!chair || !provider) return null;
  const models = provider.kind === 'anthropic' && chair.model !== FLOOR_CLAUDE_MODEL ? [FLOOR_CLAUDE_MODEL, chair.model] : [chair.model];
  const system = floorSystemPrompt(members, officeName);

  return async (candidates, mustPick) => {
    const turns = floorTurns(history, botsById, candidates, { mustPick, ...mode });
    for (const model of models) {
      if (signal.aborted) return null;
      try {
        const result = await streamCompletion({ provider, model, effort: 'low', system, turns, signal, onText: () => {} });
        if (signal.aborted) return null;
        return parseFloorPick(result.text, candidates);
      } catch (err) {
        console.warn(`Picking the next speaker with ${model} failed:`, err instanceof Error ? err.message : err);
      }
    }
    return undefined;
  };
}

// ---------- hiring through HR ----------

function checkHrTurns(value: HrTurn[]): HrTurn[] {
  if (!Array.isArray(value) || value.length === 0) throw new ApiError('Tell HR about the teammate you need.');
  if (value.length > LIMITS.hrTurns) {
    throw new ApiError('This hiring chat has grown too long. Start over with HR and sum up what you need.');
  }
  const turns: HrTurn[] = [];
  for (const entry of value) {
    if (entry.role !== 'user' && entry.role !== 'assistant') throw new ApiError('The hiring chat could not be read.');
    const content = text(entry.content, 'Message', LIMITS.message, false);
    if (content === '') continue;
    // Providers want the two sides to alternate, so join neighbours from the same side.
    const last = turns[turns.length - 1];
    if (last && last.role === entry.role) last.content += `\n\n${content}`;
    else turns.push({ role: entry.role, content });
  }
  if (turns[0]?.role === 'assistant') turns.shift();
  if (turns.length === 0 || turns[turns.length - 1].role !== 'user') throw new ApiError('Tell HR about the teammate you need.');
  return turns;
}

/**
 * Ask HR for its next message in the hiring chat, the same way the web
 * server's POST /api/hr/messages does, and report it through `onEvent`.
 * Rejects with an ApiError if the request cannot be made at all.
 */
export async function sendToHr(request: HrRequest, signal: AbortSignal, onEvent: (event: HrStreamEvent) => void): Promise<void> {
  const { turns, provider, model, officeName, bots } = await guard(async () => {
    const turns = checkHrTurns(request.turns);
    const provider = await db.getProviderSecret(request.providerId);
    if (!provider) throw new ApiError('HR needs an AI provider to think with. Pick one for HR.');
    const model = text(request.model, 'Model', LIMITS.model);
    const [office, settings] = [await db.loadOffice(), await db.getSettings()];
    return { turns, provider, model, officeName: settings.officeName, bots: office.bots };
  });
  try {
    const reader = readHrReply({
      onText: (delta) => onEvent({ type: 'delta', text: delta }),
      onCandidate: (candidate) => onEvent({ type: 'candidate', candidate }),
    });
    const result = await streamCompletion({
      provider,
      model,
      effort: 'medium',
      system: hrSystemPrompt(officeName, bots),
      turns,
      signal,
      onText: reader.push,
    });
    const reply = reader.end();
    if (reply.team) onEvent({ type: 'team', name: reply.team, brief: reply.brief });
    const lost = reply.broken && result.note !== 'stopped';
    onEvent({
      type: 'done',
      text: reply.text,
      closing: lost ? `${reply.closing}\n\n${HR_LOST_NOTE}`.trim() : reply.closing,
      note: result.note,
    });
  } catch (err) {
    console.warn('HR reply failed:', err instanceof Error ? err.message : err);
    onEvent({ type: 'error', message: describeError(err, provider.name) });
  }
}

import { Hono } from "hono";
import {
  EFFORTS,
  HR_CHAT_ID,
  LIMITS,
  type AppState,
  type Bot,
  type BotInput,
  type HrStreamEvent,
  type HrTurn,
  type Message,
  type ProviderKind,
  type RoomInput,
  type StreamEvent,
} from "../shared/types";
import { normalizeAvatar } from "../shared/avatar";
import { RECAP_SYSTEM, YOU, buildRecap, plainRecapSummary, plainText, recapTranscript } from "../shared/recap";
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
} from "./conversation";
import * as db from "./db";
import { HR_LOST_NOTE, hrSystemPrompt, parseResume, readHrReply } from "./hr";
import {
  describeError,
  listModels,
  streamCompletion,
  streamDemoReply,
  verifyProvider,
  type ChatTurn,
  type ReplyResult,
} from "./llm";
import { NO_DICTATION_PROVIDER, pickDictationProvider } from "../shared/speech";
import { transcribe } from "./speech";
import { FILE_LIMITS, PHONE_PROMPT, WRITING_PROMPT, normalizeFilePath } from "../shared/tools";

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", async (c, next) => {
  await db.ensureSchema(c.env.DB);
  await next();
  c.header("Cache-Control", "no-store");
});

/** Thrown when a request's contents are unusable; reported to the client as a 400. */
class InputError extends Error {}

app.onError((err, c) => {
  if (err instanceof InputError) return c.json({ error: err.message }, 400);
  console.error("Request failed:", err instanceof Error ? err.message : err);
  return c.json({ error: "The office server hit an unexpected error." }, 500);
});

// ---------- input checking ----------

function text(value: unknown, field: string, max: number, required = true): string {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return "";
    throw new InputError(`${field} is missing.`);
  }
  const trimmed = value.trim();
  if (required && trimmed === "") throw new InputError(`${field} cannot be empty.`);
  if (trimmed.length > max) throw new InputError(`${field} is too long (limit ${max} characters).`);
  return trimmed;
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new InputError("The request body was not valid JSON.");
  }
  if (typeof body !== "object" || body === null) throw new InputError("The request body was empty.");
  return body as Record<string, unknown>;
}

async function parseBotInput(database: D1Database, b: Record<string, unknown>): Promise<BotInput> {
  const effort = EFFORTS.find((e) => e.id === b.effort);
  if (!effort) throw new InputError("Pick one of the listed thinking levels.");

  let providerId: string | null = null;
  if (typeof b.providerId === "string" && b.providerId !== "") {
    if (!(await db.getProviderSecret(database, b.providerId))) throw new InputError("That AI provider no longer exists.");
    providerId = b.providerId;
  }
  const model = text(b.model, "Model", LIMITS.model, providerId !== null);

  const name = text(b.name, "Name", LIMITS.name);
  // An old-style look (a person or a cat) becomes a character; the name picks which.
  const parsedAvatar = normalizeAvatar(b.avatar, name);
  return {
    name,
    role: text(b.role, "Job title", LIMITS.role),
    personality: text(b.personality, "Personality", LIMITS.personality, false),
    avatar: parsedAvatar,
    providerId,
    model,
    effort: effort.id,
    resume: parseResume(b.resume),
  };
}

function parseHrTurns(value: unknown): HrTurn[] {
  if (!Array.isArray(value) || value.length === 0) throw new InputError("Tell HR who you are looking for.");
  if (value.length > LIMITS.hrTurns) {
    throw new InputError("This hiring chat has grown too long. Start over with HR and sum up what you need.");
  }
  const turns: HrTurn[] = [];
  for (const entry of value) {
    const raw = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    if (raw.role !== "user" && raw.role !== "assistant") throw new InputError("The hiring chat could not be read.");
    const content = text(raw.content, "Message", LIMITS.message, false);
    if (content === "") continue;
    // Providers want the two sides to alternate, so join neighbours from the same side.
    const last = turns[turns.length - 1];
    if (last && last.role === raw.role) last.content += `\n\n${content}`;
    else turns.push({ role: raw.role, content });
  }
  if (turns[0]?.role === "assistant") turns.shift();
  if (turns.length === 0 || turns[turns.length - 1].role !== "user") throw new InputError("Tell HR who you are looking for.");
  return turns;
}

async function parseRoomInput(database: D1Database, b: Record<string, unknown>): Promise<RoomInput> {
  const name = text(b.name, "Task force name", LIMITS.roomName);
  if (!Array.isArray(b.memberIds)) throw new InputError("Pick who is on the task force.");
  const wanted = [...new Set(b.memberIds.filter((id): id is string => typeof id === "string"))];
  const { bots } = await db.loadOffice(database);
  const memberIds = wanted.filter((id) => bots.some((bot) => bot.id === id));
  if (memberIds.length === 0) throw new InputError("Pick at least one teammate for the task force.");
  if (memberIds.length > LIMITS.roomMembers) {
    throw new InputError(`A task force has at most ${LIMITS.roomMembers} teammates.`);
  }
  return { name, memberIds };
}

function parseBaseUrl(kind: ProviderKind, value: unknown): string | null {
  if (kind === "anthropic") return null;
  const raw = text(value, "API address", 300);
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new InputError("The API address must be a full web address, such as https://api.deepseek.com");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new InputError("The API address must start with https://");
  }
  return raw.replace(/\/+$/, "");
}

function parseKind(value: unknown): ProviderKind {
  if (value === "anthropic" || value === "openai") return value;
  throw new InputError("Pick a kind of provider.");
}

// ---------- state & settings ----------

app.get("/api/state", async (c) => {
  const [settings, providers, office] = await Promise.all([
    db.getSettings(c.env.DB),
    db.listProviders(c.env.DB),
    db.loadOffice(c.env.DB),
  ]);
  return c.json<AppState>({ settings, providers, ...office });
});

app.put("/api/settings/office-name", async (c) => {
  const body = await readBody(c.req.raw);
  await db.saveOfficeName(c.env.DB, text(body.officeName, "Office name", LIMITS.officeName));
  return c.json(await db.getSettings(c.env.DB));
});

// ---------- providers ----------

app.post("/api/providers", async (c) => {
  const body = await readBody(c.req.raw);
  const kind = parseKind(body.kind);
  const secret = {
    kind,
    name: text(body.name, "Name", LIMITS.providerName),
    baseUrl: parseBaseUrl(kind, body.baseUrl),
    apiKey: text(body.apiKey, "API key", 400),
  };
  try {
    await verifyProvider({ id: "", ...secret });
  } catch (err) {
    return c.json({ error: describeError(err, secret.name) }, 400);
  }
  return c.json(await db.createProvider(c.env.DB, secret), 201);
});

app.put("/api/providers/:id", async (c) => {
  const existing = await db.getProviderSecret(c.env.DB, c.req.param("id"));
  if (!existing) return c.json({ error: "That provider no longer exists." }, 404);
  const body = await readBody(c.req.raw);
  const newKey = text(body.apiKey, "API key", 400, false);
  const updated = {
    ...existing,
    name: text(body.name, "Name", LIMITS.providerName),
    baseUrl: parseBaseUrl(existing.kind, body.baseUrl),
    apiKey: newKey || existing.apiKey,
  };
  try {
    await verifyProvider(updated);
  } catch (err) {
    return c.json({ error: describeError(err, updated.name) }, 400);
  }
  await db.updateProvider(c.env.DB, updated);
  return c.json((await db.listProviders(c.env.DB)).find((p) => p.id === updated.id));
});

app.delete("/api/providers/:id", async (c) => {
  await db.deleteProvider(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

app.get("/api/providers/:id/models", async (c) => {
  const provider = await db.getProviderSecret(c.env.DB, c.req.param("id"));
  if (!provider) return c.json({ error: "That provider no longer exists." }, 404);
  try {
    return c.json({ models: await listModels(provider) });
  } catch (err) {
    return c.json({ models: [], error: describeError(err, provider.name) });
  }
});

// ---------- bots ----------

app.post("/api/bots", async (c) => {
  const input = await parseBotInput(c.env.DB, await readBody(c.req.raw));
  return c.json(await db.createBot(c.env.DB, input), 201);
});

app.put("/api/bots/:id", async (c) => {
  const id = c.req.param("id");
  const input = await parseBotInput(c.env.DB, await readBody(c.req.raw));
  if (!(await db.getBot(c.env.DB, id))) return c.json({ error: "That teammate no longer exists." }, 404);
  await db.updateBot(c.env.DB, id, input);
  return c.json(await db.getBot(c.env.DB, id));
});

app.delete("/api/bots/:id", async (c) => {
  await db.deleteBot(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

// ---------- rooms ----------

app.post("/api/rooms", async (c) => {
  const input = await parseRoomInput(c.env.DB, await readBody(c.req.raw));
  return c.json(await db.createRoom(c.env.DB, input.name, input.memberIds), 201);
});

app.put("/api/rooms/:id", async (c) => {
  const id = c.req.param("id");
  if (!(await db.getRoom(c.env.DB, id))) return c.json({ error: "That task force no longer exists." }, 404);
  const input = await parseRoomInput(c.env.DB, await readBody(c.req.raw));
  await db.updateRoom(c.env.DB, id, input.name, input.memberIds);
  return c.json(await db.getRoom(c.env.DB, id));
});

app.delete("/api/rooms/:id", async (c) => {
  await db.deleteRoom(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

// ---------- dictation ----------

/**
 * Turn a recording into text. The body is multipart with the audio in
 * "audio" (16-bit PCM WAV, which every speech backend accepts). Uses the first
 * saved provider that can do speech to text.
 */
app.post("/api/transcribe", async (c) => {
  const picked = pickDictationProvider(await db.listProviders(c.env.DB));
  if (!picked) return c.json({ error: NO_DICTATION_PROVIDER }, 400);
  const provider = await db.getProviderSecret(c.env.DB, picked.provider.id);
  if (!provider) return c.json({ error: NO_DICTATION_PROVIDER }, 400);

  let audio: unknown;
  try {
    audio = (await c.req.raw.formData()).get("audio");
  } catch {
    throw new InputError("The recording did not arrive. Try again.");
  }
  if (!(audio instanceof Blob)) throw new InputError("The recording did not arrive. Try again.");
  try {
    const text = await transcribe(picked.backend, provider, audio, "dictation.wav");
    return c.json({ text });
  } catch (err) {
    return c.json({ error: describeError(err, provider.name) }, 502);
  }
});

// ---------- chats ----------
// A chat id is a bot's id (the one-to-one chat with that bot) or a room's id.

// ---------- the file workspace ----------

app.get("/api/files", async (c) => c.json({ files: await db.listFiles(c.env.DB) }));

app.get("/api/file", async (c) => {
  const file = await db.readFile(c.env.DB, filePath(c.req.query("path")));
  return file ? c.json({ file }) : c.json({ error: "That file no longer exists." }, 404);
});

app.put("/api/file", async (c) => {
  const body = await readBody(c.req.raw);
  const path = filePath(body.path);
  if (typeof body.content !== "string") throw new InputError("The file's content is missing.");
  if (body.content.length > FILE_LIMITS.content) throw new InputError(`A file can hold at most ${FILE_LIMITS.content} characters.`);
  await db.writeFile(c.env.DB, path, body.content, null);
  return c.json({ file: await db.readFile(c.env.DB, path) });
});

app.delete("/api/file", async (c) => {
  await db.deleteFile(c.env.DB, filePath(c.req.query("path")));
  return c.json({ ok: true });
});

function filePath(raw: unknown): string {
  try {
    return normalizeFilePath(raw);
  } catch (err) {
    throw new InputError(err instanceof Error ? err.message : "That is not a usable file path.");
  }
}

// A message sent while teammates are still working in this chat. The running
// reply reads it at its next step; nothing streams back from here.
app.post("/api/chats/:id/steer", async (c) => {
  const chatId = c.req.param("id");
  const body = await readBody(c.req.raw);
  const content = text(body.content, "Message", LIMITS.message);
  const office = await db.loadOffice(c.env.DB);
  if (!office.bots.some((bot) => bot.id === chatId) && !office.rooms.some((room) => room.id === chatId)) {
    return c.json({ error: "That chat no longer exists." }, 404);
  }
  const message: Message = { id: crypto.randomUUID(), chatId, sender: "user", authorId: null, content, note: null, createdAt: Date.now() };
  await db.insertMessage(c.env.DB, message);
  return c.json({ message });
});

app.get("/api/chats/:id/messages", async (c) => {
  return c.json(await db.listMessages(c.env.DB, c.req.param("id")));
});

/**
 * The "while you were away" paragraph for a task force's Recap: a short
 * summary of everything since the user's last message, written by a quick,
 * low-effort call to the first teammate with a provider (Claude Haiku when
 * that is Claude). Falls back to a plain count when nobody has a provider or
 * the call fails. Nothing is saved; the client keeps the answer per message.
 */
app.post("/api/rooms/:id/recap", async (c) => {
  const database = c.env.DB;
  const room = await db.getRoom(database, c.req.param("id"));
  if (!room) throw new InputError("That task force no longer exists.");
  const [messages, office] = await Promise.all([db.listMessages(database, room.id), db.loadOffice(database)]);
  const members = room.memberIds.map((id) => office.bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => !!bot);
  const recap = buildRecap(messages, members, office.bots);
  const recent = recap.rounds.slice(-Math.max(1, recap.recentRounds));
  const fallback = { summary: plainRecapSummary(recent, office.bots), ai: false, lastMessageId: recap.lastMessageId };
  if (!recent.some((r) => r.events.some((e) => e.from !== YOU))) return c.json(fallback);

  const chair = members.find((bot) => bot.providerId !== null);
  const provider = chair?.providerId ? await db.getProviderSecret(database, chair.providerId) : null;
  if (!chair || !provider) return c.json(fallback);
  const models = provider.kind === "anthropic" && chair.model !== FLOOR_CLAUDE_MODEL ? [FLOOR_CLAUDE_MODEL, chair.model] : [chair.model];
  const transcript = recapTranscript(recent, messages, office.bots);
  for (const model of models) {
    try {
      const result = await streamCompletion({
        provider,
        model,
        effort: "low",
        system: RECAP_SYSTEM,
        turns: [{ role: "user", content: `The chat while the user was away:\n\n${transcript}\n\nWrite the summary now.` }],
        signal: c.req.raw.signal,
        onText: () => {},
      });
      const summary = plainText(result.text).trim();
      if (summary) return c.json({ summary, ai: true, lastMessageId: recap.lastMessageId });
    } catch (err) {
      console.error(`Writing the recap with ${model} failed:`, err instanceof Error ? err.message : err);
    }
  }
  return c.json(fallback);
});

app.delete("/api/chats/:id/messages", async (c) => {
  await db.clearMessages(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

/**
 * Send a message to a chat, or (in a room, with `continue: true`) ask the
 * team to keep talking without a new message from the user. With
 * `from: "hr"` the message is HR's brief to a newly hired team: it is saved
 * as HR's, and the teammate best placed to start the work answers it.
 *
 * The response is newline-delimited JSON, one StreamEvent per line. In a room
 * the bots answer one after another inside this single response, each seeing
 * what the ones before it said. If the client disconnects (the Stop button,
 * or a closed tab) the current reply is cancelled, whatever text had arrived
 * is kept, and the remaining bots do not speak.
 */
app.post("/api/chats/:id/messages", async (c) => {
  const database = c.env.DB;
  const chatId = c.req.param("id");
  const body = await readBody(c.req.raw);
  const continuing = body.continue === true;
  const kickoff = !continuing && body.from === HR_CHAT_ID;
  // The web app says so when it is open on a narrow (phone) screen.
  const onPhone = body.compact === true;
  const content = continuing ? null : text(body.content, "Message", LIMITS.message);

  const [office, settings, earlier] = await Promise.all([
    db.loadOffice(database),
    db.getSettings(database),
    db.listMessages(database, chatId),
  ]);
  const botsById = new Map(office.bots.map((bot) => [bot.id, bot]));
  const dmBot = botsById.get(chatId) ?? null;
  const room = dmBot ? null : (office.rooms.find((r) => r.id === chatId) ?? null);
  if (!dmBot && !room) return c.json({ error: "That chat no longer exists." }, 404);

  const members = room ? room.memberIds.map((id) => botsById.get(id)).filter((bot): bot is Bot => bot !== undefined) : [];
  if (dmBot) {
    if (continuing) throw new InputError("Only a task force can keep a discussion going.");
    if (kickoff) throw new InputError("HR briefs a task force, not one teammate.");
  } else {
    if (members.length === 0) throw new InputError("This task force has no teammates on it. Add some first.");
    if (continuing && earlier.length === 0) throw new InputError("There is nothing to discuss yet. Send a message first.");
  }

  let userMessage: Message | null = null;
  if (content !== null) {
    userMessage = kickoff
      ? { id: crypto.randomUUID(), chatId, sender: "bot", authorId: HR_CHAT_ID, content, note: null, createdAt: Date.now() }
      : { id: crypto.randomUUID(), chatId, sender: "user", authorId: null, content, note: null, createdAt: Date.now() };
    await db.insertMessage(database, userMessage);
  }
  const history: Message[] = userMessage ? [...earlier, userMessage] : [...earlier];

  const abort = new AbortController();
  const encoder = new TextEncoder();
  let open = true;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: StreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false;
        }
      };

      const work = (async () => {
        send({ type: "start", userMessage });

        // Messages the user sends while the teammates work (steering) are saved
        // by POST /api/chats/:id/steer. Each is picked up once: between a
        // teammate's tool steps, or before the next speaker is chosen.
        const seen = new Set(history.map((m) => m.id));
        const takeSteering = async (): Promise<Message[]> => {
          const fresh = (await db.listMessages(database, chatId)).filter((m) => m.sender === "user" && !seen.has(m.id));
          for (const m of fresh) {
            seen.add(m.id);
            history.push(m);
          }
          return fresh;
        };

        // In a one-to-one chat the bot answers once. In a room the floor
        // decides who speaks, one after another, until nobody has more to add.
        let floor = room
          ? new Floor(members, content, await floorAsker(database, members, history, botsById, settings.officeName, { continuing, kickoff }, abort.signal))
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
              floor = new Floor(members, latest, await floorAsker(database, members, history, botsById, settings.officeName, { continuing: false, kickoff: false }, abort.signal));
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

        for (let bot = await nextSpeaker(); bot && !abort.signal.aborted; bot = await nextSpeaker()) {
          const messageId = crypto.randomUUID();
          send({ type: "turn", authorId: bot.id, messageId });

          const sendText = (delta: string) => send({ type: "delta", text: delta });
          const onText = room ? holdBackPass(sendText) : sendText;
          const provider = bot.providerId ? await db.getProviderSecret(database, bot.providerId) : null;

          let result: ReplyResult;
          try {
            result = provider
              ? await streamCompletion({
                  provider,
                  model: bot.model,
                  effort: bot.effort,
                  system:
                    (room ? roomSystemPrompt(bot, room, members, settings.officeName) : dmSystemPrompt(bot, settings.officeName)) +
                    `\n\n${WRITING_PROMPT}` +
                    (onPhone ? `\n\n${PHONE_PROMPT}` : ""),
                  turns: room ? roomTurns(history, bot, botsById, continuing ? CONTINUE_NUDGE : briefing ? KICKOFF_NUDGE : null) : dmTurns(history),
                  signal: abort.signal,
                  onText,
                  // Wrapped: Workers refuse a fetch called with another object as `this`.
                  tools: { files: db.fileStore(database), authorId: bot.id, fetch: (url, init) => fetch(url, init), signal: abort.signal },
                  onActivity: (label) => send({ type: "activity", label }),
                  steer: async () => (await takeSteering()).map((m) => m.content),
                })
              : await streamDemoReply({ line: demoLine(bot, room !== null), signal: abort.signal, onText });
          } catch (err) {
            console.error("Reply failed:", err instanceof Error ? err.message : err);
            send({ type: "turn-error", authorId: bot.id, message: describeError(err, provider?.name ?? "The provider") });
            floor?.record(bot, null);
            continue;
          }

          // A reply stopped before any text arrived leaves nothing worth saving.
          if (result.text === "" && result.note === "stopped") break;
          if (room && isPass(result.text)) {
            send({ type: "pass", authorId: bot.id });
            floor?.record(bot, null);
            continue;
          }

          const message: Message = {
            id: messageId,
            chatId,
            sender: "bot",
            authorId: bot.id,
            content: result.text,
            note: result.note,
            createdAt: Date.now(),
          };
          await db.insertMessage(database, message);
          history.push(message);
          floor?.record(bot, message.content);
          send({ type: "message", message });
        }

        send({ type: "done" });
      })()
        .catch((err) => {
          console.error("Chat failed:", err instanceof Error ? err.message : err);
          send({ type: "error", message: "The office server hit an unexpected error." });
        })
        .finally(() => {
          if (open) {
            open = false;
            try {
              controller.close();
            } catch {
              // The client already went away.
            }
          }
        });

      // Keep the server alive until the replies are saved, even if the client leaves.
      c.executionCtx.waitUntil(work);
    },
    cancel() {
      open = false;
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
});

/**
 * The quick model call that picks who speaks next in a room. It runs on the
 * provider of the first seated teammate who has one: on Claude it uses a fast,
 * cheap model and falls back to that teammate's own model; elsewhere it uses
 * that teammate's model. Null when nobody in the room has a provider (demo
 * mode), in which case teammates go in seat order.
 */
async function floorAsker(
  database: D1Database,
  members: Bot[],
  history: Message[],
  botsById: Map<string, Bot>,
  officeName: string,
  mode: { continuing: boolean; kickoff: boolean },
  signal: AbortSignal,
): Promise<AskFloor | null> {
  const chair = members.find((bot) => bot.providerId !== null);
  const provider = chair?.providerId ? await db.getProviderSecret(database, chair.providerId) : null;
  if (!chair || !provider) return null;
  const models = provider.kind === "anthropic" && chair.model !== FLOOR_CLAUDE_MODEL ? [FLOOR_CLAUDE_MODEL, chair.model] : [chair.model];
  const system = floorSystemPrompt(members, officeName);

  return async (candidates, mustPick) => {
    const turns: ChatTurn[] = floorTurns(history, botsById, candidates, { mustPick, ...mode });
    for (const model of models) {
      if (signal.aborted) return null;
      try {
        const result = await streamCompletion({ provider, model, effort: "low", system, turns, signal, onText: () => {} });
        if (signal.aborted) return null;
        return parseFloorPick(result.text, candidates);
      } catch (err) {
        console.error(`Picking the next speaker with ${model} failed:`, err instanceof Error ? err.message : err);
      }
    }
    return undefined;
  };
}

// ---------- hiring through HR ----------

/**
 * Send the hiring chat to HR and stream its next message back as
 * newline-delimited JSON, one HrStreamEvent per line. The chat itself is kept
 * by the client, so each request carries all of it. Each candidate in HR's
 * reply arrives as its own event, as soon as HR has written it. Nothing is saved
 * and nobody is hired here: the client hires through POST /api/bots once the
 * user confirms.
 */
app.post("/api/hr/messages", async (c) => {
  const database = c.env.DB;
  const body = await readBody(c.req.raw);
  const turns = parseHrTurns(body.turns);
  const provider = typeof body.providerId === "string" ? await db.getProviderSecret(database, body.providerId) : null;
  if (!provider) throw new InputError("HR needs an AI provider to think with. Pick one for HR.");
  const model = text(body.model, "Model", LIMITS.model);
  const [office, settings] = await Promise.all([db.loadOffice(database), db.getSettings(database)]);

  const abort = new AbortController();
  const encoder = new TextEncoder();
  let open = true;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: HrStreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          open = false;
        }
      };

      const work = (async () => {
        try {
          const reader = readHrReply({
            onText: (delta) => send({ type: "delta", text: delta }),
            onCandidate: (candidate) => send({ type: "candidate", candidate }),
          });
          const result = await streamCompletion({
            provider,
            model,
            effort: "medium",
            system: hrSystemPrompt(settings.officeName, office.bots),
            turns,
            signal: abort.signal,
            onText: reader.push,
          });
          const reply = reader.end();
          if (reply.team) send({ type: "team", name: reply.team, brief: reply.brief });
          const lost = reply.broken && result.note !== "stopped";
          send({
            type: "done",
            text: reply.text,
            closing: lost ? `${reply.closing}\n\n${HR_LOST_NOTE}`.trim() : reply.closing,
            note: result.note,
          });
        } catch (err) {
          console.error("HR reply failed:", err instanceof Error ? err.message : err);
          send({ type: "error", message: describeError(err, provider.name) });
        }
      })().finally(() => {
        if (open) {
          open = false;
          try {
            controller.close();
          } catch {
            // The client already went away.
          }
        }
      });
      c.executionCtx.waitUntil(work);
    },
    cancel() {
      open = false;
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
});

app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

export default app;

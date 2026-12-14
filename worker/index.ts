import { Hono } from "hono";
import {
  EFFORTS,
  LIMITS,
  type AppState,
  type AvatarConfig,
  type Bot,
  type BotInput,
  type HrStreamEvent,
  type HrTurn,
  type Message,
  type ProviderKind,
  type RoomInput,
  type StreamEvent,
} from "../shared/types";
import {
  CONTINUE_NUDGE,
  demoLine,
  dmSystemPrompt,
  dmTurns,
  holdBackPass,
  isPass,
  pickResponders,
  roomSystemPrompt,
  roomTurns,
} from "./conversation";
import * as db from "./db";
import { hideCandidate, hrSystemPrompt, parseResume, splitReply } from "./hr";
import { describeError, listModels, streamCompletion, streamDemoReply, verifyProvider, type ReplyResult } from "./llm";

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

function avatarPart(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 100 ? value : 0;
}

async function parseBotInput(database: D1Database, b: Record<string, unknown>): Promise<BotInput> {
  const avatar = (typeof b.avatar === "object" && b.avatar !== null ? b.avatar : {}) as Record<string, unknown>;
  const effort = EFFORTS.find((e) => e.id === b.effort);
  if (!effort) throw new InputError("Pick one of the listed thinking levels.");

  let providerId: string | null = null;
  if (typeof b.providerId === "string" && b.providerId !== "") {
    if (!(await db.getProviderSecret(database, b.providerId))) throw new InputError("That AI provider no longer exists.");
    providerId = b.providerId;
  }
  const model = text(b.model, "Model", LIMITS.model, providerId !== null);

  const parsedAvatar: AvatarConfig = {
    skin: avatarPart(avatar.skin),
    hairStyle: avatarPart(avatar.hairStyle),
    hairColor: avatarPart(avatar.hairColor),
    shirt: avatarPart(avatar.shirt),
    accessory: avatarPart(avatar.accessory),
  };
  return {
    name: text(b.name, "Name", LIMITS.name),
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
  const name = text(b.name, "Room name", LIMITS.roomName);
  if (!Array.isArray(b.memberIds)) throw new InputError("Pick who is in the room.");
  const wanted = [...new Set(b.memberIds.filter((id): id is string => typeof id === "string"))];
  const { bots } = await db.loadOffice(database);
  const memberIds = wanted.filter((id) => bots.some((bot) => bot.id === id));
  if (memberIds.length === 0) throw new InputError("Pick at least one teammate for the room.");
  if (memberIds.length > LIMITS.roomMembers) {
    throw new InputError(`A room seats at most ${LIMITS.roomMembers} teammates.`);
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
  if (!(await db.getRoom(c.env.DB, id))) return c.json({ error: "That room no longer exists." }, 404);
  const input = await parseRoomInput(c.env.DB, await readBody(c.req.raw));
  await db.updateRoom(c.env.DB, id, input.name, input.memberIds);
  return c.json(await db.getRoom(c.env.DB, id));
});

app.delete("/api/rooms/:id", async (c) => {
  await db.deleteRoom(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

// ---------- chats ----------
// A chat id is a bot's id (the one-to-one chat with that bot) or a room's id.

app.get("/api/chats/:id/messages", async (c) => {
  return c.json(await db.listMessages(c.env.DB, c.req.param("id")));
});

app.delete("/api/chats/:id/messages", async (c) => {
  await db.clearMessages(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

/**
 * Send a message to a chat, or (in a room, with `continue: true`) ask the
 * team to keep talking without a new message from the user.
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
  let responders: Bot[];
  if (dmBot) {
    if (continuing) throw new InputError("Only a room can keep a discussion going.");
    responders = [dmBot];
  } else {
    if (members.length === 0) throw new InputError("This room has no teammates in it. Add some first.");
    if (continuing && earlier.length === 0) throw new InputError("There is nothing to discuss yet. Send a message first.");
    responders = content === null ? members : pickResponders(members, content);
  }

  let userMessage: Message | null = null;
  if (content !== null) {
    userMessage = { id: crypto.randomUUID(), chatId, sender: "user", authorId: null, content, note: null, createdAt: Date.now() };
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

        for (const bot of responders) {
          if (abort.signal.aborted) break;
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
                  system: room
                    ? roomSystemPrompt(bot, room, members, settings.officeName)
                    : dmSystemPrompt(bot, settings.officeName),
                  turns: room ? roomTurns(history, bot, botsById, continuing ? CONTINUE_NUDGE : null) : dmTurns(history),
                  signal: abort.signal,
                  onText,
                })
              : await streamDemoReply({ line: demoLine(bot, room !== null), signal: abort.signal, onText });
          } catch (err) {
            console.error("Reply failed:", err instanceof Error ? err.message : err);
            send({ type: "turn-error", authorId: bot.id, message: describeError(err, provider?.name ?? "The provider") });
            continue;
          }

          if (room && isPass(result.text)) {
            send({ type: "pass", authorId: bot.id });
            continue;
          }
          // A reply stopped before any text arrived leaves nothing worth saving.
          if (result.text === "" && result.note === "stopped") break;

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

// ---------- hiring through HR ----------

/**
 * Send the hiring chat to HR and stream its next message back as
 * newline-delimited JSON, one HrStreamEvent per line. The chat itself is kept
 * by the client, so each request carries all of it. When HR's reply ends with
 * a candidate, that arrives as its own event after the text. Nothing is saved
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
          const result = await streamCompletion({
            provider,
            model,
            effort: "medium",
            system: hrSystemPrompt(settings.officeName, office.bots),
            turns,
            signal: abort.signal,
            onText: hideCandidate((delta) => send({ type: "delta", text: delta })),
          });
          const reply = splitReply(result.text);
          if (reply.candidate) send({ type: "candidate", candidate: reply.candidate });
          const lost = reply.broken && result.note !== "stopped";
          send({
            type: "done",
            text: lost ? `${reply.text}\n\n(The profile did not come through in one piece. Ask me to write it up again.)`.trim() : reply.text,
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

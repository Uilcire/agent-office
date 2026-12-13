import Anthropic from "@anthropic-ai/sdk";
import { Hono } from "hono";
import {
  LIMITS,
  MODELS,
  EFFORTS,
  type AppState,
  type AvatarConfig,
  type BotInput,
  type Message,
  type StreamEvent,
} from "../shared/types";
import * as db from "./db";
import { describeApiError, streamDemoReply, streamReply, verifyApiKey, type ReplyResult } from "./chat";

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
  if (typeof value !== "string") throw new InputError(`${field} is missing.`);
  const trimmed = value.trim();
  if (required && trimmed === "") throw new InputError(`${field} cannot be empty.`);
  if (trimmed.length > max) throw new InputError(`${field} is too long (limit ${max} characters).`);
  return trimmed;
}

function avatarPart(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < 100 ? value : 0;
}

function parseBotInput(body: unknown): BotInput {
  if (typeof body !== "object" || body === null) throw new InputError("Bot details are missing.");
  const b = body as Record<string, unknown>;
  const avatar = (typeof b.avatar === "object" && b.avatar !== null ? b.avatar : {}) as Record<string, unknown>;
  const model = MODELS.find((m) => m.id === b.model);
  const effort = EFFORTS.find((e) => e.id === b.effort);
  if (!model) throw new InputError("Pick one of the listed models.");
  if (!effort) throw new InputError("Pick one of the listed thinking levels.");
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
    model: model.id,
    effort: effort.id,
  };
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new InputError("The request body was not valid JSON.");
  }
}

// ---------- state & settings ----------

app.get("/api/state", async (c) => {
  const [settings, bots] = await Promise.all([db.getSettings(c.env.DB), db.listBots(c.env.DB)]);
  return c.json<AppState>({ settings, bots });
});

app.put("/api/settings/office-name", async (c) => {
  const body = (await readJson(c.req.raw)) as Record<string, unknown>;
  await db.saveOfficeName(c.env.DB, text(body?.officeName, "Office name", LIMITS.officeName));
  return c.json(await db.getSettings(c.env.DB));
});

app.put("/api/settings/api-key", async (c) => {
  const body = (await readJson(c.req.raw)) as Record<string, unknown>;
  const apiKey = text(body?.apiKey, "API key", 400);
  try {
    await verifyApiKey(apiKey);
  } catch (err) {
    const rejected = err instanceof Anthropic.AuthenticationError;
    return c.json(
      { error: rejected ? "Anthropic rejected this key. Check that you copied all of it." : describeApiError(err) },
      400,
    );
  }
  await db.saveApiKey(c.env.DB, apiKey);
  return c.json(await db.getSettings(c.env.DB));
});

app.delete("/api/settings/api-key", async (c) => {
  await db.deleteApiKey(c.env.DB);
  return c.json(await db.getSettings(c.env.DB));
});

// ---------- bots ----------

app.post("/api/bots", async (c) => {
  const input = parseBotInput(await readJson(c.req.raw));
  return c.json(await db.createBot(c.env.DB, input), 201);
});

app.put("/api/bots/:id", async (c) => {
  const id = c.req.param("id");
  const input = parseBotInput(await readJson(c.req.raw));
  if (!(await db.getBot(c.env.DB, id))) return c.json({ error: "That teammate no longer exists." }, 404);
  await db.updateBot(c.env.DB, id, input);
  return c.json(await db.getBot(c.env.DB, id));
});

app.delete("/api/bots/:id", async (c) => {
  await db.deleteBot(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

// ---------- messages ----------

app.get("/api/bots/:id/messages", async (c) => {
  return c.json(await db.listMessages(c.env.DB, c.req.param("id")));
});

app.delete("/api/bots/:id/messages", async (c) => {
  await db.clearMessages(c.env.DB, c.req.param("id"));
  return c.json({ ok: true });
});

/**
 * Send a message to a bot. The response is newline-delimited JSON, one
 * StreamEvent per line, so the reply appears word by word. If the client
 * disconnects (the Stop button, or a closed tab) the request to Claude is
 * cancelled and whatever text had arrived is kept.
 */
app.post("/api/bots/:id/messages", async (c) => {
  const database = c.env.DB;
  const body = (await readJson(c.req.raw)) as Record<string, unknown>;
  const content = text(body?.content, "Message", LIMITS.message);
  const bot = await db.getBot(database, c.req.param("id"));
  if (!bot) return c.json({ error: "That teammate no longer exists." }, 404);

  const [apiKey, settings, earlier] = await Promise.all([
    db.getApiKey(database),
    db.getSettings(database),
    db.listMessages(database, bot.id),
  ]);

  const userMessage: Message = {
    id: crypto.randomUUID(),
    botId: bot.id,
    sender: "user",
    content,
    note: null,
    createdAt: Date.now(),
  };
  await db.insertMessage(database, userMessage);
  const botMessageId = crypto.randomUUID();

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
        send({ type: "start", userMessage, botMessageId });
        const onText = (delta: string) => send({ type: "delta", text: delta });
        let result: ReplyResult;
        try {
          result = apiKey
            ? await streamReply({
                apiKey,
                bot,
                officeName: settings.officeName,
                history: [...earlier, userMessage],
                signal: abort.signal,
                onText,
              })
            : await streamDemoReply({ bot, signal: abort.signal, onText });
        } catch (err) {
          console.error("Reply failed:", err instanceof Error ? err.message : err);
          send({ type: "error", message: describeApiError(err) });
          return;
        }
        // A reply stopped before any text arrived leaves nothing worth saving.
        if (result.text === "" && result.note === "stopped") return;
        const message: Message = {
          id: botMessageId,
          botId: bot.id,
          sender: "bot",
          content: result.text,
          note: result.note,
          createdAt: Date.now(),
        };
        await db.insertMessage(database, message);
        send({ type: "done", message });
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

      // Keep the server alive until the reply is saved, even if the client leaves.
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

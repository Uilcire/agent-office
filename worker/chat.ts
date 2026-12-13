import Anthropic from "@anthropic-ai/sdk";
import type { Bot, Message } from "../shared/types";

export interface ReplyResult {
  text: string;
  note: Message["note"];
}

/** The standing instructions that make a bot behave as its character. */
export function buildSystemPrompt(bot: Bot, officeName: string): string {
  const personality = bot.personality.trim() || "No particular personality was given; be a friendly, capable colleague.";
  return [
    `You are ${bot.name}, the ${bot.role} at "${officeName}", a small virtual office where one person (the user) works alongside AI teammates. Each teammate has their own desk, job and personality, and the user talks to them one at a time in a chat app, the way they would message a colleague.`,
    `Your personality and how you work, as the user described it when they hired you:\n${personality}`,
    `Stay in character as ${bot.name} for the whole conversation, and bring real substance to the job in your title. Because this is a chat, write the way a colleague would in a messaging app: conversational, and as short as the question allows. Save longer, structured answers for requests that need them.`,
  ].join("\n\n");
}

/** Turn an SDK error into one sentence the user can act on. */
export function describeApiError(err: unknown): string {
  if (err instanceof Anthropic.AuthenticationError) {
    return "Anthropic rejected the API key. Check it in Settings.";
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return "This API key is not allowed to use that model. Pick another model for this teammate, or check the key's permissions.";
  }
  if (err instanceof Anthropic.NotFoundError) {
    return "Anthropic could not find that model for this API key. Pick another model for this teammate.";
  }
  if (err instanceof Anthropic.RateLimitError) {
    return "The API key hit its rate limit. Wait a moment and try again.";
  }
  if (err instanceof Anthropic.BadRequestError) {
    return `Anthropic could not process the request: ${err.message}`;
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return "Could not reach Anthropic. Check the internet connection and try again.";
  }
  if (err instanceof Anthropic.APIError) {
    return `Anthropic returned an error (${err.status ?? "unknown status"}). Try again in a moment.`;
  }
  return "Something went wrong while getting the reply. Try again.";
}

/** Check that a key works before saving it. Throws an SDK error if it does not. */
export async function verifyApiKey(apiKey: string): Promise<void> {
  const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 15_000 });
  await client.models.list({ limit: 1 });
}

/**
 * Ask Claude for the bot's next message and stream the text out through
 * `onText`. Resolves with whatever text was produced, including a partial
 * reply when `signal` aborts the request. Throws SDK errors otherwise.
 */
export async function streamReply(opts: {
  apiKey: string;
  bot: Bot;
  officeName: string;
  history: Message[];
  signal: AbortSignal;
  onText: (delta: string) => void;
}): Promise<ReplyResult> {
  const client = new Anthropic({ apiKey: opts.apiKey });

  // Messages with no text (a reply stopped before its first word) are skipped;
  // the API accepts the consecutive user turns that this can leave behind.
  const messages: Anthropic.Beta.BetaMessageParam[] = opts.history
    .filter((m) => m.content.trim() !== "")
    .map((m) => ({ role: m.sender === "user" ? "user" : "assistant", content: m.content }));

  let text = "";
  try {
    const stream = client.beta.messages.stream(
      {
        model: opts.bot.model,
        max_tokens: 64000,
        system: buildSystemPrompt(opts.bot, opts.officeName),
        messages,
        output_config: { effort: opts.bot.effort },
        // Reuses the unchanged start of a long conversation at a lower price.
        cache_control: { type: "ephemeral" },
        // If the chosen model declines a request for policy reasons, let the
        // API retry it on that model's default substitute within the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      },
      { signal: opts.signal },
    );
    stream.on("text", (delta) => {
      text += delta;
      opts.onText(delta);
    });
    const final = await stream.finalMessage();

    if (final.stop_reason === "refusal") return { text, note: "refused" };
    if (final.stop_reason === "max_tokens") return { text, note: "truncated" };
    return { text, note: null };
  } catch (err) {
    if (opts.signal.aborted || err instanceof Anthropic.APIUserAbortError) {
      return { text, note: "stopped" };
    }
    throw err;
  }
}

/** Without an API key, bots answer with a canned line so the office can still be tried out. */
export async function streamDemoReply(opts: {
  bot: Bot;
  signal: AbortSignal;
  onText: (delta: string) => void;
}): Promise<ReplyResult> {
  const full =
    `Hi, I'm ${opts.bot.name}, your ${opts.bot.role}. ` +
    `The office has no API key yet, so this is a canned demo reply and I can't actually read your message. ` +
    `Add an Anthropic API key in **Settings** and I'll start answering for real.`;
  let text = "";
  for (const word of full.split(/(?<= )/)) {
    if (opts.signal.aborted) return { text, note: "stopped" };
    await new Promise((resolve) => setTimeout(resolve, 35));
    text += word;
    opts.onText(word);
  }
  return { text, note: "demo" };
}

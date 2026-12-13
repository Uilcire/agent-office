// Talking to model providers. Claude goes through Anthropic's SDK; every
// other provider goes through the OpenAI-style chat API that they share.

import Anthropic from "@anthropic-ai/sdk";
import type { Effort, Message } from "../shared/types";
import type { ProviderSecret } from "./db";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ReplyResult {
  text: string;
  note: Message["note"];
}

/** A failure with a message that is safe and useful to show the user. */
export class ProviderError extends Error {}

/** Turn any failure from a provider call into one sentence the user can act on. */
export function describeError(err: unknown, providerName: string): string {
  if (err instanceof ProviderError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) {
    return `${providerName} rejected the API key. Check it in Settings.`;
  }
  if (err instanceof Anthropic.PermissionDeniedError) {
    return `This ${providerName} key is not allowed to use that model. Pick another model for this teammate.`;
  }
  if (err instanceof Anthropic.NotFoundError) {
    return `${providerName} does not know that model. Pick another model for this teammate.`;
  }
  if (err instanceof Anthropic.RateLimitError) {
    return `The ${providerName} key hit its rate limit. Wait a moment and try again.`;
  }
  if (err instanceof Anthropic.BadRequestError) {
    return `${providerName} could not process the request: ${err.message}`;
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return `Could not reach ${providerName}. Check the internet connection and try again.`;
  }
  if (err instanceof Anthropic.APIError) {
    return `${providerName} returned an error (${err.status ?? "unknown status"}). Try again in a moment.`;
  }
  return "Something went wrong while getting the reply. Try again.";
}

function openAiUrl(provider: ProviderSecret, path: string): string {
  return `${(provider.baseUrl ?? "").replace(/\/+$/, "")}${path}`;
}

/** Read the error text out of an OpenAI-style error response, whatever shape it has. */
async function openAiFailure(response: Response, provider: ProviderSecret): Promise<ProviderError> {
  let detail = "";
  try {
    const body = (await response.json()) as { error?: { message?: string } | string; message?: string };
    detail = (typeof body.error === "string" ? body.error : body.error?.message) ?? body.message ?? "";
  } catch {
    // No readable body.
  }
  const name = provider.name;
  if (response.status === 401 || response.status === 403) {
    return new ProviderError(`${name} rejected the API key. Check it in Settings.`);
  }
  if (response.status === 404) {
    return new ProviderError(
      `${name} did not recognise the request${detail ? `: ${detail}` : ""}. Check this teammate's model and the provider's address.`,
    );
  }
  if (response.status === 402) {
    return new ProviderError(`${name} says the account is out of credit${detail ? `: ${detail}` : "."}`);
  }
  if (response.status === 429) {
    return new ProviderError(`${name} is rate limiting this key${detail ? `: ${detail}` : ". Wait a moment and try again."}`);
  }
  return new ProviderError(`${name} returned an error (${response.status})${detail ? `: ${detail}` : "."}`);
}

async function openAiFetch(provider: ProviderSecret, path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(openAiUrl(provider, path), {
      ...init,
      headers: { Authorization: `Bearer ${provider.apiKey}`, "Content-Type": "application/json", ...init.headers },
    });
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new ProviderError(`Could not reach ${provider.name} at ${provider.baseUrl}. Check the address.`);
  }
}

/**
 * Check that a provider's key works before saving it. Throws if the key is
 * rejected or the address cannot be reached.
 */
export async function verifyProvider(provider: ProviderSecret): Promise<void> {
  if (provider.kind === "anthropic") {
    const client = new Anthropic({ apiKey: provider.apiKey, maxRetries: 0, timeout: 15_000 });
    await client.models.list({ limit: 1 });
    return;
  }
  const response = await openAiFetch(provider, "/models", { method: "GET", signal: AbortSignal.timeout(15_000) });
  // Some providers have no model list. That is fine: only a rejected key or a
  // server error counts as a failed check.
  if (response.ok || response.status === 404 || response.status === 405) return;
  throw await openAiFailure(response, provider);
}

/** Model ids the provider offers, or an empty list if it does not publish one. */
export async function listModels(provider: ProviderSecret): Promise<string[]> {
  if (provider.kind === "anthropic") {
    const client = new Anthropic({ apiKey: provider.apiKey, maxRetries: 0, timeout: 15_000 });
    const ids: string[] = [];
    for await (const model of client.models.list({ limit: 100 })) ids.push(model.id);
    return ids;
  }
  const response = await openAiFetch(provider, "/models", { method: "GET", signal: AbortSignal.timeout(15_000) });
  if (!response.ok) return [];
  const body = (await response.json()) as { data?: { id?: unknown }[] };
  const ids = (body.data ?? []).map((m) => m.id).filter((id): id is string => typeof id === "string");
  return ids.sort((a, b) => a.localeCompare(b));
}

interface CompletionOptions {
  provider: ProviderSecret;
  model: string;
  effort: Effort;
  system: string;
  turns: ChatTurn[];
  signal: AbortSignal;
  onText: (delta: string) => void;
}

async function streamAnthropic(opts: CompletionOptions): Promise<ReplyResult> {
  const client = new Anthropic({ apiKey: opts.provider.apiKey });
  let text = "";
  try {
    const stream = client.beta.messages.stream(
      {
        model: opts.model,
        max_tokens: 64000,
        system: opts.system,
        messages: opts.turns,
        output_config: { effort: opts.effort },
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
    if (opts.signal.aborted || err instanceof Anthropic.APIUserAbortError) return { text, note: "stopped" };
    throw err;
  }
}

async function streamOpenAi(opts: CompletionOptions): Promise<ReplyResult> {
  let text = "";
  let note: Message["note"] = null;
  try {
    const response = await openAiFetch(opts.provider, "/chat/completions", {
      method: "POST",
      signal: opts.signal,
      body: JSON.stringify({
        model: opts.model,
        stream: true,
        messages: [{ role: "system", content: opts.system }, ...opts.turns],
      }),
    });
    if (!response.ok) throw await openAiFailure(response, opts.provider);
    if (!response.body) throw new ProviderError(`${opts.provider.name} sent an empty response.`);

    // The reply arrives as server-sent events: lines of `data: {json}`, ending with `data: [DONE]`.
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffered = "";
    let finished = false;
    while (!finished) {
      const { done, value } = await reader.read();
      if (done) break;
      buffered += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffered.indexOf("\n")) !== -1) {
        const line = buffered.slice(0, newline).trim();
        buffered = buffered.slice(newline + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") {
          finished = true;
          break;
        }
        let chunk: {
          choices?: { delta?: { content?: unknown }; finish_reason?: string | null }[];
          error?: { message?: string };
        };
        try {
          chunk = JSON.parse(data);
        } catch {
          continue;
        }
        if (chunk.error) throw new ProviderError(`${opts.provider.name} reported an error: ${chunk.error.message ?? "unknown"}`);
        const choice = chunk.choices?.[0];
        const delta = choice?.delta?.content;
        if (typeof delta === "string" && delta !== "") {
          text += delta;
          opts.onText(delta);
        }
        if (choice?.finish_reason === "length") note = "truncated";
        if (choice?.finish_reason === "content_filter") note = "refused";
      }
    }
    return { text, note };
  } catch (err) {
    if (opts.signal.aborted) return { text, note: "stopped" };
    throw err;
  }
}

/**
 * Ask a provider for the next message and stream its text out through
 * `onText`. Resolves with whatever text was produced, including a partial
 * reply when `signal` aborts the request. Throws on provider errors.
 */
export function streamCompletion(opts: CompletionOptions): Promise<ReplyResult> {
  return opts.provider.kind === "anthropic" ? streamAnthropic(opts) : streamOpenAi(opts);
}

/** Without a provider, bots answer with a canned line so the office can still be tried out. */
export async function streamDemoReply(opts: {
  line: string;
  signal: AbortSignal;
  onText: (delta: string) => void;
}): Promise<ReplyResult> {
  let text = "";
  for (const word of opts.line.split(/(?<= )/)) {
    if (opts.signal.aborted) return { text, note: "stopped" };
    await new Promise((resolve) => setTimeout(resolve, 35));
    text += word;
    opts.onText(word);
  }
  return { text, note: "demo" };
}

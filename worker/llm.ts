// Talking to model providers. Claude goes through Anthropic's SDK; every
// other provider goes through the OpenAI-style chat API that they share.

import Anthropic from "@anthropic-ai/sdk";
import type { Effort, Message } from "../shared/types";
import type { ProviderSecret } from "./db";
import {
  AGENT_TOOLS,
  MAX_TOOL_ROUNDS,
  OpenAiToolCalls,
  TOOLS_PROMPT,
  openAiTools,
  parseToolInput,
  runTool,
  steerNote,
  textJoiner,
  toolActivity,
  type ToolContext,
} from "../shared/tools";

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
  /** Lets the model search the web and use the file workspace. Left out, it only writes text. */
  tools?: ToolContext;
  /** Says what a tool is doing ("Searching the web for …"), and "" once it is done. */
  onActivity?: (label: string) => void;
  /** Messages the user sent since the reply began; read between tool steps so the user can steer. */
  steer?: () => Promise<string[]>;
}

async function streamAnthropic(opts: CompletionOptions): Promise<ReplyResult> {
  const client = new Anthropic({ apiKey: opts.provider.apiKey });
  const out = textJoiner(opts.onText);
  const messages: Anthropic.Beta.Messages.BetaMessageParam[] = [...opts.turns];
  const tools = opts.tools
    ? AGENT_TOOLS.map((tool) => ({ ...tool, eager_input_streaming: true }))
    : undefined;
  try {
    for (let round = 0; ; round++) {
      // The last round gets no tools, so the reply ends in an answer.
      const offerTools = tools && round < MAX_TOOL_ROUNDS;
      out.newRound();
      const stream = client.beta.messages.stream(
        {
          model: opts.model,
          max_tokens: 64000,
          system: opts.tools ? `${opts.system}\n\n${TOOLS_PROMPT}` : opts.system,
          messages,
          ...(offerTools ? { tools } : {}),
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
      stream.on("text", (delta) => out.push(delta));
      const final = await stream.finalMessage();
      if (final.stop_reason === "refusal") return { text: out.text, note: "refused" };
      if (final.stop_reason === "max_tokens") return { text: out.text, note: "truncated" };
      if (final.stop_reason !== "tool_use" || !opts.tools) return { text: out.text, note: null };

      messages.push({ role: "assistant", content: final.content });
      const results: (Anthropic.Beta.Messages.BetaToolResultBlockParam | Anthropic.Beta.Messages.BetaTextBlockParam)[] = [];
      for (const block of final.content) {
        if (block.type !== "tool_use") continue;
        opts.onActivity?.(toolActivity(block.name, block.input));
        const outcome = await runTool(block.name, block.input, opts.tools);
        results.push({ type: "tool_result", tool_use_id: block.id, content: outcome.content, is_error: outcome.isError || undefined });
      }
      opts.onActivity?.("");
      const steering = (await opts.steer?.()) ?? [];
      if (steering.length > 0) results.push({ type: "text", text: steerNote(steering) });
      messages.push({ role: "user", content: results });
    }
  } catch (err) {
    if (opts.signal.aborted || err instanceof Anthropic.APIUserAbortError) return { text: out.text, note: "stopped" };
    throw err;
  }
}

type OpenAiMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: unknown[] }
  | { role: "tool"; tool_call_id: string; content: string };

async function streamOpenAi(opts: CompletionOptions): Promise<ReplyResult> {
  const out = textJoiner(opts.onText);
  let note: Message["note"] = null;
  const messages: OpenAiMessage[] = [
    { role: "system", content: opts.tools ? `${opts.system}\n\n${TOOLS_PROMPT}` : opts.system },
    ...opts.turns,
  ];
  // Cleared if the provider turns tools down, so the reply still happens without them.
  let useTools = opts.tools !== undefined;
  try {
    for (let round = 0; ; round++) {
      const offerTools = useTools && round < MAX_TOOL_ROUNDS;
      out.newRound();
      const response = await openAiFetch(opts.provider, "/chat/completions", {
        method: "POST",
        signal: opts.signal,
        body: JSON.stringify({ model: opts.model, stream: true, messages, ...(offerTools ? { tools: openAiTools() } : {}) }),
      });
      if (!response.ok) {
        if (offerTools && round === 0 && response.status === 400) {
          useTools = false;
          messages[0] = { role: "system", content: opts.system };
          round--;
          continue;
        }
        throw await openAiFailure(response, opts.provider);
      }
      if (!response.body) throw new ProviderError(`${opts.provider.name} sent an empty response.`);

      const calls = new OpenAiToolCalls();
      let roundText = "";
      let finish: string | null = null;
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
            choices?: { delta?: { content?: unknown; tool_calls?: unknown }; finish_reason?: string | null }[];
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
            roundText += delta;
            out.push(delta);
          }
          calls.add(choice?.delta?.tool_calls);
          if (choice?.finish_reason) finish = choice.finish_reason;
        }
      }
      if (finish === "length") note = "truncated";
      if (finish === "content_filter") note = "refused";
      const toolCalls = calls.list;
      if (!opts.tools || !offerTools || toolCalls.length === 0 || note) return { text: out.text, note };

      messages.push({
        role: "assistant",
        content: roundText || null,
        tool_calls: toolCalls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments } })),
      });
      for (const call of toolCalls) {
        const input = parseToolInput(call.arguments);
        opts.onActivity?.(toolActivity(call.name, input));
        const outcome = await runTool(call.name, input, opts.tools);
        messages.push({ role: "tool", tool_call_id: call.id, content: outcome.isError ? `Error: ${outcome.content}` : outcome.content });
      }
      opts.onActivity?.("");
      const steering = (await opts.steer?.()) ?? [];
      if (steering.length > 0) messages.push({ role: "user", content: steerNote(steering) });
    }
  } catch (err) {
    if (opts.signal.aborted) return { text: out.text, note: "stopped" };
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

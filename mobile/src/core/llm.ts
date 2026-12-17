// Talking to model providers straight from the phone. This follows
// worker/llm.ts, but calls Claude's API with plain fetch instead of the
// Anthropic SDK, so it runs inside Expo Go. Both kinds of provider stream
// their replies as server-sent events.

import { fetch } from 'expo/fetch';

import type { Effort, Message } from '../../../shared/types';
import type { ProviderSecret } from './db';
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
} from '../../../shared/tools';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ReplyResult {
  text: string;
  note: Message['note'];
}

/** A failure with a message that is safe and useful to show the user. */
export class ProviderError extends Error {}

const ANTHROPIC_URL = 'https://api.anthropic.com/v1';
const ANTHROPIC_VERSION = '2026-10-21';

/** Turn any failure from a provider call into one sentence the user can act on. */
export function describeError(err: unknown, providerName: string): string {
  if (err instanceof ProviderError) return err.message;
  return `Something went wrong while talking to ${providerName}. Try again.`;
}

/** An AbortSignal that fires after `ms`, or when `parent` does. */
function timeoutSignal(ms: number, parent?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const onParent = () => controller.abort();
  parent?.addEventListener('abort', onParent);
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onParent);
    },
  };
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } | string; message?: string };
    return (typeof body.error === 'string' ? body.error : body.error?.message) ?? body.message ?? '';
  } catch {
    return '';
  }
}

/** Read the error out of a failed response, whatever shape it has. */
async function failure(response: Response, provider: ProviderSecret): Promise<ProviderError> {
  const detail = await errorDetail(response);
  const name = provider.name;
  const suffix = detail ? `: ${detail}` : '.';
  switch (response.status) {
    case 401:
      return new ProviderError(`${name} rejected the API key. Check it in Settings.`);
    case 403:
      return provider.kind === 'anthropic'
        ? new ProviderError(`This ${name} key is not allowed to use that model. Pick another model for this teammate.`)
        : new ProviderError(`${name} rejected the API key. Check it in Settings.`);
    case 404:
      return provider.kind === 'anthropic'
        ? new ProviderError(`${name} does not know that model. Pick another model for this teammate.`)
        : new ProviderError(
            `${name} did not recognise the request${detail ? `: ${detail}` : ''}. Check this teammate's model and the provider's address.`,
          );
    case 402:
      return new ProviderError(`${name} says the account is out of credit${suffix}`);
    case 429:
      return new ProviderError(`${name} is rate limiting this key${detail ? `: ${detail}` : '. Wait a moment and try again.'}`);
    case 400:
      return new ProviderError(`${name} could not process the request${suffix}`);
    default:
      return new ProviderError(`${name} returned an error (${response.status})${suffix}`);
  }
}

function headersFor(provider: ProviderSecret, extra: Record<string, string> = {}): Record<string, string> {
  if (provider.kind === 'anthropic') {
    return {
      'x-api-key': provider.apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
      ...extra,
    };
  }
  return { Authorization: `Bearer ${provider.apiKey}`, 'Content-Type': 'application/json', ...extra };
}

function urlFor(provider: ProviderSecret, path: string): string {
  const base = provider.kind === 'anthropic' ? ANTHROPIC_URL : (provider.baseUrl ?? '');
  return `${base.replace(/\/+$/, '')}${path}`;
}

async function call(
  provider: ProviderSecret,
  path: string,
  init: { method: string; body?: string; signal?: AbortSignal; headers?: Record<string, string> },
): Promise<Response> {
  try {
    return (await fetch(urlFor(provider, path), {
      method: init.method,
      body: init.body,
      signal: init.signal,
      headers: headersFor(provider, init.headers),
    })) as unknown as Response;
  } catch (err) {
    if (init.signal?.aborted) throw err;
    throw new ProviderError(
      provider.kind === 'anthropic'
        ? `Could not reach ${provider.name}. Check the internet connection and try again.`
        : `Could not reach ${provider.name} at ${provider.baseUrl}. Check the address and the connection.`,
    );
  }
}

/**
 * Check that a provider's key works before saving it. Throws if the key is
 * rejected or the address cannot be reached.
 */
export async function verifyProvider(provider: ProviderSecret): Promise<void> {
  const timeout = timeoutSignal(15_000);
  try {
    const response = await call(provider, provider.kind === 'anthropic' ? '/models?limit=1' : '/models', {
      method: 'GET',
      signal: timeout.signal,
    });
    if (response.ok) return;
    // Some OpenAI-style providers have no model list. Only a rejected key or a
    // server error counts as a failed check.
    if (provider.kind === 'openai' && (response.status === 404 || response.status === 405)) return;
    throw await failure(response, provider);
  } catch (err) {
    if (timeout.signal.aborted) throw new ProviderError(`${provider.name} took too long to answer. Try again.`);
    throw err;
  } finally {
    timeout.done();
  }
}

/** Model ids the provider offers, or an empty list if it does not publish one. */
export async function listModels(provider: ProviderSecret): Promise<string[]> {
  const timeout = timeoutSignal(15_000);
  try {
    const response = await call(provider, provider.kind === 'anthropic' ? '/models?limit=100' : '/models', {
      method: 'GET',
      signal: timeout.signal,
    });
    if (!response.ok) return [];
    const body = (await response.json()) as { data?: { id?: unknown }[] };
    const ids = (body.data ?? []).map((m) => m.id).filter((id): id is string => typeof id === 'string');
    return ids.sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  } finally {
    timeout.done();
  }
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
  /** Says what a tool is doing ("Searching the web for …"), and '' once it is done. */
  onActivity?: (label: string) => void;
  /** Messages the user sent since the reply began; read between tool steps so the user can steer. */
  steer?: () => Promise<string[]>;
}

/** Read a server-sent event stream, calling `onData` with each event's data and its event name. */
async function readEvents(
  response: Response,
  onData: (data: string, event: string | null) => boolean | void,
): Promise<void> {
  if (!response.body) throw new ProviderError('The provider sent an empty response.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = '';
  let event: string | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffered.indexOf('\n')) !== -1) {
      const line = buffered.slice(0, newline).trim();
      buffered = buffered.slice(newline + 1);
      if (line === '') {
        event = null;
        continue;
      }
      if (line.startsWith('event:')) {
        event = line.slice(6).trim();
        continue;
      }
      if (!line.startsWith('data:')) continue;
      // Returning true stops reading.
      if (onData(line.slice(5).trim(), event) === true) {
        void reader.cancel().catch(() => {});
        return;
      }
    }
  }
}

type Block = Record<string, unknown> & { type: string };

async function streamAnthropic(opts: CompletionOptions): Promise<ReplyResult> {
  const out = textJoiner(opts.onText);
  const messages: { role: 'user' | 'assistant'; content: unknown }[] = [...opts.turns];
  const tools = opts.tools ? AGENT_TOOLS.map((tool) => ({ ...tool, eager_input_streaming: true })) : undefined;
  try {
    for (let round = 0; ; round++) {
      // The last round gets no tools, so the reply ends in an answer.
      const offerTools = tools && round < MAX_TOOL_ROUNDS;
      out.newRound();
      const response = await call(opts.provider, '/messages', {
        method: 'POST',
        signal: opts.signal,
        // If the chosen model declines a request for policy reasons, let the API
        // retry it on that model's default substitute within the same call.
        headers: { 'anthropic-beta': 'server-side-fallback-2026-07-01' },
        body: JSON.stringify({
          model: opts.model,
          max_tokens: 64000,
          stream: true,
          system: opts.tools ? `${opts.system}\n\n${TOOLS_PROMPT}` : opts.system,
          messages,
          ...(offerTools ? { tools } : {}),
          output_config: { effort: opts.effort },
          // Reuses the unchanged start of a long conversation at a lower price.
          cache_control: { type: 'ephemeral' },
          fallbacks: 'default',
        }),
      });
      if (!response.ok) throw await failure(response, opts.provider);

      // The reply's content blocks, rebuilt from the stream so they can be sent back unchanged.
      const blocks: Block[] = [];
      const json: string[] = [];
      let stopReason: string | null = null;
      await readEvents(response, (data) => {
        let chunk: {
          type?: string;
          index?: number;
          content_block?: Block;
          delta?: { type?: string; text?: string; partial_json?: string; thinking?: string; signature?: string; stop_reason?: string | null };
          error?: { message?: string };
        };
        try {
          chunk = JSON.parse(data);
        } catch {
          return;
        }
        if (chunk.type === 'error') {
          throw new ProviderError(`${opts.provider.name} reported an error: ${chunk.error?.message ?? 'unknown'}`);
        }
        const i = chunk.index ?? 0;
        if (chunk.type === 'content_block_start' && chunk.content_block) {
          blocks[i] = { ...chunk.content_block };
          json[i] = '';
        }
        if (chunk.type === 'content_block_delta' && chunk.delta) {
          const block = blocks[i];
          const d = chunk.delta;
          if (d.type === 'text_delta' && d.text) {
            if (block) block.text = `${(block.text as string) ?? ''}${d.text}`;
            out.push(d.text);
          } else if (d.type === 'input_json_delta' && d.partial_json) json[i] += d.partial_json;
          else if (d.type === 'thinking_delta' && block) block.thinking = `${(block.thinking as string) ?? ''}${d.thinking ?? ''}`;
          else if (d.type === 'signature_delta' && block) block.signature = d.signature;
        }
        if (chunk.type === 'content_block_stop' && blocks[i]?.type === 'tool_use') {
          blocks[i].input = parseToolInput(json[i] ?? '');
        }
        if (chunk.type === 'message_delta' && chunk.delta?.stop_reason) stopReason = chunk.delta.stop_reason;
        if (chunk.type === 'message_stop') return true;
      });
      if (stopReason === 'refusal') return { text: out.text, note: 'refused' };
      if (stopReason === 'max_tokens') return { text: out.text, note: 'truncated' };
      if (stopReason !== 'tool_use' || !opts.tools) return { text: out.text, note: null };

      const content = blocks.filter(Boolean);
      messages.push({ role: 'assistant', content });
      const results: unknown[] = [];
      for (const block of content) {
        if (block.type !== 'tool_use') continue;
        opts.onActivity?.(toolActivity(block.name as string, block.input));
        const outcome = await runTool(block.name as string, block.input, opts.tools);
        results.push({ type: 'tool_result', tool_use_id: block.id, content: outcome.content, ...(outcome.isError ? { is_error: true } : {}) });
      }
      opts.onActivity?.('');
      const steering = (await opts.steer?.()) ?? [];
      if (steering.length > 0) results.push({ type: 'text', text: steerNote(steering) });
      messages.push({ role: 'user', content: results });
    }
  } catch (err) {
    if (opts.signal.aborted) return { text: out.text, note: 'stopped' };
    throw err;
  }
}

async function streamOpenAi(opts: CompletionOptions): Promise<ReplyResult> {
  const out = textJoiner(opts.onText);
  let note: Message['note'] = null;
  const messages: Record<string, unknown>[] = [
    { role: 'system', content: opts.tools ? `${opts.system}\n\n${TOOLS_PROMPT}` : opts.system },
    ...opts.turns,
  ];
  // Cleared if the provider turns tools down, so the reply still happens without them.
  let useTools = opts.tools !== undefined;
  try {
    for (let round = 0; ; round++) {
      const offerTools = useTools && round < MAX_TOOL_ROUNDS;
      out.newRound();
      const response = await call(opts.provider, '/chat/completions', {
        method: 'POST',
        signal: opts.signal,
        body: JSON.stringify({ model: opts.model, stream: true, messages, ...(offerTools ? { tools: openAiTools() } : {}) }),
      });
      if (!response.ok) {
        if (offerTools && round === 0 && response.status === 400) {
          useTools = false;
          messages[0] = { role: 'system', content: opts.system };
          round--;
          continue;
        }
        throw await failure(response, opts.provider);
      }
      const calls = new OpenAiToolCalls();
      let roundText = '';
      let finish: string | null = null;
      await readEvents(response, (data) => {
        if (data === '[DONE]') return true;
        let chunk: {
          choices?: { delta?: { content?: unknown; tool_calls?: unknown }; finish_reason?: string | null }[];
          error?: { message?: string };
        };
        try {
          chunk = JSON.parse(data);
        } catch {
          return;
        }
        if (chunk.error) throw new ProviderError(`${opts.provider.name} reported an error: ${chunk.error.message ?? 'unknown'}`);
        const choice = chunk.choices?.[0];
        const delta = choice?.delta?.content;
        if (typeof delta === 'string' && delta !== '') {
          roundText += delta;
          out.push(delta);
        }
        calls.add(choice?.delta?.tool_calls);
        if (choice?.finish_reason) finish = choice.finish_reason;
      });
      if (finish === 'length') note = 'truncated';
      if (finish === 'content_filter') note = 'refused';
      const toolCalls = calls.list;
      if (!opts.tools || !offerTools || toolCalls.length === 0 || note) return { text: out.text, note };

      messages.push({
        role: 'assistant',
        content: roundText || null,
        tool_calls: toolCalls.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })),
      });
      for (const toolCall of toolCalls) {
        const input = parseToolInput(toolCall.arguments);
        opts.onActivity?.(toolActivity(toolCall.name, input));
        const outcome = await runTool(toolCall.name, input, opts.tools);
        messages.push({ role: 'tool', tool_call_id: toolCall.id, content: outcome.isError ? `Error: ${outcome.content}` : outcome.content });
      }
      opts.onActivity?.('');
      const steering = (await opts.steer?.()) ?? [];
      if (steering.length > 0) messages.push({ role: 'user', content: steerNote(steering) });
    }
  } catch (err) {
    if (opts.signal.aborted) return { text: out.text, note: 'stopped' };
    throw err;
  }
}

/**
 * Ask a provider for the next message and stream its text out through
 * `onText`. Resolves with whatever text was produced, including a partial
 * reply when `signal` aborts the request. Throws on provider errors.
 */
export function streamCompletion(opts: CompletionOptions): Promise<ReplyResult> {
  return opts.provider.kind === 'anthropic' ? streamAnthropic(opts) : streamOpenAi(opts);
}

/** Without a provider, bots answer with a canned line so the office can still be tried out. */
export async function streamDemoReply(opts: {
  line: string;
  signal: AbortSignal;
  onText: (delta: string) => void;
}): Promise<ReplyResult> {
  let text = '';
  for (const word of opts.line.match(/\S+\s*/g) ?? []) {
    if (opts.signal.aborted) return { text, note: 'stopped' };
    await new Promise((resolve) => setTimeout(resolve, 35));
    text += word;
    opts.onText(word);
  }
  return { text, note: 'demo' };
}

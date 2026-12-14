// Talking to model providers straight from the phone. This follows
// worker/llm.ts, but calls Claude's API with plain fetch instead of the
// Anthropic SDK, so it runs inside Expo Go. Both kinds of provider stream
// their replies as server-sent events.

import { fetch } from 'expo/fetch';

import type { Effort, Message } from '../../../shared/types';
import type { ProviderSecret } from './db';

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

async function streamAnthropic(opts: CompletionOptions): Promise<ReplyResult> {
  let text = '';
  let stopReason: string | null = null;
  try {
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
        system: opts.system,
        messages: opts.turns,
        output_config: { effort: opts.effort },
        // Reuses the unchanged start of a long conversation at a lower price.
        cache_control: { type: 'ephemeral' },
        fallbacks: 'default',
      }),
    });
    if (!response.ok) throw await failure(response, opts.provider);
    await readEvents(response, (data) => {
      let chunk: {
        type?: string;
        delta?: { type?: string; text?: string; stop_reason?: string | null };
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
      if (chunk.type === 'content_block_delta' && chunk.delta?.type === 'text_delta' && chunk.delta.text) {
        text += chunk.delta.text;
        opts.onText(chunk.delta.text);
      }
      if (chunk.type === 'message_delta' && chunk.delta?.stop_reason) stopReason = chunk.delta.stop_reason;
      if (chunk.type === 'message_stop') return true;
    });
    if (stopReason === 'refusal') return { text, note: 'refused' };
    if (stopReason === 'max_tokens') return { text, note: 'truncated' };
    return { text, note: null };
  } catch (err) {
    if (opts.signal.aborted) return { text, note: 'stopped' };
    throw err;
  }
}

async function streamOpenAi(opts: CompletionOptions): Promise<ReplyResult> {
  let text = '';
  let note: Message['note'] = null;
  try {
    const response = await call(opts.provider, '/chat/completions', {
      method: 'POST',
      signal: opts.signal,
      body: JSON.stringify({
        model: opts.model,
        stream: true,
        messages: [{ role: 'system', content: opts.system }, ...opts.turns],
      }),
    });
    if (!response.ok) throw await failure(response, opts.provider);
    await readEvents(response, (data) => {
      if (data === '[DONE]') return true;
      let chunk: {
        choices?: { delta?: { content?: unknown }; finish_reason?: string | null }[];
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
        text += delta;
        opts.onText(delta);
      }
      if (choice?.finish_reason === 'length') note = 'truncated';
      if (choice?.finish_reason === 'content_filter') note = 'refused';
    });
    return { text, note };
  } catch (err) {
    if (opts.signal.aborted) return { text, note: 'stopped' };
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

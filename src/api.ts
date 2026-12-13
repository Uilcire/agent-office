import type { AppState, Bot, BotInput, Message, Settings, StreamEvent } from "../shared/types";

export class ApiError extends Error {}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Could not reach the office server. Check that it is running.");
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // Fall through with no body.
  }
  if (!response.ok) {
    const message = (data as { error?: string } | null)?.error;
    throw new ApiError(message ?? `The office server returned an error (${response.status}).`);
  }
  return data as T;
}

export const api = {
  state: () => request<AppState>("GET", "/api/state"),
  saveOfficeName: (officeName: string) => request<Settings>("PUT", "/api/settings/office-name", { officeName }),
  saveApiKey: (apiKey: string) => request<Settings>("PUT", "/api/settings/api-key", { apiKey }),
  deleteApiKey: () => request<Settings>("DELETE", "/api/settings/api-key"),
  createBot: (input: BotInput) => request<Bot>("POST", "/api/bots", input),
  updateBot: (id: string, input: BotInput) => request<Bot>("PUT", `/api/bots/${id}`, input),
  deleteBot: (id: string) => request<{ ok: true }>("DELETE", `/api/bots/${id}`),
  messages: (botId: string) => request<Message[]>("GET", `/api/bots/${botId}/messages`),
  clearMessages: (botId: string) => request<{ ok: true }>("DELETE", `/api/bots/${botId}/messages`),
};

/**
 * Send a message and read the reply as it streams in. Calls `onEvent` for each
 * event. Rejects with an ApiError if the request fails before streaming starts,
 * and with an AbortError if `signal` cancels it.
 */
export async function sendMessage(
  botId: string,
  content: string,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/bots/${botId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new ApiError("Could not reach the office server. Check that it is running.");
  }
  if (!response.ok || !response.body) {
    let message: string | undefined;
    try {
      message = ((await response.json()) as { error?: string }).error;
    } catch {
      // No readable error body.
    }
    throw new ApiError(message ?? `The office server returned an error (${response.status}).`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffered.indexOf("\n")) !== -1) {
      const line = buffered.slice(0, newline).trim();
      buffered = buffered.slice(newline + 1);
      if (line) onEvent(JSON.parse(line) as StreamEvent);
    }
  }
}

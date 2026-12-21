import type {
  AppState,
  Bot,
  BotInput,
  HrRequest,
  HrStreamEvent,
  Message,
  Provider,
  ProviderInput,
  Room,
  RoomInput,
  Settings,
  StreamEvent,
} from "../shared/types";
import type { FileEntry, OfficeFile } from "../shared/tools";
import type { RecapSummary } from "../shared/recap";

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
  /** Send a message to a chat whose teammates are still working; they read it at their next step. */
  steer: (chatId: string, content: string) =>
    request<{ message: Message }>("POST", `/api/chats/${chatId}/steer`, { content }).then((r) => r.message),
  /** The "while you were away" paragraph for a task force's Recap. */
  recapSummary: (roomId: string) => request<RecapSummary>("POST", `/api/rooms/${roomId}/recap`, {}),
  files: () => request<{ files: FileEntry[] }>("GET", "/api/files").then((r) => r.files),
  readFile: (path: string) => request<{ file: OfficeFile }>("GET", `/api/file?path=${encodeURIComponent(path)}`).then((r) => r.file),
  writeFile: (path: string, content: string) =>
    request<{ file: OfficeFile }>("PUT", "/api/file", { path, content }).then((r) => r.file),
  deleteFile: (path: string) => request<{ ok: true }>("DELETE", `/api/file?path=${encodeURIComponent(path)}`),
  state: () => request<AppState>("GET", "/api/state"),
  saveOfficeName: (officeName: string) => request<Settings>("PUT", "/api/settings/office-name", { officeName }),

  createProvider: (input: ProviderInput) => request<Provider>("POST", "/api/providers", input),
  updateProvider: (id: string, input: ProviderInput) => request<Provider>("PUT", `/api/providers/${id}`, input),
  deleteProvider: (id: string) => request<{ ok: true }>("DELETE", `/api/providers/${id}`),
  providerModels: (id: string) => request<{ models: string[]; error?: string }>("GET", `/api/providers/${id}/models`),

  createBot: (input: BotInput) => request<Bot>("POST", "/api/bots", input),
  updateBot: (id: string, input: BotInput) => request<Bot>("PUT", `/api/bots/${id}`, input),
  deleteBot: (id: string) => request<{ ok: true }>("DELETE", `/api/bots/${id}`),

  createRoom: (input: RoomInput) => request<Room>("POST", "/api/rooms", input),
  updateRoom: (id: string, input: RoomInput) => request<Room>("PUT", `/api/rooms/${id}`, input),
  deleteRoom: (id: string) => request<{ ok: true }>("DELETE", `/api/rooms/${id}`),

  /** Turn a WAV recording into text with the saved provider that does speech to text. */
  transcribe: async (audio: Blob): Promise<string> => {
    const form = new FormData();
    form.append("audio", audio, "dictation.wav");
    let response: Response;
    try {
      response = await fetch("/api/transcribe", { method: "POST", body: form });
    } catch {
      throw new ApiError("Could not reach the office server. Check that it is running.");
    }
    const data = (await response.json().catch(() => null)) as { text?: string; error?: string } | null;
    if (!response.ok) throw new ApiError(data?.error ?? `The office server returned an error (${response.status}).`);
    return data?.text ?? "";
  },

  messages: (chatId: string) => request<Message[]>("GET", `/api/chats/${chatId}/messages`),
  clearMessages: (chatId: string) => request<{ ok: true }>("DELETE", `/api/chats/${chatId}/messages`),
};

/**
 * POST `body` to `path` and read the newline-delimited JSON events that
 * stream back, calling `onEvent` for each. Rejects with an ApiError if the
 * request fails before streaming starts, and with an AbortError if `signal`
 * cancels it.
 */
async function streamPost<E>(path: string, body: unknown, signal: AbortSignal, onEvent: (event: E) => void): Promise<void> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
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
      if (line) onEvent(JSON.parse(line) as E);
    }
  }
}

/**
 * Send a message to a chat (or, with `content` null, ask a room to keep
 * talking) and read the replies as they stream in.
 */
export function sendMessage(
  chatId: string,
  content: string | null,
  signal: AbortSignal,
  onEvent: (event: StreamEvent) => void,
  /** "hr" when the message is HR's brief to a newly hired team rather than the user's own. */
  from: "user" | "hr" = "user",
): Promise<void> {
  // On a phone-sized screen, teammates are asked to keep their layout narrow.
  const compact = typeof window !== "undefined" && window.matchMedia("(max-width: 820px)").matches;
  const body = content === null ? { continue: true } : from === "hr" ? { content, from } : { content };
  return streamPost(`/api/chats/${chatId}/messages`, { ...body, compact }, signal, onEvent);
}

/** Send the hiring chat to HR and read its next message as it streams in. */
export function sendToHr(request: HrRequest, signal: AbortSignal, onEvent: (event: HrStreamEvent) => void): Promise<void> {
  return streamPost("/api/hr/messages", request, signal, onEvent);
}

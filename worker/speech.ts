// Speech to text on the server. The browser records the audio and posts it to
// /api/transcribe; this sends it to the speech backend of the first saved
// provider that has one (see shared/speech.ts).

import { DEEPSEEK_ASR_URL, speechStatusHint, type SpeechBackend } from "../shared/speech";
import type { ProviderSecret } from "./db";
import { ProviderError } from "./llm";

async function failureDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } | string; message?: string };
    return (typeof body.error === "string" ? body.error : body.error?.message) ?? body.message ?? "";
  } catch {
    return "";
  }
}

async function transcribeDeepSeek(provider: ProviderSecret, audio: Blob, fileName: string): Promise<string> {
  const form = new FormData();
  form.append("file", audio, fileName);
  let response: Response;
  try {
    response = await fetch(DEEPSEEK_ASR_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${provider.apiKey}` },
      body: form,
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new ProviderError(`Could not reach ${provider.name} for speech to text. Try again.`);
  }
  if (!response.ok) {
    const detail = await failureDetail(response);
    throw new ProviderError(
      `${provider.name} could not transcribe that: ${speechStatusHint(response.status)}${detail ? ` (${detail})` : "."}`,
    );
  }
  const body = (await response.json()) as { text?: unknown };
  return typeof body.text === "string" ? body.text.trim() : "";
}

/** Turn a recording into text with the given backend and provider key. */
export async function transcribe(
  backend: SpeechBackend,
  provider: ProviderSecret,
  audio: Blob,
  fileName: string,
): Promise<string> {
  if (audio.size === 0) throw new ProviderError("The recording was empty. Try again.");
  if (audio.size > backend.maxBytes) {
    throw new ProviderError(`That recording is too long. Keep dictation under ${backend.maxSeconds} seconds.`);
  }
  switch (backend.id) {
    case "deepseek":
      return transcribeDeepSeek(provider, audio, fileName);
  }
}

// Speech to text (dictation). Shared by the server (worker/speech.ts), the web
// client and the phone app (mobile/src/core/speech.ts).
//
// Dictation reuses a saved provider's API key. Each speech backend below says
// which saved providers it can use; the first saved provider that matches one
// handles dictation. To add another speech API, add a backend here and a
// matching `transcribe` branch in worker/speech.ts and mobile/src/core/speech.ts.

export type SpeechBackendId = "deepseek";

export interface SpeechBackend {
  id: SpeechBackendId;
  label: string;
  /** Whether a saved provider (by its API address) can do speech to text. */
  matches: (provider: { kind: string; baseUrl: string | null }) => boolean;
  /** Longest recording the API accepts, in seconds. */
  maxSeconds: number;
  /** Largest upload the API accepts, in bytes. */
  maxBytes: number;
}

function hostOf(url: string | null): string {
  try {
    return url ? new URL(url).hostname.toLowerCase() : "";
  } catch {
    return "";
  }
}

// DeepSeek's speech-to-text API (https://api-docs.deepseek.com/guides/asr):
// POST https://api.deepseek.com/v1/tools/asr, multipart field "file", 16-bit
// PCM WAV or Ogg Opus, at most 8 MiB and 120 s. The language is detected from
// the audio. The answer is JSON with "text".
export const DEEPSEEK_ASR_URL = "https://api.deepseek.com/v1/tools/asr";

export const SPEECH_BACKENDS: SpeechBackend[] = [
  {
    id: "deepseek",
    label: "DeepSeek speech to text",
    matches: (provider) => provider.kind === "openai" && hostOf(provider.baseUrl) === "api.deepseek.com",
    maxSeconds: 120,
    maxBytes: 8 * 1024 * 1024,
  },
];

/** The speech backend a saved provider can use, if any. */
export function speechBackendFor(provider: { kind: string; baseUrl: string | null }): SpeechBackend | null {
  return SPEECH_BACKENDS.find((backend) => backend.matches(provider)) ?? null;
}

/** The saved provider dictation uses: the first one with a speech backend. */
export function pickDictationProvider<P extends { kind: string; baseUrl: string | null }>(
  providers: P[],
): { provider: P; backend: SpeechBackend } | null {
  for (const provider of providers) {
    const backend = speechBackendFor(provider);
    if (backend) return { provider, backend };
  }
  return null;
}

/** Dictation stops itself a little before the API's limit. */
export const DICTATION_MAX_SECONDS = 110;

/** What to tell someone who taps the microphone with no provider that can transcribe. */
export const NO_DICTATION_PROVIDER =
  "Dictation needs a DeepSeek provider. Add one in Settings, then try again.";

/** One sentence for a failed transcription, from the HTTP status. */
export function speechStatusHint(status: number): string {
  switch (status) {
    case 400:
      return "it could not read the recording";
    case 401:
    case 403:
      return "it rejected the API key, or the key may not use speech to text";
    case 402:
      return "the account is out of credit";
    case 413:
      return "the recording is too large";
    case 429:
      return "too many requests at once, try again in a moment";
    case 503:
    case 504:
      return "the service is busy, try again shortly";
    default:
      return `it returned an error (${status})`;
  }
}

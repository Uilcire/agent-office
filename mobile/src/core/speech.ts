// Speech to text on the phone. Follows worker/speech.ts: the recording goes
// to the speech backend of the first saved provider that has one (see
// shared/speech.ts), with that provider's key from the keychain.

import { File } from 'expo-file-system';

import {
  DEEPSEEK_ASR_URL,
  NO_DICTATION_PROVIDER,
  pickDictationProvider,
  speechStatusHint,
} from '../../../shared/speech';
import * as db from './db';

/** A failure with a message that is safe to show. */
export class SpeechError extends Error {}

/** Whether any saved provider can do dictation. */
export function canDictate(providers: { kind: string; baseUrl: string | null }[]): boolean {
  return pickDictationProvider(providers) !== null;
}

async function failureDetail(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } | string; message?: string };
    return (typeof body.error === 'string' ? body.error : body.error?.message) ?? body.message ?? '';
  } catch {
    return '';
  }
}

/** Turn a WAV recording on the phone into text. */
export async function transcribeRecording(uri: string): Promise<string> {
  const picked = pickDictationProvider(await db.listProviders());
  if (!picked) throw new SpeechError(NO_DICTATION_PROVIDER);
  const provider = await db.getProviderSecret(picked.provider.id);
  if (!provider?.apiKey) throw new SpeechError(NO_DICTATION_PROVIDER);

  const file = new File(uri);
  const size = file.size ?? 0;
  if (size <= 44) throw new SpeechError('The recording was empty. Try again.');
  if (size > picked.backend.maxBytes) {
    throw new SpeechError(`That recording is too long. Keep dictation under ${picked.backend.maxSeconds} seconds.`);
  }

  switch (picked.backend.id) {
    case 'deepseek': {
      const form = new FormData();
      // Expo's fetch rejects React Native's { uri } parts. It takes any object
      // with bytes(), so hand it the file's bytes with a name and type.
      const part = { name: 'dictation.wav', type: 'audio/wav', bytes: () => file.bytes() };
      form.append('file', part as unknown as Blob);
      let response: Response;
      try {
        response = await fetch(DEEPSEEK_ASR_URL, {
          method: 'POST',
          headers: { Authorization: `Bearer ${provider.apiKey}` },
          body: form,
        });
      } catch {
        throw new SpeechError(`Could not reach ${provider.name} for speech to text. Check the connection and try again.`);
      }
      if (!response.ok) {
        const detail = await failureDetail(response);
        throw new SpeechError(
          `${provider.name} could not transcribe that: ${speechStatusHint(response.status)}${detail ? ` (${detail})` : '.'}`,
        );
      }
      const body = (await response.json()) as { text?: unknown };
      return typeof body.text === 'string' ? body.text.trim() : '';
    }
  }
}

import { File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';

import { relayFetch, usesRelay } from './github';

const KEY = 'phone-dev.openai-key';
const MODEL = 'gpt-4o-transcribe';

export async function getOpenAIKey(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function saveOpenAIKey(key: string): Promise<void> {
  await SecureStore.setItemAsync(KEY, key.trim());
}

export async function clearOpenAIKey(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

/** Send a recording to OpenAI and return the text. */
export async function transcribe(uri: string): Promise<string> {
  if (usesRelay()) {
    const result = await relayFetch<{ text?: string }>('/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'audio/mp4' },
      body: await new File(uri).bytes(),
    });
    return (result.text ?? '').trim();
  }
  const key = await getOpenAIKey();
  if (!key) throw new Error('No OpenAI key saved yet.');
  const form = new FormData();
  // Expo's fetch (SDK 52+) rejects React Native's { uri } parts. It takes a Blob, or any
  // object with bytes(), so hand it the file's bytes with an explicit name and type.
  const file = new File(uri);
  const part = { name: 'voice-note.m4a', type: 'audio/mp4', bytes: () => file.bytes() };
  form.append('file', part as unknown as Blob);
  form.append('model', MODEL);
  form.append('response_format', 'json');
  const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Transcription failed (${response.status}): ${body.slice(0, 200)}`);
  }
  const json = (await response.json()) as { text?: string };
  return (json.text ?? '').trim();
}

/** Read a local recording as base64, for attaching it to the issue. */
export async function readBase64(uri: string): Promise<string> {
  return new File(uri).base64();
}

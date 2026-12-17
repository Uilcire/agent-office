// Recording and transcribing for voice input (shared by every chat composer).
// iOS records 16 kHz mono WAV, which DeepSeek's speech-to-text API accepts.
import {
  AudioModule,
  AudioQuality,
  IOSOutputFormat,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { DICTATION_MAX_SECONDS, NO_DICTATION_PROVIDER } from '../../../shared/speech';
import type { Provider } from '../../../shared/types';
import { canDictate, SpeechError, transcribeRecording } from '../core/speech';

const WAV_16K: RecordingOptions = {
  extension: '.wav',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 256000,
  isMeteringEnabled: false,
  ios: {
    extension: '.wav',
    outputFormat: IOSOutputFormat.LINEARPCM,
    audioQuality: AudioQuality.HIGH,
    sampleRate: 16000,
    linearPCMBitDepth: 16,
    linearPCMIsBigEndian: false,
    linearPCMIsFloat: false,
  },
  // Android cannot record WAV through expo-audio. Voice input is iPhone-only for now.
  android: { extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac' },
  web: { mimeType: 'audio/webm' },
};

/** Presses shorter than this are treated as a tap, not speech. */
const MIN_MS = 500;

export type DictationPhase = 'idle' | 'starting' | 'recording' | 'transcribing';
export type DictationNote = { text: string; error: boolean } | null;

export function useDictation(providers: Provider[], onNote: (note: DictationNote) => void) {
  const recorder = useAudioRecorder(WAV_16K);
  const [phase, setPhaseState] = useState<DictationPhase>('idle');
  const [seconds, setSeconds] = useState(0);
  const phase_ = useRef<DictationPhase>('idle');
  const alive = useRef(true);
  const startedAt = useRef(0);
  // A release that came while the microphone was still opening.
  const pendingEnd = useRef<null | 'send' | 'cancel'>(null);
  const onAutoStop = useRef<(() => void) | null>(null);

  const setPhase = (next: DictationPhase) => {
    phase_.current = next;
    if (alive.current) setPhaseState(next);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (phase_.current === 'recording') {
        recorder.stop().catch(() => undefined);
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      }
    };
  }, [recorder]);

  const stopRecorder = async () => {
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  };

  /** Stop and throw the recording away. */
  const cancel = useCallback(async () => {
    if (phase_.current === 'starting') {
      pendingEnd.current = 'cancel';
      return;
    }
    if (phase_.current !== 'recording') return;
    setPhase('idle');
    onNote(null);
    await stopRecorder().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder, onNote]);

  /** Stop and turn the recording into text. Null when there is nothing to send. */
  const finish = useCallback(async (): Promise<string | null> => {
    if (phase_.current === 'starting') {
      pendingEnd.current = 'send';
      return null;
    }
    if (phase_.current !== 'recording') return null;
    const heldMs = Date.now() - startedAt.current;
    if (heldMs < MIN_MS) {
      setPhase('idle');
      await stopRecorder().catch(() => undefined);
      onNote({ text: 'Too short to send. Tap, talk, then tap again to send.', error: false });
      return null;
    }
    setPhase('transcribing');
    onNote({ text: 'Turning your words into text…', error: false });
    try {
      await stopRecorder();
      const uri = recorder.uri;
      if (!uri) throw new SpeechError('The recording was not saved. Try again.');
      const text = await transcribeRecording(uri);
      if (!alive.current) return null;
      if (!text) {
        onNote({ text: 'No words came through. Try again, a little closer to the phone.', error: true });
        return null;
      }
      onNote(null);
      return text;
    } catch (err) {
      if (alive.current) {
        onNote({ text: err instanceof SpeechError ? err.message : 'Voice input failed. Try again.', error: true });
      }
      return null;
    } finally {
      setPhase('idle');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder, onNote]);

  /** Open the microphone and start recording. False if it could not start. */
  const start = useCallback(async (): Promise<boolean> => {
    if (phase_.current !== 'idle') return false;
    if (!canDictate(providers)) {
      onNote({ text: NO_DICTATION_PROVIDER, error: true });
      return false;
    }
    if (Platform.OS !== 'ios') {
      onNote({ text: 'Voice input works on iPhone for now. Tap the keyboard to type.', error: true });
      return false;
    }
    pendingEnd.current = null;
    setPhase('starting');
    onNote(null);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setPhase('idle');
        onNote({ text: 'Microphone access is off. Turn it on in Settings > Expo Go > Microphone.', error: true });
        return false;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      startedAt.current = Date.now();
      setPhase('recording');
      const pending = pendingEnd.current;
      pendingEnd.current = null;
      if (pending === 'cancel') {
        await cancel();
        return false;
      }
      if (pending === 'send') {
        // Let go before the microphone opened: too short to be speech.
        startedAt.current = Date.now();
        await stopRecorder().catch(() => undefined);
        setPhase('idle');
        onNote({ text: 'Too short to send. Tap, talk, then tap again to send.', error: false });
        return false;
      }
      return true;
    } catch (err) {
      setPhase('idle');
      onNote({ text: `Could not start recording${err instanceof Error ? `: ${err.message}` : '.'}`, error: true });
      return false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providers, recorder, onNote, cancel]);

  // Count the seconds, and stop before the speech API's length limit.
  useEffect(() => {
    if (phase !== 'recording') return;
    setSeconds(0);
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt.current) / 1000);
      setSeconds(elapsed);
      if (elapsed >= DICTATION_MAX_SECONDS) onAutoStop.current?.();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  return { phase, seconds, start, finish, cancel, onAutoStop };
}

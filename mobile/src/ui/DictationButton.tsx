// The microphone in the chat composer. Ported from the web app's
// src/components/DictationButton.tsx. Tap to start, tap again to stop; the
// words are handed to onText.
import {
  AudioModule,
  AudioQuality,
  IOSOutputFormat,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';

import { DICTATION_MAX_SECONDS, NO_DICTATION_PROVIDER } from '../../../shared/speech';
import type { Provider } from '../../../shared/types';
import { canDictate, SpeechError, transcribeRecording } from '../core/speech';
import { MicIcon, StopIcon } from './Icons';
import { colors, LINE } from './theme';

// Speech-to-text APIs such as DeepSeek's take 16-bit PCM WAV, which iOS
// records directly. 16 kHz mono keeps two minutes under 4 MB.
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
  // Android cannot record WAV through expo-audio. Dictation is iPhone-only for now.
  android: { extension: '.m4a', outputFormat: 'mpeg4', audioEncoder: 'aac' },
  web: { mimeType: 'audio/webm' },
};

type Phase = 'idle' | 'starting' | 'recording' | 'transcribing';
export type DictationNote = { text: string; error: boolean } | null;

export function DictationButton({
  providers,
  onText,
  onNote,
}: {
  providers: Provider[];
  onText: (text: string) => void;
  onNote: (note: DictationNote) => void;
}) {
  const recorder = useAudioRecorder(WAV_16K);
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const alive = useRef(true);
  const phaseRef = useRef<Phase>('idle');
  phaseRef.current = phase;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (phaseRef.current === 'recording') {
        recorder.stop().catch(() => undefined);
        setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      }
    };
  }, [recorder]);

  const finish = async () => {
    if (phaseRef.current !== 'recording') return;
    phaseRef.current = 'transcribing';
    setPhase('transcribing');
    onNote({ text: 'Turning your words into text…', error: false });
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new SpeechError('The recording was not saved. Try again.');
      const text = await transcribeRecording(uri);
      if (!alive.current) return;
      if (text) {
        onText(text);
        onNote(null);
      } else {
        onNote({ text: 'No words came through. Try again, a little closer to the phone.', error: true });
      }
    } catch (err) {
      if (alive.current) {
        onNote({ text: err instanceof SpeechError ? err.message : 'Dictation failed. Try again.', error: true });
      }
    } finally {
      if (alive.current) setPhase('idle');
    }
  };

  // Count the seconds, and stop before the speech API's length limit.
  useEffect(() => {
    if (phase !== 'recording') return;
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSeconds(elapsed);
      if (elapsed >= DICTATION_MAX_SECONDS) void finish();
    }, 250);
    return () => clearInterval(timer);
    // finish reads refs and stable values only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = async () => {
    if (!canDictate(providers)) {
      onNote({ text: NO_DICTATION_PROVIDER, error: true });
      return;
    }
    if (Platform.OS !== 'ios') {
      onNote({ text: 'Dictation works on iPhone for now.', error: true });
      return;
    }
    setPhase('starting');
    onNote(null);
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setPhase('idle');
        onNote({ text: 'Microphone access is off. Turn it on in Settings > Expo Go > Microphone.', error: true });
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      if (!alive.current) return;
      setPhase('recording');
      onNote({ text: "Listening… tap the button again when you're done.", error: false });
    } catch (err) {
      setPhase('idle');
      onNote({ text: `Could not start recording${err instanceof Error ? `: ${err.message}` : '.'}`, error: true });
    }
  };

  const onPress = () => {
    if (phase === 'idle') void start();
    else if (phase === 'recording') void finish();
  };

  const recording = phase === 'recording';
  const working = phase === 'starting' || phase === 'transcribing';
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <Pressable
      style={[styles.mic, recording && styles.recording, working && { opacity: 0.55 }]}
      onPress={onPress}
      disabled={working}
      accessibilityRole="button"
      accessibilityLabel={recording ? 'Stop dictation' : working ? 'Transcribing' : 'Dictate a message'}
    >
      {recording ? <StopIcon size={18} /> : <MicIcon size={20} />}
      {recording && <Text style={styles.time}>{time}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mic: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recording: { backgroundColor: colors.coral },
  time: { position: 'absolute', bottom: 2, fontSize: 9.5, fontWeight: '800', color: colors.ink },
});

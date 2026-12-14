import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { captureScreen } from 'react-native-view-shot';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';

import { deviceSummary, feedbackConfig } from './config';
import { clearToken, fileFeedbackIssue, getToken, saveToken, usesRelay } from './github';
import { installLogBuffer, recentLogs } from './logBuffer';
import { clearOpenAIKey, getOpenAIKey, readBase64, saveOpenAIKey, transcribe } from './voice';

installLogBuffer();

interface FeedbackContextValue {
  /** Name of the screen on view, shown in the issue title. */
  setScreen: (name: string) => void;
  /** Open the feedback sheet from your own UI, as an alternative to the floating button. */
  openFeedback: () => void;
}

const FeedbackContext = createContext<FeedbackContextValue>({
  setScreen: () => {},
  openFeedback: () => {},
});

/** Call in each screen: useFeedbackScreen('Settings'). */
export function useFeedbackScreen(name: string) {
  const { setScreen } = useContext(FeedbackContext);
  useEffect(() => setScreen(name), [name, setScreen]);
}

export function useFeedback() {
  return useContext(FeedbackContext);
}

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'sent'; url: string }
  | { kind: 'error'; message: string };

type VoiceState = 'idle' | 'recording' | 'transcribing';

/** Mono, 64 kbps AAC: clear speech at about 0.5 MB a minute. */
const VOICE_PRESET = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 };

const formatSeconds = (ms: number) => {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 50)));

export function FeedbackProvider({
  children,
  showButton = true,
}: {
  children: React.ReactNode;
  showButton?: boolean;
}) {
  const [screen, setScreen] = useState('');
  const [capturing, setCapturing] = useState(false);
  const [open, setOpen] = useState(false);
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [hasToken, setHasToken] = useState<boolean | null>(null);
  const [tokenDraft, setTokenDraft] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const recorder = useAudioRecorder(VOICE_PRESET);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [voice, setVoice] = useState<VoiceState>('idle');
  const [voiceError, setVoiceError] = useState('');
  const [recordings, setRecordings] = useState<string[]>([]);
  const [hasOpenAIKey, setHasOpenAIKey] = useState<boolean | null>(null);
  const [showKeyForm, setShowKeyForm] = useState(false);
  const [keyDraft, setKeyDraft] = useState('');

  const openFeedback = useCallback(async () => {
    setCapturing(true);
    await nextFrame();
    let shot: string | null = null;
    try {
      shot = await captureScreen({ format: 'jpg', quality: 0.7, result: 'base64' });
    } catch (error) {
      console.warn('Feedback screenshot failed', error);
    }
    setCapturing(false);
    setScreenshot(shot);
    setStatus({ kind: 'idle' });
    // With a shared relay the keys live on the relay, so the phone needs no setup.
    setHasToken(usesRelay() || Boolean(await getToken()));
    setHasOpenAIKey(usesRelay() || Boolean(await getOpenAIKey()));
    setVoiceError('');
    setOpen(true);
  }, []);

  const value = useMemo(() => ({ setScreen, openFeedback }), [openFeedback]);

  const startRecording = async () => {
    setVoiceError('');
    if (!hasOpenAIKey) {
      setShowKeyForm(true);
      return;
    }
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!permission.granted) {
        setVoiceError('Microphone access is off. Turn it on in Settings > Expo Go > Microphone.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setVoice('recording');
    } catch (error) {
      setVoiceError(`Couldn't start recording: ${error instanceof Error ? error.message : String(error)}`);
      setVoice('idle');
    }
  };

  const stopRecording = async () => {
    setVoice('transcribing');
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      if (!uri) throw new Error('The recording was not saved.');
      setRecordings((list) => [...list, uri]);
      const text = await transcribe(uri);
      if (text) setNote((current) => (current.trim() ? `${current.trim()}\n\n${text}` : text));
      else setVoiceError("Didn't catch any words. Try again a little closer to the phone.");
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : String(error));
    } finally {
      setVoice('idle');
    }
  };

  const storeOpenAIKey = async () => {
    if (!keyDraft.trim()) return;
    await saveOpenAIKey(keyDraft);
    setKeyDraft('');
    setHasOpenAIKey(true);
    setShowKeyForm(false);
  };

  const forgetOpenAIKey = async () => {
    await clearOpenAIKey();
    setHasOpenAIKey(false);
  };

  const send = async () => {
    setStatus({ kind: 'sending' });
    try {
      // Only the last recording is attached; earlier ones are already in the note as text.
      const lastRecording = recordings[recordings.length - 1];
      const url = await fileFeedbackIssue({
        note,
        screen,
        screenshotBase64: screenshot,
        audioBase64: lastRecording ? await readBase64(lastRecording) : null,
        device: deviceSummary(),
        logs: recentLogs(),
      });
      setStatus({ kind: 'sent', url });
      setNote('');
      setRecordings([]);
    } catch (error) {
      setStatus({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
    }
  };

  const storeToken = async () => {
    if (!tokenDraft.trim()) return;
    await saveToken(tokenDraft);
    setTokenDraft('');
    setHasToken(true);
  };

  const forgetToken = async () => {
    await clearToken();
    setHasToken(false);
  };

  const close = () => {
    if (voice === 'recording') void recorder.stop().catch(() => {});
    setVoice('idle');
    setOpen(false);
    setScreenshot(null);
  };

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {showButton && !capturing && !open && (
        <Pressable accessibilityRole="button" onPress={openFeedback} style={styles.fab}>
          <Text style={styles.fabText}>Feedback</Text>
        </Pressable>
      )}
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
              <Text style={styles.title}>Send feedback</Text>
              <Pressable onPress={close} hitSlop={12}>
                <Text style={styles.link}>Close</Text>
              </Pressable>
            </View>
            <Text style={styles.meta}>
              {screen ? `Screen: ${screen} · ` : ''}Commit: {feedbackConfig.gitSha.slice(0, 7)}
            </Text>

            {hasToken === false ? (
              <View style={styles.card}>
                <Text style={styles.label}>GitHub token (one-time setup)</Text>
                <Text style={styles.help}>
                  Paste a fine-grained token limited to your project repos, with Issues and Contents read and write.
                  It is kept in this device's secure storage, never in the app's code.
                </Text>
                <TextInput
                  value={tokenDraft}
                  onChangeText={setTokenDraft}
                  placeholder="github_pat_…"
                  autoCapitalize="none"
                  autoCorrect={false}
                  secureTextEntry
                  style={styles.input}
                />
                <Pressable onPress={storeToken} style={styles.button}>
                  <Text style={styles.buttonText}>Save token</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  placeholder="What's wrong, or what should change? Type, or tap to talk below."
                  multiline
                  style={[styles.input, styles.note]}
                />
                <Pressable
                  onPress={voice === 'recording' ? stopRecording : startRecording}
                  disabled={voice === 'transcribing'}
                  style={[styles.mic, voice === 'recording' && styles.micRecording]}
                >
                  {voice === 'transcribing' ? (
                    <ActivityIndicator color="#1e3a8a" />
                  ) : (
                    <Text style={[styles.micText, voice === 'recording' && styles.micTextRecording]}>
                      {voice === 'recording'
                        ? `■  Stop  ${formatSeconds(recorderState.durationMillis)}`
                        : '🎙  Tap to talk'}
                    </Text>
                  )}
                </Pressable>
                {voice === 'transcribing' && <Text style={styles.help}>Turning your voice into text…</Text>}
                {voiceError ? <Text style={styles.error}>{voiceError}</Text> : null}
                {showKeyForm && (
                  <View style={styles.card}>
                    <Text style={styles.label}>OpenAI key (one-time setup)</Text>
                    <Text style={styles.help}>
                      Recordings are turned into text by OpenAI. Paste an API key from platform.openai.com. It stays in
                      this device's secure storage.
                    </Text>
                    <TextInput
                      value={keyDraft}
                      onChangeText={setKeyDraft}
                      placeholder="sk-…"
                      autoCapitalize="none"
                      autoCorrect={false}
                      secureTextEntry
                      style={styles.input}
                    />
                    <Pressable onPress={storeOpenAIKey} style={styles.button}>
                      <Text style={styles.buttonText}>Save key</Text>
                    </Pressable>
                  </View>
                )}
                <Pressable
                  onPress={send}
                  disabled={status.kind === 'sending' || voice !== 'idle' || !note.trim()}
                  style={[
                    styles.button,
                    (status.kind === 'sending' || voice !== 'idle' || !note.trim()) && styles.disabled,
                  ]}
                >
                  {status.kind === 'sending' ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>Send to GitHub</Text>
                  )}
                </Pressable>
                {status.kind === 'sent' && (
                  <Pressable onPress={() => Linking.openURL(status.url)}>
                    <Text style={styles.success}>Sent. Tap to open the issue.</Text>
                  </Pressable>
                )}
                {status.kind === 'error' && <Text style={styles.error}>{status.message}</Text>}
                {!usesRelay() && (
                  <Pressable onPress={forgetToken} style={styles.forget}>
                    <Text style={styles.help}>Forget GitHub token on this device</Text>
                  </Pressable>
                )}
                {hasOpenAIKey && !usesRelay() && (
                  <Pressable onPress={forgetOpenAIKey}>
                    <Text style={styles.help}>Forget OpenAI key on this device</Text>
                  </Pressable>
                )}
              </>
            )}

            {screenshot && (
              <Image source={{ uri: `data:image/jpeg;base64,${screenshot}` }} style={styles.preview} resizeMode="contain" />
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </FeedbackContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fab: {
    position: 'absolute',
    right: 16,
    bottom: 40,
    backgroundColor: '#111827',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    opacity: 0.85,
  },
  fabText: { color: '#fff', fontWeight: '600', fontSize: 13 },
  sheet: { padding: 20, gap: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '700' },
  meta: { color: '#6b7280', fontSize: 13 },
  link: { color: '#2563eb', fontSize: 16 },
  preview: { width: '100%', height: 280, backgroundColor: '#f3f4f6', borderRadius: 8 },
  card: { gap: 8 },
  label: { fontWeight: '600', fontSize: 15 },
  help: { color: '#6b7280', fontSize: 13 },
  input: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 15 },
  note: { minHeight: 120, textAlignVertical: 'top' },
  mic: { backgroundColor: '#eff6ff', borderRadius: 8, padding: 16, alignItems: 'center', minHeight: 56, justifyContent: 'center' },
  micRecording: { backgroundColor: '#dc2626' },
  micText: { color: '#1e3a8a', fontWeight: '600', fontSize: 17 },
  micTextRecording: { color: '#fff' },
  button: { backgroundColor: '#2563eb', borderRadius: 8, padding: 14, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  disabled: { opacity: 0.5 },
  success: { color: '#15803d', fontSize: 14 },
  error: { color: '#b91c1c', fontSize: 13 },
  forget: { marginTop: 8 },
});

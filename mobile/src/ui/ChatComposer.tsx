// The bottom of every chat: voice first. Tap the wide bar to start recording
// and tap again to send (the bubble beside it cancels). Holding works too: hold
// while you talk and let go to send (slide up to cancel). The small keyboard
// bubble on the right switches to typing, and the mic bubble switches back.
// Web twin: src/components/ChatComposer.tsx.
import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';

import type { Provider } from '../../../shared/types';
import { CloseIcon, KeyboardIcon, MicIcon, SendIcon } from './Icons';
import { colors, fonts, LINE } from './theme';
import { useDictation, type DictationNote } from './useDictation';

/** How far up (in points) a finger must slide to cancel. */
const CANCEL_DISTANCE = 70;
/** A press shorter than this is a tap: recording keeps going until the next tap. */
const TAP_MS = 350;

export function ChatComposer({
  draft,
  onChangeDraft,
  onSubmit,
  busy,
  onStop,
  disabled = false,
  placeholder,
  providers,
  bottomInset,
  inputRef,
  inputStyle,
}: {
  draft: string;
  onChangeDraft: (text: string) => void;
  /** Send a message. The parent clears the draft, and puts it back if sending fails. */
  onSubmit: (text: string) => void;
  busy: boolean;
  onStop: () => void;
  disabled?: boolean;
  placeholder: string;
  providers: Provider[];
  bottomInset: number;
  inputRef?: RefObject<ComponentRef<typeof TextInput> | null>;
  inputStyle?: object;
}) {
  const [mode, setMode] = useState<'voice' | 'keyboard'>('voice');
  const [note, setNote] = useState<DictationNote>(null);
  const [cancelling, setCancelling] = useState(false);
  const ownInput = useRef<ComponentRef<typeof TextInput>>(null);
  const input = inputRef ?? ownInput;
  const touchY = useRef(0);
  const cancelRef = useRef(false);
  const onNote = useCallback((next: DictationNote) => setNote(next), []);
  const dictation = useDictation(providers, onNote);
  const { phase, seconds } = dictation;
  const recording = phase === 'recording' || phase === 'starting';
  // Tap mode: recording runs on after a short press, and the next press ends it.
  const [latched, setLatched] = useState(false);
  const latchedRef = useRef(false);
  const pressStart = useRef(0);
  const stopTap = useRef(false);
  const recordingNow = useRef(false);
  recordingNow.current = recording;
  const latch = (next: boolean) => {
    latchedRef.current = next;
    setLatched(next);
  };

  // Tap mode ends whenever recording does (sent, cancelled, failed or at the length limit).
  useEffect(() => {
    if (!recording && latchedRef.current) latch(false);
  }, [recording]);

  // Text in the box (an @mention, or a message that failed to send) belongs in keyboard mode.
  useEffect(() => {
    if (draft !== '' && mode === 'voice') setMode('keyboard');
  }, [draft, mode]);

  const release = async () => {
    if (cancelRef.current) {
      cancelRef.current = false;
      setCancelling(false);
      await dictation.cancel();
      return;
    }
    const text = await dictation.finish();
    if (text) onSubmit(text);
  };

  // Stop at the length limit as if the finger had lifted.
  dictation.onAutoStop.current = () => void release();

  const onGrant = (event: GestureResponderEvent) => {
    if (disabled) return;
    if (latchedRef.current) {
      stopTap.current = true;
      return;
    }
    pressStart.current = Date.now();
    touchY.current = event.nativeEvent.pageY;
    cancelRef.current = false;
    setCancelling(false);
    void dictation.start();
  };

  const onMove = (event: GestureResponderEvent) => {
    if (!recording || latchedRef.current) return;
    const away = touchY.current - event.nativeEvent.pageY > CANCEL_DISTANCE;
    if (away !== cancelRef.current) {
      cancelRef.current = away;
      setCancelling(away);
    }
  };

  const onEnd = () => {
    if (disabled) return;
    if (stopTap.current) {
      stopTap.current = false;
      latch(false);
      void release();
    } else if (!cancelRef.current && Date.now() - pressStart.current < TAP_MS && recordingNow.current) {
      latch(true);
    } else {
      void release();
    }
  };

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  // While teammates work, talking or typing steers them; the square button stops them.
  let barLabel = busy ? 'Tap to talk and steer' : 'Tap to talk';
  if (disabled) barLabel = placeholder;
  else if (phase === 'transcribing') barLabel = 'Sending…';
  else if (cancelling) barLabel = 'Let go to cancel';
  else if (latched) barLabel = `Tap to send  ${time}`;
  else if (recording) barLabel = `Let go to send  ${time}`;

  const stopButton = busy ? (
    <Pressable style={[styles.send, styles.stop]} onPress={onStop} accessibilityLabel="Stop" hitSlop={4}>
      <View style={styles.stopSquare} />
    </Pressable>
  ) : null;

  const shownNote: DictationNote =
    recording && !cancelling
      ? {
          text: latched ? 'Listening… tap again to send' : 'Listening… slide up to cancel',
          error: false,
        }
      : note;

  return (
    <View style={styles.wrap}>
      {shownNote && mode === 'voice' && (
        <Text style={[styles.note, shownNote.error && { color: colors.red }]}>{shownNote.text}</Text>
      )}
      <View style={[styles.row, { paddingBottom: Math.max(bottomInset, 10) }]}>
        {mode === 'voice' ? (
          <>
            <View
              style={[
                styles.bar,
                recording && styles.barRecording,
                cancelling && styles.barCancel,
                (disabled || phase === 'transcribing') && { opacity: 0.55 },
              ]}
              onStartShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={onGrant}
              onResponderMove={onMove}
              onResponderRelease={onEnd}
              onResponderTerminate={() => {
                stopTap.current = false;
                if (latchedRef.current) return;
                cancelRef.current = true;
                void release();
              }}
              accessible
              accessibilityRole="button"
              accessibilityLabel={latched ? 'Tap to send' : 'Tap to talk'}
              accessibilityHint={
                latched
                  ? 'Sends what you said'
                  : 'Tap, speak, then tap again to send. You can also hold while you speak.'
              }
            >
              <MicIcon size={18} color={recording || cancelling ? colors.white : colors.ink} />
              <Text style={[styles.barText, (recording || cancelling) && { color: colors.white }]} numberOfLines={1}>
                {barLabel}
              </Text>
            </View>
            {stopButton}
            {latched ? (
              <Pressable
                style={styles.bubble}
                onPress={() => {
                  latch(false);
                  void dictation.cancel();
                }}
                accessibilityLabel="Cancel recording"
              >
                <CloseIcon size={20} />
              </Pressable>
            ) : (
              <Pressable
                style={styles.bubble}
                onPress={() => {
                  setNote(null);
                  setMode('keyboard');
                  setTimeout(() => input.current?.focus(), 50);
                }}
                disabled={recording}
                accessibilityLabel="Type instead"
              >
                <KeyboardIcon size={20} />
              </Pressable>
            )}
          </>
        ) : (
          <>
            <TextInput
              ref={input}
              style={[styles.input, inputStyle]}
              value={draft}
              onChangeText={onChangeDraft}
              placeholder={placeholder}
              placeholderTextColor="#a39aad"
              editable={!disabled}
              multiline
            />
            <Pressable
              style={[styles.send, (draft.trim() === '' || disabled) && { opacity: 0.45 }]}
              disabled={draft.trim() === '' || disabled}
              onPress={() => onSubmit(draft)}
              accessibilityLabel={busy ? 'Send to steer' : 'Send'}
            >
              <SendIcon color={colors.white} />
            </Pressable>
            {stopButton}
            <Pressable
              style={styles.bubble}
              onPress={() => {
                input.current?.blur();
                setMode('voice');
              }}
              disabled={draft.trim() !== ''}
              accessibilityLabel="Talk instead"
            >
              <MicIcon size={20} color={draft.trim() !== '' ? '#a39aad' : colors.ink} />
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.card, borderTopWidth: LINE, borderTopColor: colors.border },
  note: { paddingHorizontal: 14, paddingTop: 6, color: colors.muted, fontFamily: fonts.body, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  bar: {
    flex: 1,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 14,
    backgroundColor: colors.white,
    shadowColor: colors.ink,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  barRecording: { backgroundColor: colors.accent, borderColor: colors.accent, shadowOpacity: 0 },
  barCancel: { backgroundColor: colors.red, borderColor: colors.red },
  barBusy: { backgroundColor: colors.ink },
  barText: { fontFamily: fonts.label, fontSize: 16, color: colors.ink },
  bubble: {
    width: 44,
    height: 44,
    marginBottom: 4,
    borderRadius: 22,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    maxHeight: 150,
    minHeight: 44,
    borderWidth: LINE,
    borderColor: colors.borderStrong,
    borderRadius: 14,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontFamily: fonts.body,
    fontSize: 17,
    color: colors.ink,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stop: { backgroundColor: colors.ink },
  stopSquare: { width: 14, height: 14, borderRadius: 3, backgroundColor: colors.white },
});

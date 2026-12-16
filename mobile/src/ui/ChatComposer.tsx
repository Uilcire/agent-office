// The bottom of every chat: voice first, WeChat style. A wide "Hold to talk"
// bar sends what you say when you let go (slide up to cancel); the small
// keyboard bubble on the right switches to typing, and the mic bubble switches
// back. Web twin: src/components/ChatComposer.tsx.
import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';

import type { Provider } from '../../../shared/types';
import { KeyboardIcon, MicIcon, SendIcon, StopIcon } from './Icons';
import { colors, fonts, LINE } from './theme';
import { useDictation, type DictationNote } from './useDictation';

/** How far up (in points) a finger must slide to cancel. */
const CANCEL_DISTANCE = 70;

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
    if (busy) {
      onStop();
      return;
    }
    if (disabled) return;
    touchY.current = event.nativeEvent.pageY;
    cancelRef.current = false;
    setCancelling(false);
    void dictation.start();
  };

  const onMove = (event: GestureResponderEvent) => {
    if (!recording) return;
    const away = touchY.current - event.nativeEvent.pageY > CANCEL_DISTANCE;
    if (away !== cancelRef.current) {
      cancelRef.current = away;
      setCancelling(away);
    }
  };

  const onEnd = () => {
    if (busy || disabled) return;
    void release();
  };

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  let barLabel = 'Hold to talk';
  if (busy) barLabel = 'Replying… tap to stop';
  else if (disabled) barLabel = placeholder;
  else if (phase === 'transcribing') barLabel = 'Sending…';
  else if (cancelling) barLabel = 'Let go to cancel';
  else if (recording) barLabel = `Let go to send  ${time}`;

  const shownNote: DictationNote =
    recording && !cancelling ? { text: 'Listening… slide up to cancel', error: false } : note;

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
                busy && styles.barBusy,
                (disabled || phase === 'transcribing') && { opacity: 0.55 },
              ]}
              onStartShouldSetResponder={() => true}
              onResponderTerminationRequest={() => false}
              onResponderGrant={onGrant}
              onResponderMove={onMove}
              onResponderRelease={onEnd}
              onResponderTerminate={() => {
                cancelRef.current = true;
                void release();
              }}
              accessible
              accessibilityRole="button"
              accessibilityLabel={busy ? 'Stop the replies' : 'Hold to talk'}
              accessibilityHint={busy ? undefined : 'Hold while you speak, let go to send'}
            >
              {busy ? <StopIcon size={16} color={colors.white} /> : <MicIcon size={18} color={recording || cancelling ? colors.white : colors.ink} />}
              <Text style={[styles.barText, (busy || recording || cancelling) && { color: colors.white }]} numberOfLines={1}>
                {barLabel}
              </Text>
            </View>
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
            {busy ? (
              <Pressable style={[styles.send, styles.stop]} onPress={onStop} accessibilityLabel="Stop the replies">
                <StopIcon color={colors.white} />
              </Pressable>
            ) : (
              <Pressable
                style={[styles.send, (draft.trim() === '' || disabled) && { opacity: 0.45 }]}
                disabled={draft.trim() === '' || disabled}
                onPress={() => onSubmit(draft)}
                accessibilityLabel="Send"
              >
                <SendIcon color={colors.white} />
              </Pressable>
            )}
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
});

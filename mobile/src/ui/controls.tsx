// Buttons, chips, fields and sheets in the office's chunky, ink-outlined style.

import type { ReactNode } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CloseIcon } from './Icons';
import { colors, LINE } from './theme';

export function Button({
  label,
  onPress,
  kind = 'plain',
  small = false,
  disabled = false,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: 'plain' | 'primary' | 'danger';
  small?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        kind === 'primary' && styles.btnPrimary,
        kind === 'danger' && styles.btnDanger,
        disabled && styles.btnDisabled,
        pressed && styles.btnPressed,
        style,
      ]}
    >
      {icon}
      <Text style={[styles.btnText, small && styles.btnTextSmall, kind === 'danger' && { color: colors.red }]}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.sand }]}
    >
      {children}
    </Pressable>
  );
}

export function Chip({ label, onPress, on = false, icon }: { label: string; onPress: () => void; on?: boolean; icon?: ReactNode }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.chipPressed]}>
      {icon}
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
      {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor="#a39aad"
      {...props}
      style={[styles.input, props.multiline && styles.inputMulti, props.style]}
    />
  );
}

/** A choice among a few options shown as one row of buttons. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((option, index) => (
        <Pressable
          key={option.id}
          onPress={() => onChange(option.id)}
          style={[styles.segment, index > 0 && styles.segmentDivider, value === option.id && styles.segmentOn]}
        >
          <Text style={styles.segmentText}>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A list of options, one per row, for picking one (the phone's version of a select box). */
export function OptionList<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { id: T; label: string; detail?: string }[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <View style={styles.optionList}>
      {options.map((option, index) => {
        const on = option.id === value;
        return (
          <Pressable
            key={option.id || `option-${index}`}
            onPress={() => onChange(option.id)}
            style={[styles.option, index > 0 && styles.optionDivider, on && styles.optionOn]}
          >
            <View style={[styles.radio, on && styles.radioOn]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.optionText}>{option.label}</Text>
              {option.detail ? <Text style={styles.fieldHint}>{option.detail}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A full-height sheet that slides up, with a title bar and a footer of actions. */
export function Sheet({
  title,
  onClose,
  footer,
  children,
}: {
  title: string;
  onClose: () => void;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.sheet} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle} numberOfLines={1}>
            {title}
          </Text>
          <IconButton onPress={onClose} label="Close">
            <CloseIcon size={20} />
          </IconButton>
        </View>
        <ScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
        {footer ? <View style={[styles.sheetFooter, { paddingBottom: 12 + insets.bottom }]}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Ask before something that cannot be undone. */
export function confirm(title: string, message: string, confirmLabel: string, onConfirm: () => void, onCancel?: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel', onPress: onCancel },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: LINE,
    borderColor: colors.ink,
    borderRadius: 12,
    backgroundColor: colors.card,
    shadowColor: colors.ink,
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
  },
  btnSmall: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 10 },
  btnPrimary: { backgroundColor: colors.coral },
  btnDanger: { backgroundColor: colors.card, borderColor: colors.red, shadowColor: colors.red },
  btnDisabled: { opacity: 0.45 },
  btnPressed: { transform: [{ translateX: 2 }, { translateY: 2 }], shadowOffset: { width: 1, height: 1 } },
  btnText: { fontSize: 15, fontWeight: '800', color: colors.ink },
  btnTextSmall: { fontSize: 13.5 },
  iconBtn: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 999,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.yellow },
  chipPressed: { backgroundColor: colors.sand },
  chipText: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  fieldHint: { fontSize: 12.5, color: colors.muted, lineHeight: 17 },
  input: {
    borderWidth: LINE,
    borderColor: colors.ink,
    borderRadius: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.ink,
  },
  inputMulti: { minHeight: 110, textAlignVertical: 'top', paddingTop: 10 },
  segmented: { flexDirection: 'row', borderWidth: LINE, borderColor: colors.ink, borderRadius: 12, overflow: 'hidden' },
  segment: { flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: colors.white },
  segmentDivider: { borderLeftWidth: 2, borderLeftColor: colors.ink },
  segmentOn: { backgroundColor: colors.yellow },
  segmentText: { fontWeight: '800', color: colors.ink },
  optionList: { borderWidth: LINE, borderColor: colors.ink, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.white },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, paddingHorizontal: 12 },
  optionDivider: { borderTopWidth: 1.5, borderTopColor: colors.sand },
  optionOn: { backgroundColor: '#fff4d6' },
  optionText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.ink },
  radioOn: { backgroundColor: colors.coral },
  sheet: { flex: 1, backgroundColor: colors.paper },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
    borderBottomWidth: LINE,
    borderBottomColor: colors.ink,
    backgroundColor: colors.card,
  },
  sheetTitle: { flex: 1, fontSize: 20, fontWeight: '900', color: colors.ink },
  sheetBody: { padding: 18, gap: 16, paddingBottom: 40 },
  sheetFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: LINE,
    borderTopColor: colors.ink,
    backgroundColor: colors.card,
  },
});

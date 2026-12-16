// Picking a teammate's look, matching the web app's src/components/Look.tsx:
// a preview card, a shuffle button, and the character and color pickers.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CHARACTERS, type AvatarConfig } from '../../../shared/types';
import { characterLabel } from '../../../shared/faces';
import { COLOR_CHOICES, randomAvatar } from '../core/avatar';
import { Avatar, characterName } from './Face';
import { colors, fonts, RADIUS } from './theme';

/** The new teammate's face, name and job. */
export function LookPreview({
  look,
  name,
  role,
  sign = 'Now hiring',
}: {
  look: AvatarConfig;
  name: string;
  role: string;
  /** A small label above the name. */
  sign?: string;
}) {
  return (
    <View style={styles.stage}>
      <Avatar config={look} size={104} />
      <Text style={styles.stageSign}>{sign}</Text>
      <Text style={styles.stageName} numberOfLines={1}>
        {name || 'New teammate'}
      </Text>
      <Text style={styles.stageRole} numberOfLines={1}>
        {role || 'No job yet'} · {characterName(look)}
      </Text>
    </View>
  );
}

/** Shuffles the character and color. */
export function SurpriseButton({ onShuffle, hint = true }: { onShuffle: () => void; hint?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        onPress={onShuffle}
        style={({ pressed }) => [styles.surprise, pressed && styles.pressed]}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
        </Svg>
        <Text style={styles.surpriseText}>Shuffle look</Text>
      </Pressable>
      {hint && <Text style={styles.hint}>Picks a random character and color.</Text>}
    </View>
  );
}

function Swatches({
  what,
  choices,
  value,
  onPick,
}: {
  what: string;
  choices: [string, string][];
  value: string;
  onPick: (color: string) => void;
}) {
  return (
    <View style={styles.swatches}>
      {choices.map(([color, name]) => (
        <Pressable
          key={color}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === color }}
          accessibilityLabel={`${name} ${what}`}
          hitSlop={3}
          onPress={() => onPick(color)}
          style={[styles.swatch, value === color && styles.swatchOn]}
        >
          <View style={[styles.swatchFill, { backgroundColor: color }]} />
        </Pressable>
      ))}
    </View>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

/** Every control for a teammate's look. */
export function LookPickers({ look, onChange }: { look: AvatarConfig; onChange: (look: AvatarConfig) => void }) {
  const set = (part: Partial<AvatarConfig>) => onChange({ ...look, ...part });
  return (
    <View style={{ gap: 14 }}>
      <Group label="Character">
        <View style={styles.tiles}>
          {CHARACTERS.map((character) => {
            const on = look.character === character;
            return (
              <Pressable
                key={character}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={characterLabel(character)}
                onPress={() => set({ character })}
                style={[styles.tile, on && styles.tileOn]}
              >
                <Avatar config={{ ...look, character }} size={44} />
              </Pressable>
            );
          })}
        </View>
      </Group>

      <Group label="Signature color">
        <Swatches what="color" choices={COLOR_CHOICES} value={look.color} onPick={(color) => set({ color })} />
        <Text style={styles.hint}>Used for their clothes and the circle behind their face.</Text>
      </Group>
    </View>
  );
}

/** A new random look, different from the current one. */
export function shuffled(look: AvatarConfig): AvatarConfig {
  for (let i = 0; i < 5; i++) {
    const next = randomAvatar();
    if (next.character !== look.character) return next;
  }
  return randomAvatar();
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    gap: 2,
    paddingTop: 24,
    paddingBottom: 18,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: RADIUS + 4,
    backgroundColor: colors.card,
  },
  stageSign: {
    marginTop: 10,
    fontFamily: fonts.label,
    fontSize: 11,
    letterSpacing: 0.6,
    color: colors.muted,
    textTransform: 'uppercase',
  },
  stageName: { fontFamily: fonts.labelBold, fontSize: 19, color: colors.ink },
  stageRole: { fontFamily: fonts.body, fontSize: 14, color: colors.muted },
  surprise: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    backgroundColor: colors.card,
  },
  pressed: { opacity: 0.8 },
  surpriseText: { fontFamily: fonts.label, fontSize: 15, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textAlign: 'center' },
  label: { fontFamily: fonts.label, fontSize: 13, color: colors.ink },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 26,
  },
  tileOn: { borderColor: colors.accent },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 36, height: 36, padding: 3, borderRadius: 18, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: colors.ink },
  swatchFill: { flex: 1, borderRadius: 14 },
});

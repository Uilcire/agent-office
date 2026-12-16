// Picking a teammate's look, ported from the web app's src/components/Look.tsx:
// a live preview of them at their desk, a big "Surprise me" button, and the
// character and signature color pickers.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { CHARACTERS, type AvatarConfig } from '../../../shared/types';
import { heroName } from '../../../shared/heroes';
import { COLOR_CHOICES, randomAvatar } from '../core/avatar';
import { HeroSprite } from '../pixel/character';
import { WindowArt } from '../pixel/props';
import { PixelCanvas } from '../pixel/sprite';
import { DeskArt } from '../screens/OfficeScreen';
import { colors, fonts, LINE } from './theme';

const STAGE_SCALE = 5;

/** The teammate at a desk in a slice of the office, with their name on the desk. */
export function LookPreview({
  look,
  name,
  role,
  sign = 'Now hiring',
}: {
  look: AvatarConfig;
  name: string;
  role: string;
  /** The sign on the wall. */
  sign?: string;
}) {
  const s = STAGE_SCALE;
  return (
    <View style={styles.stage}>
      <View style={styles.stageWall} />
      <View style={styles.stageLedge} />
      <View style={styles.stageWindow}>
        <PixelCanvas width={30} height={24} scale={2}>
          <WindowArt hour={12} />
        </PixelCanvas>
      </View>
      <View style={styles.stageSign}>
        <Text style={styles.stageSignText}>{sign}</Text>
      </View>
      <View style={{ width: 40 * s, height: 40 * s, alignSelf: 'center', marginTop: 34 }}>
        <DeskArt bot={{ id: 'preview', avatar: look }} busy={false} scale={s} />
        <View style={[styles.plate, { top: 29 * s, height: 9 * s, left: 3 * s, right: 3 * s }]}>
          <Text style={styles.plateName} numberOfLines={1}>
            {name || 'New teammate'}
          </Text>
          <Text style={styles.plateRole} numberOfLines={1}>
            {role || 'No job yet'}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** The very large shuffle button. */
export function SurpriseButton({ onShuffle, hint = true }: { onShuffle: () => void; hint?: boolean }) {
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        onPress={onShuffle}
        style={({ pressed }) => [styles.surprise, pressed && styles.pressed]}
      >
        <Svg width={68} height={36} viewBox="0 0 17 9">
          <Path fill={colors.ink} d="M0 1h8v8h-8z" />
          <Path fill="#fffaf0" d="M1 2h6v6h-6z" />
          <Path fill={colors.ink} d="M2 3h1v1h-1zM5 6h1v1h-1zM9 0h8v8h-8z" />
          <Path fill="#fffaf0" d="M10 1h6v6h-6z" />
          <Path fill={colors.ink} d="M11 2h1v1h-1zM14 2h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1z" />
        </Svg>
        <Text style={styles.surpriseText}>Surprise me</Text>
      </Pressable>
      {hint && <Text style={styles.hint}>Shuffles the character and color.</Text>}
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
                accessibilityLabel={heroName(character)}
                onPress={() => set({ character })}
                style={[styles.tile, on && styles.tileOn]}
              >
                <HeroSprite config={{ ...look, character }} crop="face" px={3} />
                <Text style={styles.tileText} numberOfLines={2}>
                  {heroName(character)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Group>

      <Group label="Signature color">
        <Swatches what="color" choices={COLOR_CHOICES} value={look.color} onPick={(color) => set({ color })} />
        <Text style={styles.hint}>Worn on their clothes, and used for them in chat.</Text>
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
    height: 280,
    overflow: 'hidden',
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.floor,
  },
  stageWall: { position: 'absolute', top: 0, left: 0, right: 0, height: 150, backgroundColor: colors.wall },
  stageLedge: {
    position: 'absolute',
    top: 150,
    left: 0,
    right: 0,
    height: 14,
    backgroundColor: colors.baseboard,
    borderTopWidth: 4,
    borderBottomWidth: 4,
    borderColor: colors.ink,
  },
  stageWindow: { position: 'absolute', top: 14, left: 14 },
  stageSign: {
    position: 'absolute',
    top: 18,
    right: 14,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.yellow,
  },
  stageSignText: { fontFamily: fonts.label, fontSize: 11, color: colors.ink, textTransform: 'uppercase' },
  plate: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  plateName: { fontFamily: fonts.label, fontSize: 12, color: '#fffaf0' },
  plateRole: { fontFamily: fonts.body, fontSize: 14, lineHeight: 17, color: '#f6d6a4' },
  surprise: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    minHeight: 76,
    paddingHorizontal: 16,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.yellow,
    shadowColor: colors.ink,
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 0,
  },
  pressed: { transform: [{ translateX: 2 }, { translateY: 2 }], shadowOffset: { width: 2, height: 2 } },
  surpriseText: { fontFamily: fonts.label, fontSize: 18, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 14, color: colors.muted, textAlign: 'center' },
  label: { fontFamily: fonts.label, fontSize: 11, color: colors.ink, textTransform: 'uppercase' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    flexGrow: 1,
    flexBasis: '22%',
    alignItems: 'center',
    gap: 2,
    paddingTop: 6,
    paddingBottom: 4,
    borderWidth: LINE,
    borderColor: colors.ink,
    backgroundColor: colors.card,
  },
  tileOn: { backgroundColor: colors.yellow, borderColor: colors.ink, transform: [{ translateY: -2 }] },
  tileText: { fontFamily: fonts.label, fontSize: 11, lineHeight: 14, color: colors.ink, textAlign: 'center', paddingHorizontal: 2 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 36, height: 36, padding: 3, borderWidth: LINE, borderColor: colors.ink, backgroundColor: colors.card },
  swatchOn: { backgroundColor: colors.ink },
  swatchFill: { flex: 1 },
});

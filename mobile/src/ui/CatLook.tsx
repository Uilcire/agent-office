// Picking a teammate's look, ported from the web app's src/components/CatLook.tsx:
// a live preview of the cat at its desk, a big "Surprise me" button, and the
// breed, coat, eyes, collar and extra pickers.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { BREEDS, CAT_EXTRAS, type AvatarConfig } from '../../../shared/types';
import { COAT_CHOICES, COLLAR_CHOICES, EXTRA_LABELS, EYE_CHOICES, randomAvatar } from '../core/avatar';
import { CatSprite, breedName } from '../pixel/character';
import { WindowArt } from '../pixel/props';
import { PixelCanvas } from '../pixel/sprite';
import { DeskArt } from '../screens/OfficeScreen';
import { Chip } from './controls';
import { colors, fonts, LINE } from './theme';

const STAGE_SCALE = 5;

/** The cat at a desk in a slice of the office, with its name on the desk. */
export function LookPreview({
  look,
  name,
  role,
  sign = 'Up for adoption',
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
      {hint && <Text style={styles.hint}>Shuffles the breed, coat, collar and extra.</Text>}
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

/** Every control for a cat's look. */
export function LookPickers({ look, onChange }: { look: AvatarConfig; onChange: (look: AvatarConfig) => void }) {
  const set = (part: Partial<AvatarConfig>) => onChange({ ...look, ...part });
  return (
    <View style={{ gap: 14 }}>
      <Group label="Breed">
        <View style={styles.tiles}>
          {BREEDS.map((breed) => {
            const on = look.breed === breed;
            return (
              <Pressable
                key={breed}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={breedName(breed)}
                // A new breed starts in its own colors.
                onPress={() => set({ breed, coat: '', eyes: '' })}
                style={[styles.tile, on && styles.tileOn]}
              >
                <CatSprite config={{ ...look, breed, coat: '', eyes: '', extra: 'none' }} crop="face" px={2} />
                <Text style={styles.tileText} numberOfLines={2}>
                  {breedName(breed)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Group>

      <Group label="Coat">
        <View style={styles.row}>
          <Chip label="Breed colors" on={look.coat === ''} onPress={() => set({ coat: '', eyes: '' })} />
        </View>
        <Swatches what="coat" choices={COAT_CHOICES} value={look.coat} onPick={(coat) => set({ coat })} />
      </Group>

      <Group label="Eyes">
        <Swatches what="eyes" choices={EYE_CHOICES} value={look.eyes} onPick={(eyes) => set({ eyes })} />
      </Group>

      <Group label="Collar">
        <Swatches what="collar" choices={COLLAR_CHOICES} value={look.collar} onPick={(collar) => set({ collar })} />
        <Text style={styles.hint}>Their signature color, in the office and in chat.</Text>
      </Group>

      <Group label="Extra">
        <View style={styles.row}>
          {CAT_EXTRAS.map((extra) => (
            <Chip key={extra} label={EXTRA_LABELS[extra]} on={look.extra === extra} onPress={() => set({ extra })} />
          ))}
        </View>
      </Group>
    </View>
  );
}

/** A new random look, different from the current one. */
export function shuffled(look: AvatarConfig): AvatarConfig {
  for (let i = 0; i < 5; i++) {
    const next = randomAvatar();
    if (next.breed !== look.breed) return next;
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
  stageSignText: { fontFamily: fonts.label, fontSize: 10, color: colors.ink, textTransform: 'uppercase' },
  plate: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  plateName: { fontFamily: fonts.label, fontSize: 12, color: '#fffaf0' },
  plateRole: { fontFamily: fonts.body, fontSize: 17, lineHeight: 18, color: '#f6d6a4' },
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
  hint: { fontFamily: fonts.body, fontSize: 17, color: colors.muted, textAlign: 'center' },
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
  tileText: { fontFamily: fonts.label, fontSize: 7, lineHeight: 9, color: colors.ink, textAlign: 'center', paddingHorizontal: 2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  swatch: { width: 36, height: 36, padding: 3, borderWidth: LINE, borderColor: colors.ink, backgroundColor: colors.card },
  swatchOn: { backgroundColor: colors.ink },
  swatchFill: { flex: 1 },
});

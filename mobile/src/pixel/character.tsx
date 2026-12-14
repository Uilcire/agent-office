// Ported from the web app's src/pixel/character.tsx (same drawings, react-native-svg).
// The pixel-art person: one body, plus hair and accessory layers picked by
// each teammate's AvatarConfig.

import { View } from "react-native";
import Svg from "react-native-svg";

import type { AvatarConfig } from "../../../shared/types";
import { BACKDROP_COLORS, HAIR_COLORS, SHIRT_COLORS, SKIN_TONES, at } from "../core/avatar";
import { INK, Pixels, darken, lighten, mix, stack, type Grid } from "./sprite";

export const CHARACTER_WIDTH = 16;
export const CHARACTER_HEIGHT = 22;
/** Rows from the top that show when the person sits behind a desk or table. */
export const SEATED_ROWS = 18;

// Palette keys: o outline, s skin, c cheek, e eye, m mouth, t shirt,
// T shirt shade, p trousers, b shoes, h hair, i hair shine.
const BODY: Grid = [
  "................",
  "................",
  "................",
  "....oooooooo....",
  "...osssssssso...",
  "..osssssssssso..",
  "..osssssssssso..",
  "..osssssssssso..",
  "..ossessssesso..",
  "..ossessssesso..",
  "..oscsssssscso..",
  "..ossssmmsssso..",
  "...osssssssso...",
  "....oooooooo....",
  "...otttssttto...",
  "..otttttttttto..",
  "..otottttttoto..",
  "..osoTTTTTToso..",
  "..oooppppppooo..",
  "....oppooppo....",
  "...obbboobbbo...",
  "...oooooooooo...",
];

const SHORT: Grid = [
  "................",
  "................",
  "....oooooooo....",
  "...ohhiihhhho...",
  "..ohhhhhhhhhho..",
  "..ohhhhhhhhhho..",
  "..ohhh....hhho..",
  "..oh........ho..",
];

const BOB: Grid = [
  "................",
  "................",
  "....oooooooo....",
  "...ohhiihhhho...",
  ".oohhhhhhhhhhoo.",
  ".ohhhhhhhhhhhho.",
  ".ohhhh....hhhho.",
  ".ohh........hho.",
  ".ohh........hho.",
  ".ohh........hho.",
  ".ohh........hho.",
  ".ohh........hho.",
  ".ohh........hho.",
  ".ooo........ooo.",
];

const BUN_TOP: Grid = ["......oooo......", ".....ohiiho.....", "....oohhhhoo...."];

const SPIKY: Grid = [
  "................",
  "...o..o..o..o...",
  "..ohoohoohooho..",
  "..ohhhhhhhhhho..",
  "..ohhihhhhhhho..",
  "..ohhhhhhhhhho..",
  "..ohh.h..h.hho..",
  "..oh........ho..",
];

const CURLY: Grid = [
  "................",
  "....oo.oo.oo....",
  "..oohhohhohhoo..",
  ".ohhhhhhhhhhhho.",
  "ohhihhhhhhhihhho",
  "ohhhhhhihhhhhhho",
  "ohhhh......hhhho",
  ".ohh........hho.",
  ".oho........oho.",
];

const SWOOP: Grid = [
  "................",
  "................",
  "....oooooooo....",
  "...ohhhiihhho...",
  "..ohhhhhhhhhho..",
  "..ohhhhhhhhhho..",
  "..ohhhhhhh..ho..",
  "..ohhhh.....ho..",
  "..oh............",
];

const TAIL: Grid = [
  "................",
  "................",
  "................",
  "................",
  "..............o.",
  "..............ho",
  "..............ho",
  "..............ho",
  "..............ho",
  "..............ho",
  "..............o.",
];

// In the same order as HAIR_STYLES in src/avatar.ts.
const HAIR: Grid[] = [SHORT, BOB, stack(SHORT, BUN_TOP), SPIKY, CURLY, [], SWOOP, stack(SHORT, TAIL)];

// Accessory keys: o outline, w lens, k headband, a ear cup, r bow, y knot.
const GLASSES: Grid = [
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "................",
  "....ooo..ooo....",
  "...oo.woow.oo...",
  "....o.w..w.o....",
  "....ooo..ooo....",
];

const HEADPHONES: Grid = [
  "................",
  "....kkkkkkkk....",
  "..kkk......kkk..",
  ".kk..........kk.",
  ".k............k.",
  ".k............k.",
  "ooo..........ooo",
  "oaa..........aao",
  "oaa..........aao",
  "oaa..........aao",
  "ooo..........ooo",
];

const BOW_TIE: Grid = [
  ...Array<string>(15).fill("................"),
  ".....rryyrr.....",
  ".....r....r.....",
];

// In the same order as ACCESSORIES in src/avatar.ts.
const EXTRAS: Grid[] = [[], GLASSES, HEADPHONES, BOW_TIE];

const gridCache = new Map<string, Grid>();

function gridFor(config: AvatarConfig, rows: number): Grid {
  const key = `${config.hairStyle % HAIR.length}/${config.accessory % EXTRAS.length}/${rows}`;
  let grid = gridCache.get(key);
  if (!grid) {
    grid = stack(BODY, at(HAIR, config.hairStyle), at(EXTRAS, config.accessory)).slice(0, rows);
    gridCache.set(key, grid);
  }
  return grid;
}

function paletteFor(config: AvatarConfig): Record<string, string> {
  const skin = at(SKIN_TONES, config.skin);
  const hair = at(HAIR_COLORS, config.hairColor);
  const shirt = at(SHIRT_COLORS, config.shirt);
  return {
    o: INK,
    s: skin,
    c: mix(skin, "#ff5a4d", 0.32),
    e: INK,
    m: darken(skin, 0.45),
    t: shirt,
    T: darken(shirt, 0.18),
    p: "#4a5578",
    b: "#fffaf0",
    h: hair,
    i: lighten(hair, 0.3),
    w: "#ffffff",
    k: "#56505e",
    a: "#ff7a59",
    r: "#d93a40",
    y: "#ffc94d",
  };
}

/** The person, for placing inside a pixel canvas. `seated` leaves out the legs. */
export function Character({ config, x = 0, y = 0, seated = false }: { config: AvatarConfig; x?: number; y?: number; seated?: boolean }) {
  return <Pixels grid={gridFor(config, seated ? SEATED_ROWS : CHARACTER_HEIGHT)} palette={paletteFor(config)} x={x} y={y} />;
}

/**
 * A square portrait: head and shoulders on a colored backdrop, with an ink
 * border. A size that is a multiple of 16 keeps every pixel the same width.
 */
export function Avatar({ config, size = 48 }: { config: AvatarConfig; size?: number }) {
  const border = size >= 64 ? 3 : 2;
  return (
    <View
      style={{
        width: size + border * 2,
        height: size + border * 2,
        borderWidth: border,
        borderColor: INK,
        borderRadius: 4,
        backgroundColor: at(BACKDROP_COLORS, config.shirt),
        overflow: "hidden",
      }}
    >
      <Svg width={size} height={size} viewBox="0 1 16 16">
        <Character config={config} seated />
      </Svg>
    </View>
  );
}

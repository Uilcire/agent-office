// Ported from the web app's src/pixel/character.tsx (same drawings, react-native-svg).
// Keep the two in step.
//
// The pixel-art cat every teammate is drawn as. A cat is built as a grid of
// characters (one per pixel), from layers picked by its breed: ears, skull,
// body, tail, coat pattern, face, then any extra it wears. Every row is drawn
// as its left half and mirrored, and a last pass closes the outline.

import { AccessibilityInfo, View } from "react-native";
import Svg from "react-native-svg";

import { useEffect, useState } from "react";
import type { AvatarConfig, Breed, CatExtra } from "../../../shared/types";
import { nextIdle, type CatPose } from "../../../shared/catIdle";
import { normalizeAvatar } from "../../../shared/avatar";
import { INK, Pixels, mix, type Grid } from "./sprite";

export type CatMood = "awake" | "happy" | "asleep";
/** full: the whole cat. seated: cut at the desk, paws up on its edge. face: head only. */
export type CatCrop = "full" | "seated" | "face";

export const CAT_SIZE = 28;
/** Size of each crop in pixel units. */
export const CROP_SIZE: Record<CatCrop, { width: number; height: number }> = {
  full: { width: 28, height: 28 },
  seated: { width: 28, height: 25 },
  face: { width: 20, height: 17 },
};

type Half = string[];

const P12 = "pppppppppppp";
const Q12 = "qqqqqqqqqqqq";
const S = "....offfffff";

// Keys: o outline, f fur, F fur shade, P paws, i inner ear, c collar.
// Rows 0-4 ears, 5-15 head, 16-27 body. Each row is the left 12 pixels.
const EARS: Record<string, Half> = {
  std: ["............", ".....oo.....", "....ofio....", "....ofiio...", "....offfoooo"],
  tuft: [".....o......", "....ofo.....", "....ofio....", "....ofiio...", "....offfoooo"],
  small: ["............", "............", ".....oo.....", "....ofio....", "....offooooo"],
  fold: ["............", "............", "............", "....oooo....", "....oFFooooo"],
  big: ["...oo.......", "...ofo......", "...ofio.....", "...ofiio....", "...ooffiiooo"],
};

const SKULL: Record<string, Half> = {
  std: [S, S, S, S, S, S, S, S, S, ".....offffff", "......oooooo"],
  round: [S, "...offffffff", "...offffffff", "...offffffff", "..offfffffff", "..offfffffff", "..offfffffff", "..offfffffff", "...offffffff", "....offfffff", ".....ooooooo"],
  fluffy: [S, "...offffffff", "...offffffff", "..offfffffff", "...offffffff", "..offfffffff", "...offffffff", "..offfffffff", "...offffffff", "....offfffff", ".....ooooooo"],
  wedge: [S, S, S, S, S, S, ".....offffff", ".....offffff", "......offfff", "......offfff", ".......ooooo"],
};

const BODY: Record<string, Half> = {
  std: [".....occcccc", "....offfffff", "....offfffff", "...offffffff", "...offffffff", "...offffffff", "...offffffff", "...offfFfffF", "...offfFfffF", "...offfFfffF", "...offfFPPPF", "...ooooooooo"],
  slim: ["......occccc", ".....offffff", ".....offffff", "....offfffff", "....offfffff", "....offfffff", "....offfffff", "....offFfffF", "....offFfffF", "....offFfffF", "....offFPPPF", "....oooooooo"],
  fluffy: [".....occcccc", "...offffffff", "....offfffff", "..offfffffff", "...offffffff", "..offfffffff", "...offffffff", "..offffFfffF", "...offfFfffF", "..offffFfffF", "..offffFPPPF", "..oooooooooo"],
};

/** At a desk the front paws come up to rest on the desk edge (rows 22-24). */
const PAWS: Record<number, string> = { 22: ".......ooooo", 23: "......oPPPPo", 24: "......oPPPPo" };

// Tails sit behind the body, to the right, and are not mirrored.
// a base, A tip, r ring: each is recolored by the coat pattern.
const TAIL: Record<string, { x: number; y: number; g: string[] }> = {
  std: { x: 1, y: 16, g: [".oo.", "oAAo", "oAAo", "aaao", "rrro", "aao.", "rro.", "aao.", "rro.", "aao.", "rro.", "ooo."] },
  thin: { x: 1, y: 15, g: [".o..", "oAo.", "oAo.", "oao.", "ao..", "ro..", "ao..", "ro..", "ao..", "ro..", "ao..", "ro..", "oo.."] },
  fluffy: { x: 1, y: 15, g: [".ooo.", "oAAAo", "oAAAo", "oaAAo", "aaaao", "aarro", "rrro.", "aao..", "rro..", "aao..", "rro..", "aao..", "ooo.."] },
  bob: { x: 1, y: 22, g: ["oo..", "AAo.", "AAo.", "oo.."] },
};

// l closed eye, e iris, k pupil, n nose, m mouth, u blush.
const FACE: Record<CatMood, Record<number, string>> = {
  awake: { 8: "......eee...", 9: "......eke...", 10: "......eke..." },
  happy: { 9: ".......l....", 10: "......l.l..." },
  asleep: { 9: "......l.l...", 10: ".......l...." },
};

/** Idle poses: eyes shut for a blink or a yawn, and a mouth open wide. */
const BLINK: Record<number, string> = { 9: "......lll..." };
const YAWN: Record<string, Record<number, string>> = {
  std: { 12: "..........kk", 13: "..........kn" },
  flat: { 11: "..........kk", 12: "..........kn" },
};
/** For an ear twitch one ear drops for a moment, to this ear shape. */
const TWITCH: Record<string, string> = { std: "small", tuft: "small", small: "std", fold: "small", big: "std" };

const SNOUT: Record<string, Record<number, string>> = {
  std: { 11: ".....uu....n", 12: "..........m." },
  flat: { 10: "...........n", 11: ".....uu...m." },
};

// Coat patterns only ever recolor fur. w white, p and q pattern colors, s skin fold.
interface Pattern {
  L?: Record<number, string>;
  /** The right half, when it differs from the left. */
  R?: Record<number, string>;
  tail?: { a?: string; A?: string; r?: string };
  paw?: string;
}

const PATTERNS: Record<string, Pattern> = {
  solid: {},
  tabby: {
    L: { 5: ".......p.p..", 6: "..pppp.p.p..", 11: ".........www", 12: "..ppppp.wwww", 13: "........wwww", 14: ".........www", 17: ".........www", 18: "..........ww", 19: "...ppp......", 21: "...pp.......", 23: "...ppp......", 25: "...pp......." },
    tail: { A: "p", r: "p" },
  },
  tuxedo: {
    L: { 9: "...........w", 10: "...........w", 11: ".........www", 12: "........wwww", 13: "........wwww", 14: ".........www", 17: "........wwww", 18: "........wwww", 19: ".........www", 20: "..........ww" },
    tail: { A: "w" },
    paw: "w",
  },
  points: {
    L: { 0: P12, 1: P12, 2: P12, 3: P12, 4: "...ppppp....", 10: "..........pp", 11: ".........ppp", 12: "........pppp", 13: "........pppp", 14: ".........ppp" },
    tail: { a: "p", A: "p", r: "p" },
    paw: "p",
  },
  calico: {
    L: { 0: P12, 1: P12, 2: P12, 3: P12, 4: "...ppppp....", 5: ".....pppppp.", 6: ".....ppppp..", 7: ".....pppp...", 8: ".....ppp....", 9: ".....pp.....", 19: "...ppppp....", 20: "...pppp.....", 21: "...ppp......" },
    R: { 0: Q12, 1: Q12, 2: Q12, 3: Q12, 4: "...qqqqq....", 5: ".....qqqq...", 6: ".....qqq....", 7: ".....qq.....", 17: "....qqqq....", 18: "....qqq.....", 24: "...qqq......", 25: "...qqqq.....", 26: "...qqq......" },
    tail: { a: "q", A: "p", r: "q" },
  },
  spots: {
    L: { 5: ".......p.p..", 7: ".....p....p.", 11: ".........www", 12: ".....p..wwww", 13: "......p.wwww", 14: ".........www", 17: ".........www", 18: ".....p....ww", 19: "....p..p....", 21: ".....p......", 23: "....p......." },
    tail: { A: "p", r: "p" },
  },
  skin: { L: { 5: ".......s.s.s", 6: "........s.s.", 13: "......s.....", 17: "........ssss", 19: ".....s......" }, tail: {} },
};

// b bell, x and y bow, g frames, d headband, c ear cup.
const EXTRAS: Record<CatExtra, Record<number, string>> = {
  none: {},
  bell: { 16: "...........b", 17: "...........b" },
  bow: { 15: ".........x..", 16: ".........xxy", 17: ".........x.." },
  glasses: { 7: "......ggg...", 8: ".....g...g..", 9: ".....g...ggg", 10: ".....g...g..", 11: "......ggg..." },
  headphones: { 3: ".........ddd", 4: "...d........", 5: "...d........", 6: "...d........", 7: "..ooo.......", 8: ".occo.......", 9: ".occo.......", 10: ".occo.......", 11: "..ooo......." },
};

interface BreedArt {
  name: string;
  ears: keyof typeof EARS;
  skull: keyof typeof SKULL;
  body: keyof typeof BODY;
  tail: keyof typeof TAIL;
  pat: keyof typeof PATTERNS;
  snout?: keyof typeof SNOUT;
  fur: string;
  p?: string;
  q?: string;
  w?: string;
  eyes: string;
}

export const BREED_ART: Record<Breed, BreedArt> = {
  ginger: { name: "Ginger tabby", ears: "std", skull: "std", body: "std", tail: "std", pat: "tabby", fur: "#f4a85c", p: "#d87a30", w: "#fff3df", eyes: "#3f9a5f" },
  tuxedo: { name: "Tuxedo", ears: "std", skull: "std", body: "std", tail: "std", pat: "tuxedo", fur: "#3d3846", w: "#ffffff", eyes: "#f6cf4f" },
  siamese: { name: "Siamese", ears: "big", skull: "wedge", body: "slim", tail: "thin", pat: "points", fur: "#f5e6cc", p: "#6a4a3c", eyes: "#3f93e0" },
  calico: { name: "Calico bobtail", ears: "std", skull: "std", body: "std", tail: "bob", pat: "calico", fur: "#fff8ec", p: "#f29a4a", q: "#4b3f49", eyes: "#c9942e" },
  mainecoon: { name: "Maine Coon", ears: "tuft", skull: "fluffy", body: "fluffy", tail: "fluffy", pat: "tabby", fur: "#a8774c", p: "#6c482e", w: "#f3dfc2", eyes: "#e0bd3c" },
  scottish: { name: "Scottish Fold", ears: "fold", skull: "round", body: "std", tail: "std", pat: "tabby", fur: "#cfc9d6", p: "#9c94a8", w: "#ffffff", eyes: "#e59a34" },
  sphynx: { name: "Sphynx", ears: "big", skull: "wedge", body: "slim", tail: "thin", pat: "skin", fur: "#f1c4b0", eyes: "#2fa8a0" },
  persian: { name: "Persian", ears: "small", skull: "fluffy", body: "fluffy", tail: "fluffy", pat: "solid", snout: "flat", fur: "#fdf8f0", eyes: "#e08a35" },
  bombay: { name: "Bombay", ears: "std", skull: "std", body: "std", tail: "std", pat: "solid", fur: "#3a3542", eyes: "#ffd447" },
  bengal: { name: "Bengal", ears: "std", skull: "std", body: "slim", tail: "thin", pat: "spots", fur: "#e4b06a", p: "#7b4f2a", w: "#f8e8c8", eyes: "#4fa66b" },
  ragdoll: { name: "Ragdoll", ears: "std", skull: "fluffy", body: "fluffy", tail: "fluffy", pat: "points", fur: "#f7efe2", p: "#8b7a7c", eyes: "#4a98e6" },
  british: { name: "British Blue", ears: "small", skull: "round", body: "std", tail: "std", pat: "solid", fur: "#8e9ab0", eyes: "#f0a23a" },
};

export function breedName(breed: Breed): string {
  return BREED_ART[breed].name;
}

/** The fur color a cat shows: its own coat, or the breed's. */
export function furOf(config: AvatarConfig): string {
  return config.coat || BREED_ART[config.breed].fur;
}

/** The soft backdrop behind a portrait: the collar color, washed out. */
export function tintOf(config: AvatarConfig): string {
  return mix(config.collar, "#ffffff", 0.72);
}

const W = 28;
const H = 28;
const OX = 2;
const A = OX;
const Z = OX + 23;

/** The shape of a cat: which pixel gets which key. Depends on breed, mood, extra and crop only. */
function shapeOf(breed: Breed, mood: CatMood, extra: CatExtra, crop: CatCrop, pose: CatPose): Grid {
  const b = BREED_ART[breed];
  const g: string[][] = Array.from({ length: H }, () => new Array<string>(W).fill("."));
  const face = crop === "face";
  const body = BODY[b.body];

  if (!face) {
    // The tail starts one pixel outside the body's lower edge.
    const t = TAIL[b.tail];
    // A flick swings the tail out and up by a pixel.
    const flick = pose === "tail" ? 1 : 0;
    const tx = OX + 23 - body[8].indexOf("o") + t.x + flick;
    t.g.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] !== "." && tx + i < W) g[t.y + j - flick][tx + i] = row[i];
    });
  }

  const mirror = (y: number, row: string) => {
    for (let x = 0; x < 12; x++)
      if (row[x] !== ".") {
        g[y][A + x] = row[x];
        g[y][Z - x] = row[x];
      }
  };
  [...EARS[b.ears], ...SKULL[b.skull], ...body].forEach((row, y) => mirror(y, row));
  if (crop === "seated") for (const [y, row] of Object.entries(PAWS)) mirror(Number(y), row);
  if (pose === "ear") {
    // Only the cat's right ear (on the left of the picture) twitches.
    EARS[TWITCH[b.ears]].forEach((row, y) => {
      for (let x = 0; x < 12; x++) g[y][A + x] = row[x];
    });
  }

  const pat = PATTERNS[b.pat];
  const left = pat.L ?? {};
  const right = pat.R ?? left;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < 12; x++) {
      const l = left[y]?.[x];
      const r = right[y]?.[x];
      if (l && l !== "." && (g[y][A + x] === "f" || g[y][A + x] === "F")) g[y][A + x] = l;
      if (r && r !== "." && (g[y][Z - x] === "f" || g[y][Z - x] === "F")) g[y][Z - x] = r;
    }
  }

  const stamp = (rows: Record<number, string>, inside: boolean) => {
    for (const [key, row] of Object.entries(rows)) {
      const y = Number(key);
      for (let x = 0; x < 12; x++) {
        if (row[x] === ".") continue;
        if (inside && (g[y][A + x] === "." || g[y][A + x] === "o")) continue;
        g[y][A + x] = row[x];
        g[y][Z - x] = row[x];
      }
    }
  };
  const shut = pose === "blink" || pose === "yawn";
  stamp(shut && mood === "awake" ? BLINK : FACE[mood], true);
  stamp(SNOUT[b.snout ?? "std"], true);
  if (pose === "yawn") stamp(YAWN[b.snout ?? "std"], true);
  stamp(EXTRAS[extra], false);

  // Close any gap in the outline.
  const edge: [number, number][] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (g[y][x] !== ".") continue;
      const near = [g[y][x - 1], g[y][x + 1], g[y - 1]?.[x], g[y + 1]?.[x]];
      if (near.some((p) => p !== undefined && p !== "." && p !== "o")) edge.push([x, y]);
    }
  for (const [x, y] of edge) g[y][x] = "o";

  const x0 = face ? OX + 2 : 0;
  const { width, height } = CROP_SIZE[crop];
  return g.slice(0, height).map((row) => row.slice(x0, x0 + width).join(""));
}

const shapeCache = new Map<string, Grid>();

function shapeFor(breed: Breed, mood: CatMood, extra: CatExtra, crop: CatCrop, pose: CatPose = "none"): Grid {
  const key = `${breed}/${mood}/${extra}/${crop}/${pose}`;
  let grid = shapeCache.get(key);
  if (!grid) {
    grid = shapeOf(breed, mood, extra, crop, pose);
    shapeCache.set(key, grid);
  }
  return grid;
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** The colors for every key in a cat's grid. */
function paletteFor(config: AvatarConfig): Record<string, string> {
  const b = BREED_ART[config.breed];
  const pat = PATTERNS[b.pat];
  const coat = config.coat;
  const fur = coat || b.fur;
  // A new coat on a striped, spotted or pointed breed recolors the pattern to match.
  const recolor = coat !== "" && (b.pat === "tabby" || b.pat === "spots" || b.pat === "points");
  const p = recolor ? mix(fur, INK, b.pat === "points" ? 0.6 : 0.32) : (b.p ?? mix(fur, INK, 0.3));
  const [r, g, bl] = rgb(fur);
  const dark = r * 0.299 + g * 0.587 + bl * 0.114 < 110;
  const collar = config.collar;
  const pal: Record<string, string> = {
    o: INK,
    f: fur,
    F: mix(fur, INK, 0.12),
    s: mix(fur, "#b0503c", 0.22),
    w: b.w ?? "#fffaf0",
    p,
    q: b.q ?? INK,
    i: "#f7a8a0",
    e: config.eyes || b.eyes,
    k: INK,
    l: dark ? mix(fur, "#ffffff", 0.6) : INK,
    n: "#f08a8a",
    m: dark ? mix(fur, "#ffffff", 0.45) : mix(fur, INK, 0.7),
    u: mix(fur, "#ff6f61", dark ? 0.3 : 0.38),
    c: collar,
    x: collar,
    y: mix(collar, INK, 0.3),
    b: "#ffd34d",
    d: "#56505e",
    g: dark ? "#fff1d6" : INK,
  };
  const tail = pat.tail ?? {};
  pal.a = pal[tail.a ?? "f"];
  pal.A = pal[tail.A ?? "f"];
  pal.r = pal[tail.r ?? "f"];
  pal.P = pal[pat.paw ?? "f"];
  return pal;
}

/** A look that may have been stored before the office turned into cats. */
function safe(config: AvatarConfig): AvatarConfig {
  return config && BREED_ART[config.breed] ? config : normalizeAvatar(config, "");
}

/** Whether the phone asks for reduced motion, kept up to date. */
let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((on) => (reduceMotion = on));
AccessibilityInfo.addEventListener("reduceMotionChanged", (on) => (reduceMotion = on));

function prefersStillness(): boolean {
  return reduceMotion;
}

/**
 * Now and then, a small idle action (see shared/catIdle.ts) for a cat that is
 * awake or asleep. A happy cat is busy talking, so it gets none.
 */
export function useIdlePose(enabled: boolean, mood: CatMood): CatPose {
  const [pose, setPose] = useState<CatPose>("none");
  useEffect(() => {
    setPose("none");
    if (!enabled || mood === "happy" || prefersStillness()) return;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        fn();
      }, ms);
      timers.add(timer);
    };
    const schedule = () => {
      const action = nextIdle(mood === "asleep");
      let at = action.wait;
      for (const [frame, ms] of action.frames) {
        later(() => setPose(frame), at);
        at += ms;
      }
      later(() => {
        setPose("none");
        schedule();
      }, at);
    };
    schedule();
    return () => timers.forEach(clearTimeout);
  }, [enabled, mood]);
  return pose;
}

/** The cat, for placing inside a pixel canvas at (x, y). With `idle`, it blinks, twitches and stretches now and then. */
export function Cat({
  config,
  mood = "awake",
  crop = "full",
  x = 0,
  y = 0,
  idle = false,
  pose: fixed,
}: {
  config: AvatarConfig;
  mood?: CatMood;
  crop?: CatCrop;
  x?: number;
  y?: number;
  idle?: boolean;
  /** Hold one pose instead of the idle ones. */
  pose?: CatPose;
}) {
  const look = safe(config);
  const idlePose = useIdlePose(idle && fixed === undefined, mood);
  const pose = fixed ?? idlePose;
  // A stretch: the cat rises a pixel with its eyes shut happily.
  const stretch = pose === "stretch";
  return (
    <Pixels
      grid={shapeFor(look.breed, stretch ? "happy" : mood, look.extra, crop, stretch ? "none" : pose)}
      palette={paletteFor(look)}
      x={x}
      y={stretch ? y - 1 : y}
    />
  );
}

/** A cat on its own, `px` screen pixels per pixel unit. */
export function CatSprite({
  config,
  mood = "awake",
  crop = "full",
  px = 4,
}: {
  config: AvatarConfig;
  mood?: CatMood;
  crop?: CatCrop;
  px?: number;
}) {
  const { width, height } = CROP_SIZE[crop];
  return (
    <Svg width={width * px} height={height * px} viewBox={`0 0 ${width} ${height}`}>
      <Cat config={config} mood={mood} crop={crop} />
    </Svg>
  );
}

/**
 * A square portrait: the cat's face on its collar's tint, with an ink border.
 * The face fills 20 of 22 units across, so a size that is a multiple of 22
 * keeps every pixel the same width.
 */
export function Avatar({ config, size = 44, mood = "awake" }: { config: AvatarConfig; size?: number; mood?: CatMood }) {
  const look = safe(config);
  const border = size >= 66 ? 4 : 3;
  return (
    <View style={{ width: size + border * 2, height: size + border * 2, borderWidth: border, borderColor: INK, backgroundColor: tintOf(look) }}>
      <Svg width={size} height={size} viewBox="0 0 22 22">
        <Cat config={look} mood={mood} crop="face" x={1} y={5} />
      </Svg>
    </View>
  );
}

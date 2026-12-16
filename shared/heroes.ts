// The pixel game characters a teammate can be drawn as. Shared by the web app
// and the phone app, which each turn the grid into SVG in their own
// pixel/character.tsx.
//
// Every character is a 14 x 18 fill grid: either the human base with overlay
// layers (hair, beard, hat, clothes) or a grid drawn by hand. A one-pixel ink
// outline and a darker right edge are added afterwards, so the finished sprite
// is 16 x 20. One character per pixel; "." is empty.

import type { Character } from "./types";

export const HERO_WIDTH = 16;
export const HERO_HEIGHT = 20;
/** Rows that show when a character sits behind a desk or table (down to the hands). */
export const SEATED_ROWS = 17;
/** Rows that show in a portrait: hat, head and chin. */
export const FACE_ROWS = 14;

export type HeroMood = "awake" | "happy" | "asleep";
/** blink and yawn change the face; the others are drawn by moving the sprite. */
export type HeroPose = "none" | "blink" | "ear" | "tail" | "yawn" | "stretch";
/** full: the whole character. seated: cut at the desk. face: head only. */
export type HeroCrop = "full" | "seated" | "face";

export const INK = "#2b2433";

const BASE = [
  "..............", "..............", "..............", "..............",
  "...ssssssss...", "...ssssssss...", "...ssssssss...",
  "..sssessesss..", "..sssessesss..",
  "...ssssssss...", "...sssmmsss...", "....ssssss....",
  "...cccccccc...", "..cccccccccc..", "..sccccccccs..", "...cccccccc...",
  "...ppp..ppp...", "...kkk..kkk...",
];

type Layer = Record<number, string>;

// Overlays: a row index and the 14 pixels to stamp ("." keeps what is there).
const LAYERS: Record<string, Layer> = {
  hairShort: { 3: "....hhhhhh....", 4: "...hhhhhhhh...", 5: "...hh....hh..." },
  hairSide: { 3: "....hhhhhh....", 4: "...hhhhhhhh...", 5: "...hhhhhh.h...", 6: "...h......h..." },
  hairLong: { 3: "....hhhhhh....", 4: "...hhhhhhhh...", 5: "..hhhhhhhhhh..", 6: "..hh......hh..", 7: "..h........h..", 8: "..h........h..", 9: "..h........h..", 10: "..h........h..", 11: "..hh......hh..", 12: "..hh......hh.." },
  hairCurly: { 2: "....h.hh.h....", 3: "...hhhhhhhh...", 4: "..hhhhhhhhhh..", 5: "..hhhhhhhhhh..", 6: "..hh......hh.." },
  bald: { 6: "...h......h...", 7: "..h........h.." },
  mohawk: { 1: "......hh......", 2: "......hh......", 3: "......hh......", 4: "......hh......" },
  bun: { 1: ".....hhhh.....", 2: ".....hhhh.....", 3: "....hhhhhh....", 4: "...hhhhhhhh...", 5: "...h......h..." },
  mustache: { 10: "....ffffff....", 11: "....f....f...." },
  beard: { 9: "...f......f...", 10: "...fffmmfff...", 11: "...ffffffff...", 12: "....ffffff....", 13: ".....ffff....." },
  longBeard: { 9: "...f......f...", 10: "...fffmmfff...", 11: "...ffffffff...", 12: "...ffffffff...", 13: "....ffffff....", 14: "....ffffff....", 15: ".....ffff.....", 16: "......ff......" },
  goatee: { 11: ".....ffff.....", 12: "......ff......" },
  glasses: { 6: "...gggggggg...", 7: "...gGeGGeGg...", 8: "...gGeGGeGg..." },
  shades: { 7: "...kkkkkkkk...", 8: "....kk..kk...." },
  beanie: { 1: "......ww......", 2: "....qqqqqq....", 3: "...qqqqqqqq...", 4: "...wwwwwwww..." },
  headphones: { 3: "....kkkkkk....", 4: "...k......k...", 5: "...k......k...", 6: "..kk......kk..", 7: "..kk......kk..", 8: "..kk......kk.." },
  tie: { 12: ".....wttw.....", 13: "......tt......", 14: "......tt......" },
  collar: { 12: ".....w..w....." },
  hoodie: { 12: "...cccwwccc..." },
  vest: { 12: "...vvwccwvv...", 13: "..vvvwccwvvv..", 14: "..svvvccvvvs..", 15: "...vvvccvvv..." },
  stripes: { 13: "..wwwwwwwwww..", 15: "...wwwwwwww..." },
  wizHat: { 0: ".......z......", 1: "......zz......", 2: ".....zzzz.....", 3: "....zzyzzz....", 4: "..zzzzzzzzzz.." },
  robe: { 16: "...cccccccc..." },
  skull: { 7: "....kk..kk....", 8: "....kk..kk....", 9: "......kk......", 10: "....kwkwkw....", 11: "....ssssss...." },
  ribs: { 12: "...ssssssss...", 13: "..skkksskkks..", 14: "..ssssssssss..", 15: "...kkksskkk..." },
  knightHelm: { 0: "......rrr.....", 1: ".....rrrr.....", 2: "......rr......", 3: "...aaaaaaaa...", 4: "..aaaaaaaaaa..", 5: "..aaaaaaaaaa..", 6: "..aaaaaaaaaa..", 7: "..akkkkkkkka..", 8: "..aaaaaaaaaa..", 9: "..aaakaakaaa..", 10: "..aaaaaaaaaa..", 11: "...aaaaaaaa..." },
  tabard: { 12: "...aaccccaa...", 13: "..aaaccccaaa..", 14: "..aaaccccaaa..", 15: "...aaccccaa..." },
  helmet: { 3: "....wwwwww....", 4: "...wwwwwwww...", 5: "..wwwwwwwwww..", 6: "..wwvvvvvvww..", 7: "..wwvVvvvvww..", 8: "..wwvvvvvvww..", 9: "..wwvvvvvvww..", 10: "..wwwwwwwwww..", 11: "...wwwwwwww..." },
  spacesuit: { 13: "..ccrrccyycc.." },
  ninjaHood: { 3: "....nnnnnn....", 4: "...nnnnnnnn...", 5: "..nnnnnnnnnn..", 6: "..rrrrrrrrrr.r", 7: "..nn......nnr.", 8: "..nn......nn..", 9: "..nnnnnnnnnn..", 10: "..nnnnnnnnnn..", 11: "...nnnnnnnn..." },
  pirateHat: { 1: ".....tttt.....", 2: "...tttwwttt...", 3: ".tttttttttttt." },
  eyepatch: { 6: "...k..........", 7: "....kk........", 8: "....kk........" },
  chefHat: { 0: "....wwwwww....", 1: "...wwwwwwww...", 2: "...wwwwwwww...", 3: "....wwwwww...." },
  apron: { 13: "...wwwwwwww...", 14: "..swwwwwwwws..", 15: "...wwwwwwww..." },
  vikingHelm: { 2: "..w........w..", 3: "..ww.aaaa.ww..", 4: "...waaaaaaw...", 5: "...aaaaaaaa..." },
  fedora: { 1: ".....tttt.....", 2: "....tttttt....", 3: "....rrrrrr....", 4: "..tttttttttt.." },
  cowboy: { 1: "....qqqqqq....", 2: "....qqqqqq....", 3: ".qqqqqqqqqqqq." },
  bandana: { 11: "...rrrrrrrr...", 12: "....rrrrrr...." },
  trench: { 12: "...cwccccwc...", 14: "..sddddddddds.", 15: "...cccddccc..." },
  torn: { 13: "..cccscccccc..", 15: "...c.cc.cc...." },
  zombieFace: { 7: "..sssrsseess..", 10: "...ssmsmmss..." },
};

const HAND: Record<string, string[]> = {
  robot: ["......rr......", "......aa......", "......aa......", "..aaaaaaaaaa..", "..aaaaaaaaaa..", "..akkkkkkkka..", "..akvkkkkvka..", "..akkkkkkkka..", "..aaaaaaaaaa..", "..aaakkkkaaa..", "..aaaaaaaaaa..", ".....aaaa.....", "..bbbbbbbbbb..", ".abbyybbrrbba.", ".abbbbbbbbbba.", ".a.bbbbbbbb.a.", "...aa....aa...", "..kkk....kkk.."],
  gator: ["..............", "..............", "..............", "...gg..gg.....", "..gyeggyeg....", "..gggggggggggg", "..gggggggggggg", "..ggwgwgwgwgwg", "..gkkkkkkkkkkg", "..ggwgwgwgwggg", "..gggggggggggg", "...gggggggg...", "..ccllllllcc..", ".cccllllllccc.", ".g.cllllllc.g.", "...cllllllc...", "...gg....gg...", "..ggg....ggg.."],
  alien: ["..............", "...y......y...", "....g....g....", ".....g..g.....", "...gggggggg...", "..gggggggggg..", "..gggggggggg..", ".gwkkggggwkkg.", ".gkkkggggkkkg.", "..gggggggggg..", "...gggkkggg...", "....gggggg....", "...ssssssss...", "..ssssssssss..", "..gssssssssg..", "...ssssssss...", "...ss....ss...", "..kkk....kkk.."],
  cyclops: ["..............", "..............", "..w........w..", "..ww......ww..", "...wmmmmmmw...", "..mmmmmmmmmm..", "..mmmwwwwmmm..", "..mmwwkkwwmm..", "..mmwwkkwwmm..", "..mmmwwwwmmm..", "..mmmmmmmmmm..", "..mmkwkwkwkm..", "..mmmmmmmmmm..", ".mmmmmmmmmmmm.", ".mm.mmmmmm.mm.", "....mmmmmm....", "...mm....mm...", "..mmm....mmm.."],
  ghost: ["..............", "..............", "..............", ".....wwww.....", "....wwwwww....", "...wwwwwwww...", "..wwwwwwwwww..", "..wwkkwwkkww..", "..wwkkwwkkww..", "..wwwwwwwwww..", "..wwwwkkwwww..", "..wwwwwwwwww..", ".wwwwwwwwwwww.", ".wwwwwwwwwwww.", "..wwwwwwwwww..", "..wwwwwwwwww..", "..ww.www.ww...", "..w...w...w..."],
};

const SKIN = ["#f5d0b0", "#e5b088", "#c08458", "#8a5a3c", "#5e3d2a"];

export interface HeroArt {
  name: string;
  /** "base" plus layers, or the name of a hand-drawn grid. */
  base: "base" | keyof typeof HAND;
  layers?: string[];
  palette: Record<string, string>;
  /** Palette keys painted in the teammate's signature color. */
  signature: string[];
  /** Eyes that close for a blink or a nap ("e" pixels), and what the lid is. */
  lid?: string;
}

const art = (name: string, layers: string[], palette: Record<string, string>, signature: string[] = ["c"]): HeroArt => ({ name, base: "base", layers, palette, signature, lid: "s" });

export const HERO_ART: Record<Character, HeroArt> = {
  mustache: art("Mustache", ["hairShort", "mustache"], { s: SKIN[1], h: "#5a3a26", f: "#5a3a26", p: "#34415e" }),
  lumberjack: art("Big beard", ["beanie", "beard"], { s: SKIN[0], q: "#e07b39", f: "#b5562b", p: "#5a4632" }),
  manager: art("Suit and tie", ["hairSide", "tie"], { s: SKIN[2], h: "#2a2230", t: "#3d6fd1", p: "#4a4e5a" }),
  professor: art("Professor", ["bald", "beard", "glasses", "vest"], { s: SKIN[0], h: "#b8b8b8", f: "#c9c9c9", g: INK, c: "#f4f1e8", p: "#6b4a33" }, ["v"]),
  designer: art("Long hair", ["hairLong", "hoodie"], { s: SKIN[1], h: "#7b4fc9", p: "#2f3a4e" }),
  punk: art("Punk", ["mohawk", "shades", "goatee"], { s: SKIN[3], h: "#6bd14b", f: "#2a1f1a", c: "#2d2a33", p: "#3b3f6b" }, ["h"]),
  dj: art("Headphones", ["hairCurly", "headphones"], { s: SKIN[4], h: "#1e1a1a", p: "#3f4d7a" }),
  scholar: art("Hair bun", ["bun", "glasses", "collar"], { s: SKIN[0], h: "#b0412e", g: INK, p: "#2f2b3a" }),
  wizard: art("Wizard", ["wizHat", "longBeard", "robe"], { s: SKIN[0], f: "#eeeeee" }, ["z", "c"]),
  knight: art("Knight", ["knightHelm", "tabard"], { s: SKIN[0], p: "#7d8596" }),
  astronaut: art("Astronaut", ["helmet", "spacesuit"], { s: SKIN[0], c: "#e9e9ee", p: "#e9e9ee", y: "#3fa7d6" }, ["r"]),
  ninja: art("Ninja", ["ninjaHood"], { s: SKIN[1], n: "#2b2d3c", c: "#2b2d3c", p: "#2b2d3c" }, ["r"]),
  pirate: art("Pirate", ["pirateHat", "beard", "eyepatch", "stripes"], { s: SKIN[2], f: "#2a1f1a", p: "#3a3550" }),
  chef: art("Chef", ["chefHat", "mustache", "apron"], { s: SKIN[1], f: "#2a1f1a", c: "#e9e9ee" }, ["p"]),
  detective: art("Detective", ["fedora", "glasses", "trench"], { s: SKIN[1], t: "#6a6a72", g: INK, c: "#a8865a", p: "#3a3550" }, ["r"]),
  cowboy: art("Cowboy", ["hairShort", "cowboy", "mustache", "bandana"], { s: SKIN[2], h: "#3a2618", q: "#9a6a3a", f: "#3a2618", p: "#3b4a7a" }),
  viking: art("Viking", ["vikingHelm", "longBeard"], { s: SKIN[0], w: "#efe0b5", f: "#e07b39", c: "#7a5634", p: "#4d3a2a" }, ["f"]),
  skeleton: { name: "Skeleton", base: "base", layers: ["skull", "ribs"], palette: { s: "#ece6d2", c: "#ece6d2", p: "#ece6d2" }, signature: [] },
  zombie: art("Zombie", ["hairShort", "zombieFace", "torn"], { s: "#93b27a", h: "#3b3a30", p: "#4a4560", r: "#c23b3b" }),
  ghost: { name: "Ghost", base: "ghost", palette: { w: "#eef2f7" }, signature: [] },
  robot: { name: "Robot", base: "robot", palette: { a: "#a9b2c3", v: "#7ff0ff" }, signature: ["b"] },
  alligator: { name: "Alligator", base: "gator", palette: { g: "#4f9a4a", y: "#f2c64b", l: "#d9e3a0" }, signature: ["c"], lid: "g" },
  alien: { name: "Alien", base: "alien", palette: { g: "#8fd36a" }, signature: ["s"] },
  cyclops: { name: "Cyclops", base: "cyclops", palette: {}, signature: ["m"] },
};

const DEFAULTS: Record<string, string> = {
  o: INK, k: INK, e: INK, m: "#7a3b3b", w: "#f4f1e8", r: "#d9534a", y: "#f2c64b", a: "#9aa3b5",
  V: "#d8f6ff", v: "#3b6f9e", t: "#2f2b3a", g: "#5bb36a", l: "#e9e2b8", G: "#cfe6ee", d: "#5a3f2a",
  c: "#5b8def", p: "#34415e", s: SKIN[1], h: "#3a2618", f: "#3a2618", q: "#5b8def", z: "#5a3fa6",
  n: "#2b2d3c", b: "#4f8fa8",
};

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

/** The fill grid (14 x 18) for a character's face and pose. */
function fill(character: Character, mood: HeroMood, pose: HeroPose): string[][] {
  const a = HERO_ART[character] ?? HERO_ART.mustache;
  const g = (a.base === "base" ? BASE : HAND[a.base]).map((row) => row.split(""));
  for (const name of a.layers ?? []) {
    const layer = LAYERS[name];
    for (const key of Object.keys(layer)) {
      const y = Number(key);
      for (let x = 0; x < 14; x++) if (layer[y][x] !== ".") g[y][x] = layer[y][x];
    }
  }
  const closed = mood === "asleep" || pose === "blink" || pose === "yawn";
  if (closed && a.lid) {
    // The top pixel of each eye becomes lid, which leaves a closed line.
    for (let x = 0; x < 14; x++) for (let y = 1; y < 18; y++) if (g[y][x] === "e" && g[y - 1][x] !== "e") g[y][x] = a.lid;
  }
  if (mood === "happy" || pose === "yawn") {
    // An open mouth: the row below the mouth darkens too.
    for (let y = 16; y >= 0; y--) for (let x = 0; x < 14; x++) if (g[y][x] === "m" && g[y + 1][x] !== "m" && g[y + 1][x] !== ".") g[y + 1][x] = "M";
  }
  return g;
}

const gridCache = new Map<string, string[]>();

/**
 * The finished sprite as rows of palette keys: outlined ("o"), with each
 * key's shade (see SHADE_OF) on right edges, cut to the crop.
 */
export function heroGrid(character: Character, mood: HeroMood = "awake", pose: HeroPose = "none", crop: HeroCrop = "full"): string[] {
  const id = `${character}|${mood}|${pose}|${crop}`;
  const hit = gridCache.get(id);
  if (hit) return hit;
  const g = fill(character, mood, pose);
  const W = HERO_WIDTH;
  const H = HERO_HEIGHT;
  const G: string[][] = [];
  for (let y = 0; y < H; y++) G.push(new Array(W).fill("."));
  for (let y = 0; y < 18; y++) for (let x = 0; x < 14; x++) G[y + 1][x + 1] = g[y][x];
  const edge: [number, number][] = [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (G[y][x] !== ".") continue;
      const near = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
      if (near.some(([a, b]) => G[b]?.[a] !== undefined && G[b][a] !== "." && G[b][a] !== "o")) edge.push([x, y]);
    }
  for (const [x, y] of edge) G[y][x] = "o";
  const rows = crop === "seated" ? SEATED_ROWS : crop === "face" ? FACE_ROWS : H;
  // A pixel whose right neighbour is outline or empty is drawn in its shade.
  const out = G.slice(0, rows).map((row) =>
    row.map((key, x) => (key !== "." && key !== "o" && (row[x + 1] === "o" || row[x + 1] === "." || x + 1 >= W) ? shadeKey(key) : key)).join(""),
  );
  gridCache.set(id, out);
  return out;
}

/** Shade keys are other characters, so a grid stays one character per pixel. */
const KEYS = "okemwryaVvtglGdcpshfqznbM";
const SHADES = "0123456789!#$%&*+-=?^_|~<>[]";
const SHADE_OF: Record<string, string> = {};
for (let i = 0; i < KEYS.length; i++) SHADE_OF[KEYS[i]] = SHADES[i];
function shadeKey(key: string): string {
  return SHADE_OF[key] ?? key;
}

/** Every palette key a sprite can use, mapped to its color. */
export function heroPalette(character: Character, color: string): Record<string, string> {
  const a = HERO_ART[character] ?? HERO_ART.mustache;
  const pal: Record<string, string> = { ...DEFAULTS, ...a.palette };
  for (const key of a.signature) pal[key] = color;
  pal.M = mix(pal.m, INK, 0.5);
  for (const [key, shade] of Object.entries(SHADE_OF)) if (pal[key]) pal[shade] = pal[key].toLowerCase() === INK ? INK : mix(pal[key], INK, 0.22);
  pal.o = INK;
  return pal;
}

export function heroName(character: Character): string {
  return (HERO_ART[character] ?? HERO_ART.mustache).name;
}

/** A light tint of the signature color, for portrait backgrounds. */
export function tintOf(color: string): string {
  return mix(color, "#ffffff", 0.72);
}

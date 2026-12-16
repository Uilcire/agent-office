// Ported from the web app's src/pixel/character.tsx (react-native-svg). Keep
// the two in step.
//
// The pixel game character every teammate is drawn as. The drawings and the
// palette are in shared/heroes.ts (the web app uses the same ones); this file
// only places them inside the phone app's pixel canvases.

import { AccessibilityInfo, View } from "react-native";
import Svg from "react-native-svg";

import { useEffect, useState } from "react";

import type { AvatarConfig } from "../../../shared/types";
import { nextIdle } from "../../../shared/idle";
import { normalizeAvatar } from "../../../shared/avatar";
import {
  FACE_ROWS,
  HERO_ART,
  HERO_WIDTH,
  HERO_HEIGHT,
  SEATED_ROWS,
  heroGrid,
  heroName,
  heroPalette,
  tintOf as tint,
  type HeroCrop,
  type HeroMood,
  type HeroPose,
} from "../../../shared/heroes";
import { INK, Pixels } from "./sprite";

export type Mood = HeroMood;
export type Crop = HeroCrop;

/**
 * The box each crop is placed in, in pixel units. The character stands at the
 * bottom centre of it. Desks and the meeting table were laid out for these.
 */
export const CROP_BOX: Record<Crop, { width: number; height: number }> = {
  full: { width: 28, height: 28 },
  seated: { width: 28, height: 25 },
  face: { width: 20, height: 17 },
};

const ROWS: Record<Crop, number> = { full: HERO_HEIGHT, seated: SEATED_ROWS, face: FACE_ROWS };

export function characterName(config: AvatarConfig): string {
  return heroName(safe(config).character);
}

/** A light tint of the teammate's signature color. */
export function tintOf(config: AvatarConfig): string {
  return tint(safe(config).color);
}

/** A look that may have been stored before teammates became characters. */
function safe(config: AvatarConfig): AvatarConfig {
  return config && HERO_ART[config.character] ? config : normalizeAvatar(config, "");
}

/** Whether the phone asks for reduced motion, kept up to date. */
let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((on) => (reduceMotion = on));
AccessibilityInfo.addEventListener("reduceMotionChanged", (on) => (reduceMotion = on));

function prefersStillness(): boolean {
  return reduceMotion;
}

/**
 * Now and then, a small idle action (see shared/idle.ts) for a teammate who is
 * awake or asleep. A happy one is busy talking, so it gets none.
 */
export function useIdlePose(enabled: boolean, mood: Mood): HeroPose {
  const [pose, setPose] = useState<HeroPose>("none");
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

/**
 * The character, for placing inside a pixel canvas, in the crop's box at
 * (x, y). With `idle`, they blink, fidget, yawn and stretch now and then.
 */
export function Hero({
  config,
  mood = "awake",
  crop = "full",
  x = 0,
  y = 0,
  idle = false,
  pose: fixed,
}: {
  config: AvatarConfig;
  mood?: Mood;
  crop?: Crop;
  x?: number;
  y?: number;
  idle?: boolean;
  /** Hold one pose instead of the idle ones. */
  pose?: HeroPose;
}) {
  const look = safe(config);
  const idlePose = useIdlePose(idle && fixed === undefined, mood);
  const pose = fixed ?? idlePose;
  const box = CROP_BOX[crop];
  // A stretch rises a pixel; a fidget leans a pixel to the side.
  const dx = pose === "ear" || pose === "tail" ? 1 : 0;
  const dy = pose === "stretch" ? -1 : 0;
  return (
    <Pixels
      grid={heroGrid(look.character, pose === "stretch" ? "happy" : mood, pose, crop)}
      palette={heroPalette(look.character, look.color)}
      x={x + Math.floor((box.width - HERO_WIDTH) / 2) + dx}
      y={y + box.height - ROWS[crop] + dy}
    />
  );
}

/** A character on their own, `px` screen pixels per pixel unit. */
export function HeroSprite({
  config,
  mood = "awake",
  crop = "full",
  px = 4,
}: {
  config: AvatarConfig;
  mood?: Mood;
  crop?: Crop;
  px?: number;
}) {
  const look = safe(config);
  const rows = ROWS[crop];
  return (
    <Svg width={HERO_WIDTH * px} height={rows * px} viewBox={`0 0 ${HERO_WIDTH} ${rows}`}>
      <Pixels grid={heroGrid(look.character, mood, "none", crop)} palette={heroPalette(look.character, look.color)} />
    </Svg>
  );
}

/**
 * A square portrait: the character's head on a tint of their signature
 * color, with an ink border. The head fills 16 of 18 units across, so a size
 * that is a multiple of 18 keeps every pixel the same width.
 */
export function Avatar({ config, size = 44, mood = "awake" }: { config: AvatarConfig; size?: number; mood?: Mood }) {
  const look = safe(config);
  const border = size >= 66 ? 4 : 3;
  return (
    <View style={{ width: size + border * 2, height: size + border * 2, borderWidth: border, borderColor: INK, backgroundColor: tintOf(look) }}>
      <Svg width={size} height={size} viewBox="0 0 18 18">
        <Pixels grid={heroGrid(look.character, mood, "none", "face")} palette={heroPalette(look.character, look.color)} x={1} y={18 - FACE_ROWS} />
      </Svg>
    </View>
  );
}

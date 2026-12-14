// Copied from src/avatar.ts. Keep the lists in step: a stored AvatarConfig indexes into them.
import type { AvatarConfig } from "../../../shared/types";

// The lists a bot's look is picked from. An AvatarConfig stores an index into
// each list, so only append to these lists; reordering would change how
// existing teammates look. The drawings for HAIR_STYLES and ACCESSORIES are
// in src/pixel/character.tsx, in the same order.

export const SKIN_TONES = ["#ffe0c2", "#f6c8a0", "#e3a87c", "#c68859", "#9a6240", "#6f4530"];

export const HAIR_COLORS = ["#2b2433", "#5a3825", "#9c5a2d", "#e2b04a", "#d9502f", "#8f8a99", "#3ba99c", "#e56fa0"];

export const SHIRT_COLORS = ["#ff7a59", "#3ba99c", "#5b8def", "#ffc94d", "#9b6fd6", "#ef6f9a", "#6bbf59", "#56505e"];

/** Soft background that goes with each shirt color, used behind portraits. */
export const BACKDROP_COLORS = ["#ffe1d6", "#d2f0eb", "#dbe6ff", "#fff0c4", "#e9defa", "#fddbe7", "#dcf2d6", "#e3e0e7"];

export const HAIR_STYLES = ["Short", "Bob", "Bun", "Spiky", "Curly", "Bald", "Swoop", "Ponytail"];

export const ACCESSORIES = ["None", "Glasses", "Headphones", "Bow tie"];

function pick(count: number): number {
  return Math.floor(Math.random() * count);
}

export function randomAvatar(): AvatarConfig {
  return {
    skin: pick(SKIN_TONES.length),
    hairStyle: pick(HAIR_STYLES.length),
    hairColor: pick(HAIR_COLORS.length),
    shirt: pick(SHIRT_COLORS.length),
    // Leave most teammates without an accessory.
    accessory: Math.random() < 0.5 ? 0 : pick(ACCESSORIES.length),
  };
}

/** Read a list entry by stored index, tolerating indexes past the end. */
export function at<T>(list: T[], index: number): T {
  return list[((index % list.length) + list.length) % list.length];
}

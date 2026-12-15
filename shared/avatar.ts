// Reading a stored look. Teammates hired before the office turned into cats
// stored a person (skin, hair, shirt, accessory); those are turned into a cat
// here, the same way every time, so an old teammate always gets the same cat.

import { BREEDS, CAT_EXTRAS, type AvatarConfig, type Breed, type CatExtra } from "./types";

/** Collar colors to pick from. Also the shirt colors people had, in the same order. */
export const COLLAR_COLORS = ["#ff7a59", "#3ba99c", "#5b8def", "#ffc94d", "#9b6fd6", "#ef6f9a", "#6bbf59", "#56505e"];

/** What the old accessory indexes (None, Glasses, Headphones, Bow tie) become. */
const OLD_ACCESSORIES: CatExtra[] = ["none", "glasses", "headphones", "bow"];

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value);
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** A breed picked from a teammate's id, so it is the same on every load. */
export function breedFromId(id: string): Breed {
  return BREEDS[hash(id) % BREEDS.length];
}

function oldIndex(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

/**
 * Turn whatever was stored or sent as a look into a valid cat. `seed` (the
 * teammate's id) picks the breed for an old look that has none.
 */
export function normalizeAvatar(value: unknown, seed: string): AvatarConfig {
  const raw = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const breed = BREEDS.find((b) => b === raw.breed);
  if (!breed) {
    // An old look: map the shirt to the collar and the accessory to the extra.
    return {
      breed: breedFromId(seed),
      coat: "",
      eyes: "",
      collar: COLLAR_COLORS[oldIndex(raw.shirt) % COLLAR_COLORS.length],
      extra: OLD_ACCESSORIES[oldIndex(raw.accessory) % OLD_ACCESSORIES.length],
    };
  }
  return {
    breed,
    coat: isHexColor(raw.coat) ? raw.coat.toLowerCase() : "",
    eyes: isHexColor(raw.eyes) ? raw.eyes.toLowerCase() : "",
    collar: isHexColor(raw.collar) ? raw.collar.toLowerCase() : COLLAR_COLORS[0],
    extra: CAT_EXTRAS.find((x) => x === raw.extra) ?? "none",
  };
}

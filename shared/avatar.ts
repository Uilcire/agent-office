// Reading a stored look. Teammates hired earlier stored a person (skin, hair,
// shirt, accessory) or a cat (breed, coat, collar...). Those are turned into a
// character here, the same way every time, so an old teammate always gets the
// same character and keeps their signature color.

import { CHARACTERS, type AvatarConfig, type Character } from "./types";

/** Signature colors to pick from. Also the shirt colors people had, in the same order. */
export const SIGNATURE_COLORS = ["#ff7a59", "#3ba99c", "#5b8def", "#ffc94d", "#9b6fd6", "#ef6f9a", "#6bbf59", "#56505e"];
export const SIGNATURE_NAMES = ["Coral", "Teal", "Blue", "Yellow", "Purple", "Pink", "Green", "Charcoal"];

const HEX = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX.test(value);
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** A character picked from a teammate's id, so it is the same on every load. */
export function characterFromId(id: string): Character {
  return CHARACTERS[hash(id) % CHARACTERS.length];
}

function oldIndex(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}

/**
 * Turn whatever was stored or sent as a look into a valid character. `seed`
 * (the teammate's id) picks the character for an old look that has none.
 */
export function normalizeAvatar(value: unknown, seed: string): AvatarConfig {
  const raw = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
  const character = CHARACTERS.find((c) => c === raw.character);
  // A cat kept its signature color as a collar; a person had a shirt index.
  const color = isHexColor(raw.color)
    ? raw.color
    : isHexColor(raw.collar)
      ? raw.collar
      : SIGNATURE_COLORS[oldIndex(raw.shirt) % SIGNATURE_COLORS.length];
  return { character: character ?? characterFromId(seed), color: color.toLowerCase() };
}

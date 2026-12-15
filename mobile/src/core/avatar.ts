// Copied from the web app's src/avatar.ts. Keep the two in step.
import { BREEDS, CAT_EXTRAS, type AvatarConfig, type Breed, type CatExtra } from "../../../shared/types";
import { COLLAR_COLORS } from "../../../shared/avatar";

// The choices offered when picking a teammate's look. The drawings are in
// mobile/src/pixel/character.tsx.

export const COAT_CHOICES: [string, string][] = [
  ["#f4a85c", "Orange"],
  ["#3a3542", "Black"],
  ["#fdf8f0", "White"],
  ["#cfc9d6", "Silver"],
  ["#8e9ab0", "Blue"],
  ["#a8774c", "Brown"],
  ["#f5e6cc", "Cream"],
  ["#e4b06a", "Gold"],
  ["#f6b8d0", "Strawberry"],
  ["#a9dcc0", "Mint"],
];

export const EYE_CHOICES: [string, string][] = [
  ["#3f9a5f", "Green"],
  ["#3f93e0", "Blue"],
  ["#f6cf4f", "Gold"],
  ["#e08a35", "Copper"],
  ["#2fa8a0", "Teal"],
  ["#9a6fe0", "Violet"],
];

const COLLAR_NAMES = ["Coral", "Teal", "Blue", "Yellow", "Purple", "Pink", "Green", "Charcoal"];
export const COLLAR_CHOICES: [string, string][] = COLLAR_COLORS.map((color, i) => [color, COLLAR_NAMES[i]]);

export const EXTRA_LABELS: Record<CatExtra, string> = {
  none: "None",
  bell: "Bell",
  bow: "Bow tie",
  glasses: "Glasses",
  headphones: "Headphones",
};

function any<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** A random cat in its breed's own colors, with a random collar and extra. */
export function randomAvatar(): AvatarConfig {
  return {
    breed: any<Breed>(BREEDS),
    coat: "",
    eyes: "",
    collar: any(COLLAR_COLORS),
    extra: any(CAT_EXTRAS),
  };
}

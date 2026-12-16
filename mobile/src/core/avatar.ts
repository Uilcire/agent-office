// Copied from the web app's src/avatar.ts. Keep the two in step.
import { CHARACTERS, type AvatarConfig, type Character } from "../../../shared/types";
import { SIGNATURE_COLORS, SIGNATURE_NAMES } from "../../../shared/avatar";

// The choices offered when picking a teammate's look. The drawings are in
// shared/heroes.ts.

export const COLOR_CHOICES: [string, string][] = SIGNATURE_COLORS.map((color, i) => [color, SIGNATURE_NAMES[i]]);

function any<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

/** A random character in a random signature color. */
export function randomAvatar(): AvatarConfig {
  return { character: any<Character>(CHARACTERS), color: any(SIGNATURE_COLORS) };
}

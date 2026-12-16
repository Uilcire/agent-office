// A teammate's face: a smooth vector head on a tint of their signature color.
// The drawings are in shared/faces.ts (the phone app uses the same ones).

import type { AvatarConfig } from "../../shared/types";
import { normalizeAvatar } from "../../shared/avatar";
import { characterLabel, faceShapes, faceTint, isCharacter } from "../../shared/faces";

/** A look that may have been stored before teammates became characters. */
function safe(config: AvatarConfig): AvatarConfig {
  return config && isCharacter(config.character) ? config : normalizeAvatar(config, "");
}

export function characterName(config: AvatarConfig): string {
  return characterLabel(safe(config).character);
}

export function Avatar({
  config,
  size = 40,
  className = "avatar",
  label,
}: {
  config: AvatarConfig;
  size?: number;
  className?: string;
  /** Read out by screen readers; leave out when a name is shown next to it. */
  label?: string;
}) {
  const look = safe(config);
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ background: faceTint(look.color) }}
    >
      {faceShapes(look.character, look.color).map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill={s.fill ?? "none"}
          stroke={s.stroke ?? "none"}
          strokeWidth={s.sw ?? 0}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}

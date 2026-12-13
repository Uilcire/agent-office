import type { AvatarConfig } from "../../shared/types";
import { BACKDROP_COLORS, HAIR_COLORS, SHIRT_COLORS, SKIN_TONES, at } from "../avatar";

const INK = "#2b2433";

function Hair({ style, color }: { style: number; color: string }) {
  const common = { fill: color, stroke: INK, strokeWidth: 2.5, strokeLinejoin: "round" as const };
  switch (style % 8) {
    case 0: // Short
      return <path {...common} d="M27 42 Q25 15 50 15 Q75 15 73 42 Q68 29 50 29 Q32 29 27 42 Z" />;
    case 1: // Bob
      return <path {...common} d="M25 64 Q19 13 50 13 Q81 13 75 64 L67 64 Q71 31 50 30 Q29 31 33 64 Z" />;
    case 2: // Bun
      return (
        <>
          <circle {...common} cx="50" cy="11" r="8" />
          <path {...common} d="M27 42 Q25 16 50 16 Q75 16 73 42 Q68 29 50 29 Q32 29 27 42 Z" />
        </>
      );
    case 3: // Spiky
      return (
        <path
          {...common}
          d="M27 42 L28 22 L35 29 L39 14 L46 26 L52 11 L57 26 L63 14 L66 29 L73 22 L73 42 Q66 30 50 30 Q34 30 27 42 Z"
        />
      );
    case 4: // Curly
      return (
        <>
          <circle {...common} cx="30" cy="32" r="8" />
          <circle {...common} cx="70" cy="32" r="8" />
          <circle {...common} cx="38" cy="21" r="9" />
          <circle {...common} cx="62" cy="21" r="9" />
          <circle {...common} cx="50" cy="17" r="9" />
          <path d="M31 33 Q38 24 50 24 Q62 24 69 33 Q60 29 50 29 Q40 29 31 33 Z" fill={color} />
        </>
      );
    case 5: // Bald
      return null;
    case 6: // Swoop
      return <path {...common} d="M27 43 Q22 17 48 14 Q78 11 73 43 Q71 31 60 27 Q45 36 27 43 Z" />;
    default: // Ponytail
      return (
        <>
          <path {...common} d="M71 26 Q90 30 84 60 Q79 49 71 44 Z" />
          <path {...common} d="M27 42 Q25 15 50 15 Q75 15 73 42 Q68 29 50 29 Q32 29 27 42 Z" />
        </>
      );
  }
}

function Accessory({ kind }: { kind: number }) {
  switch (kind % 4) {
    case 1: // Glasses
      return (
        <g fill="rgba(255,255,255,0.45)" stroke={INK} strokeWidth="2.2">
          <circle cx="41" cy="44" r="6.5" />
          <circle cx="59" cy="44" r="6.5" />
          <path d="M47.5 44 H52.5" fill="none" />
        </g>
      );
    case 2: // Headphones
      return (
        <g stroke={INK} strokeWidth="2.5">
          <path d="M26 44 Q24 10 50 10 Q76 10 74 44" fill="none" strokeWidth="4" stroke="#56505e" />
          <rect x="20" y="36" width="10" height="17" rx="5" fill="#ff7a59" />
          <rect x="70" y="36" width="10" height="17" rx="5" fill="#ff7a59" />
        </g>
      );
    case 3: // Bow tie
      return (
        <g fill="#2b2433" stroke={INK} strokeWidth="1.5" strokeLinejoin="round">
          <path d="M50 73 L40 67 L40 79 Z" />
          <path d="M50 73 L60 67 L60 79 Z" />
          <circle cx="50" cy="73" r="2.6" fill="#ffc94d" />
        </g>
      );
    default:
      return null;
  }
}

/** The bust drawing itself, on a 100x100 canvas, for placing inside any SVG. */
export function AvatarFigure({ config }: { config: AvatarConfig }) {
  const skin = at(SKIN_TONES, config.skin);
  const hair = at(HAIR_COLORS, config.hairColor);
  const shirt = at(SHIRT_COLORS, config.shirt);
  return (
    <g>
      {/* shoulders */}
      <path
        d="M12 102 Q12 76 37 71 L63 71 Q88 76 88 102 Z"
        fill={shirt}
        stroke={INK}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* neck */}
      <path d="M42 60 V72 Q50 79 58 72 V60 Z" fill={skin} stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
      {/* ears */}
      <circle cx="28" cy="45" r="4.5" fill={skin} stroke={INK} strokeWidth="2.5" />
      <circle cx="72" cy="45" r="4.5" fill={skin} stroke={INK} strokeWidth="2.5" />
      {/* head */}
      <ellipse cx="50" cy="42" rx="22" ry="24" fill={skin} stroke={INK} strokeWidth="2.5" />
      {/* face */}
      <circle cx="41" cy="44" r="2.6" fill={INK} />
      <circle cx="59" cy="44" r="2.6" fill={INK} />
      <circle cx="36" cy="51" r="3.4" fill="#ff7a59" opacity="0.3" />
      <circle cx="64" cy="51" r="3.4" fill="#ff7a59" opacity="0.3" />
      <path d="M44 54 Q50 59 56 54" fill="none" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <Hair style={config.hairStyle} color={hair} />
      <Accessory kind={config.accessory} />
    </g>
  );
}

/** A round portrait, used in chat lists, headers and message rows. */
export function Avatar({ config, size = 40 }: { config: AvatarConfig; size?: number }) {
  return (
    <svg
      className="avatar"
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-hidden="true"
      style={{ background: at(BACKDROP_COLORS, config.shirt) }}
    >
      <g transform="translate(0 4)">
        <AvatarFigure config={config} />
      </g>
    </svg>
  );
}

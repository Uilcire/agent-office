// Picking a teammate's look: a live preview of them at their desk, a big
// "Surprise me" button, a staff badge, and the character and signature color
// pickers. Used by the hiring form and by HR's candidate card.

import { CHARACTERS, type AvatarConfig } from "../../shared/types";
import { heroName } from "../../shared/heroes";
import { COLOR_CHOICES, randomAvatar } from "../avatar";
import { HeroSprite, characterName, tintOf } from "../pixel/character";
import { WindowArt } from "../pixel/props";
import { PixelCanvas } from "../pixel/sprite";
import { DeskArt } from "./Office";

/** The teammate at a desk in a slice of the office, with their name on the desk. */
export function LookPreview({
  look,
  name,
  role,
  sign = "Now hiring",
}: {
  look: AvatarConfig;
  name: string;
  role: string;
  /** The sign on the wall. */
  sign?: string;
}) {
  return (
    <div className="look-stage px">
      <div className="look-stage-wall" />
      <div className="look-stage-ledge" />
      <PixelCanvas width={30} height={24} className="look-stage-window">
        <WindowArt hour={12} />
      </PixelCanvas>
      <div className="look-stage-sign">{sign}</div>
      <div className="look-stage-desk">
        <DeskArt bot={{ id: "preview", avatar: look }} busy={false} />
        <span className="desk-plate">
          <span className="desk-name">{name || "New teammate"}</span>
          <span className="desk-role">{role || "No job yet"}</span>
        </span>
      </div>
    </div>
  );
}

/** The very large shuffle button. */
export function SurpriseButton({ onShuffle, hint = true }: { onShuffle: () => void; hint?: boolean }) {
  return (
    <>
      <button type="button" className="surprise pxb" onClick={onShuffle}>
        <svg width="102" height="54" viewBox="0 0 17 9" shapeRendering="crispEdges" aria-hidden="true">
          <path fill="#2b2433" d="M0 1h8v8h-8z" />
          <path fill="#fffaf0" d="M1 2h6v6h-6z" />
          <path fill="#2b2433" d="M2 3h1v1h-1zM5 6h1v1h-1zM9 0h8v8h-8z" />
          <path fill="#fffaf0" d="M10 1h6v6h-6z" />
          <path fill="#2b2433" d="M11 2h1v1h-1zM14 2h1v1h-1zM11 5h1v1h-1zM14 5h1v1h-1z" />
        </svg>
        <span>Surprise me</span>
      </button>
      {hint && <p className="surprise-hint">Shuffles the character and color.</p>}
    </>
  );
}

/** A name tag with the teammate's face. */
export function StaffBadge({ look, name, role }: { look: AvatarConfig; name: string; role: string }) {
  return (
    <div className="staff-badge px">
      <div className="staff-badge-face" style={{ background: tintOf(look) }}>
        <HeroSprite config={look} crop="face" px={3} />
      </div>
      <div className="staff-badge-text">
        <div className="staff-badge-tag">Staff badge</div>
        <div className="staff-badge-name">{name || "New teammate"}</div>
        <div className="staff-badge-role">
          {role || "No job yet"} · {characterName(look)}
        </div>
      </div>
    </div>
  );
}

function Swatches({
  label,
  what,
  choices,
  value,
  onPick,
}: {
  label: string;
  what: string;
  choices: [string, string][];
  value: string;
  onPick: (color: string) => void;
}) {
  return (
    <div className="swatches" role="radiogroup" aria-label={label}>
      {choices.map(([color, name]) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={`${name} ${what}`}
          title={name}
          className={`swatch${value === color ? " is-on" : ""}`}
          onClick={() => onPick(color)}
        >
          <span style={{ background: color }} />
        </button>
      ))}
    </div>
  );
}

/** Every control for a teammate's look. */
export function LookPickers({ look, onChange }: { look: AvatarConfig; onChange: (look: AvatarConfig) => void }) {
  const set = (part: Partial<AvatarConfig>) => onChange({ ...look, ...part });
  return (
    <div className="look-pickers">
      <div className="look-group">
        <h3 className="look-label">Character</h3>
        <div className="character-tiles" role="radiogroup" aria-label="Character">
          {CHARACTERS.map((character) => (
            <button
              key={character}
              type="button"
              role="radio"
              aria-checked={look.character === character}
              className={`character-tile px${look.character === character ? " is-on" : ""}`}
              onClick={() => set({ character })}
            >
              <HeroSprite config={{ ...look, character }} crop="face" px={4} />
              <span>{heroName(character)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="look-group">
        <h3 className="look-label">Signature color</h3>
        <Swatches label="Signature color" what="color" choices={COLOR_CHOICES} value={look.color} onPick={(color) => set({ color })} />
        <p className="field-hint">Worn on their clothes, and used for them in chat.</p>
      </div>
    </div>
  );
}

/** A new random look, different from the current one. */
export function shuffled(look: AvatarConfig): AvatarConfig {
  for (let i = 0; i < 5; i++) {
    const next = randomAvatar();
    if (next.character !== look.character) return next;
  }
  return randomAvatar();
}

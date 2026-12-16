// Picking a teammate's look: a live preview card, a shuffle button, a staff
// badge, and the character and signature color pickers. Used by the hiring
// form and by HR's candidate card.

import { CHARACTERS, type AvatarConfig } from "../../shared/types";
import { characterLabel } from "../../shared/faces";
import { COLOR_CHOICES, randomAvatar } from "../avatar";
import { Avatar, characterName } from "./Face";

/** A preview of the new teammate: face, name and job. */
export function LookPreview({
  look,
  name,
  role,
  sign = "Now hiring",
}: {
  look: AvatarConfig;
  name: string;
  role: string;
  /** A small label above the name. */
  sign?: string;
}) {
  return (
    <div className="look-stage">
      <Avatar config={look} size={112} />
      <span className="look-stage-sign">{sign}</span>
      <strong className="look-stage-name">{name || "New teammate"}</strong>
      <span className="look-stage-role">
        {role || "No job yet"} · {characterName(look)}
      </span>
    </div>
  );
}

/** Shuffles the character and color. */
export function SurpriseButton({ onShuffle, hint = true }: { onShuffle: () => void; hint?: boolean }) {
  return (
    <>
      <button type="button" className="btn surprise" onClick={onShuffle}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
        </svg>
        <span>Shuffle look</span>
      </button>
      {hint && <p className="surprise-hint">Picks a random character and color.</p>}
    </>
  );
}

/** A name tag with the teammate's face. */
export function StaffBadge({ look, name, role }: { look: AvatarConfig; name: string; role: string }) {
  return (
    <div className="staff-badge">
      <Avatar config={look} size={48} />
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
              aria-label={characterLabel(character)}
              title={characterLabel(character)}
              className={`character-tile${look.character === character ? " is-on" : ""}`}
              onClick={() => set({ character })}
            >
              <Avatar config={{ ...look, character }} size={44} />
            </button>
          ))}
        </div>
      </div>

      <div className="look-group">
        <h3 className="look-label">Signature color</h3>
        <Swatches label="Signature color" what="color" choices={COLOR_CHOICES} value={look.color} onPick={(color) => set({ color })} />
        <p className="field-hint">Used for their clothes and the circle behind their face.</p>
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

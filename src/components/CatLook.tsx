// Picking a teammate's look: a live preview of the cat at its desk, a big
// "Surprise me" button, a staff badge, and the breed, coat, eyes, collar and
// extra pickers. Used by the hiring form and by HR's candidate card.

import { BREEDS, CAT_EXTRAS, type AvatarConfig } from "../../shared/types";
import { COAT_CHOICES, COLLAR_CHOICES, EXTRA_LABELS, EYE_CHOICES, randomAvatar } from "../avatar";
import { CatSprite, breedName, tintOf } from "../pixel/character";
import { WindowArt } from "../pixel/props";
import { PixelCanvas } from "../pixel/sprite";
import { DeskArt } from "./Office";

/** The cat at a desk in a slice of the office, with its name on the desk. */
export function LookPreview({
  look,
  name,
  role,
  sign = "Up for adoption",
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
      {hint && <p className="surprise-hint">Shuffles the breed, coat, collar and extra.</p>}
    </>
  );
}

/** A name tag with the cat's face. */
export function StaffBadge({ look, name, role }: { look: AvatarConfig; name: string; role: string }) {
  return (
    <div className="staff-badge px">
      <div className="staff-badge-face" style={{ background: tintOf(look) }}>
        <CatSprite config={look} crop="face" px={3} />
      </div>
      <div className="staff-badge-text">
        <div className="staff-badge-tag">Staff badge</div>
        <div className="staff-badge-name">{name || "New teammate"}</div>
        <div className="staff-badge-role">
          {role || "No job yet"} · {breedName(look.breed)}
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

/** Every control for a cat's look. */
export function LookPickers({ look, onChange }: { look: AvatarConfig; onChange: (look: AvatarConfig) => void }) {
  const set = (part: Partial<AvatarConfig>) => onChange({ ...look, ...part });
  return (
    <div className="look-pickers">
      <div className="look-group">
        <h3 className="look-label">Breed</h3>
        <div className="breed-tiles" role="radiogroup" aria-label="Breed">
          {BREEDS.map((breed) => (
            <button
              key={breed}
              type="button"
              role="radio"
              aria-checked={look.breed === breed}
              className={`breed-tile px${look.breed === breed ? " is-on" : ""}`}
              // A new breed starts in its own colors.
              onClick={() => set({ breed, coat: "", eyes: "" })}
            >
              <CatSprite config={{ ...look, breed, coat: "", eyes: "", extra: "none" }} crop="face" px={3} />
              <span>{breedName(breed)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="look-split">
        <div className="look-group look-wide">
          <h3 className="look-label">Coat</h3>
          <div className="look-row">
            <button
              type="button"
              className={`look-default px${look.coat === "" ? " is-on" : ""}`}
              aria-pressed={look.coat === ""}
              onClick={() => set({ coat: "", eyes: "" })}
            >
              Breed colors
            </button>
            <Swatches label="Coat" what="coat" choices={COAT_CHOICES} value={look.coat} onPick={(coat) => set({ coat })} />
          </div>
        </div>
        <div className="look-group">
          <h3 className="look-label">Eyes</h3>
          <Swatches label="Eyes" what="eyes" choices={EYE_CHOICES} value={look.eyes} onPick={(eyes) => set({ eyes })} />
        </div>
      </div>

      <div className="look-split">
        <div className="look-group look-wide">
          <h3 className="look-label">Collar</h3>
          <Swatches label="Collar" what="collar" choices={COLLAR_CHOICES} value={look.collar} onPick={(collar) => set({ collar })} />
          <p className="field-hint">Their signature color, in the office and in chat.</p>
        </div>
        <div className="look-group">
          <h3 className="look-label">Extra</h3>
          <div className="pills" role="radiogroup" aria-label="Extra">
            {CAT_EXTRAS.map((extra) => (
              <button
                key={extra}
                type="button"
                role="radio"
                aria-checked={look.extra === extra}
                className={`chip${look.extra === extra ? " is-on" : ""}`}
                onClick={() => set({ extra })}
              >
                {EXTRA_LABELS[extra]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** A new random look, different from the current one. */
export function shuffled(look: AvatarConfig): AvatarConfig {
  for (let i = 0; i < 5; i++) {
    const next = randomAvatar();
    if (next.breed !== look.breed) return next;
  }
  return randomAvatar();
}

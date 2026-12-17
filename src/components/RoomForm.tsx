import { useState } from "react";
import { LIMITS, type Bot, type Room, type RoomInput } from "../../shared/types";
import { ApiError } from "../api";
import { Avatar } from "./Face";
import { Modal } from "./Modal";

const NAME_IDEAS = ["Q3 launch", "Website refresh", "Pricing", "Hiring", "Research sprint", "Fundraise"];

/** The "new room" form, also used to rename a room or change who is in it. */
export function RoomForm({
  room,
  bots,
  onSave,
  onDelete,
  onClose,
}: {
  /** The room being edited, or null when making a new one. */
  room: Room | null;
  bots: Bot[];
  onSave: (input: RoomInput) => Promise<void>;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(room?.name ?? "");
  // Kept in the order people were picked, which becomes the seat order.
  const [memberIds, setMemberIds] = useState<string[]>(() =>
    room ? room.memberIds.filter((id) => bots.some((bot) => bot.id === id)) : [],
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const full = memberIds.length >= LIMITS.roomMembers;
  const ready = name.trim() !== "" && memberIds.length > 0;

  const toggle = (id: string) =>
    setMemberIds((current) => (current.includes(id) ? current.filter((member) => member !== id) : [...current, id]));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), memberIds });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save. Try again.");
      setSaving(false);
    }
  };

  const formId = "room-form";

  return (
    <Modal
      title={room ? `Edit ${room.name}` : "New task force"}
      onClose={onClose}
      footer={
        <>
          {room && onDelete && (
            <button type="button" className="btn btn-danger-quiet" onClick={onDelete}>
              Delete task force
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" form={formId} className="btn btn-primary" disabled={!ready || saving}>
            {saving ? "Saving…" : room ? "Save" : "Start task force"}
          </button>
        </>
      }
    >
      <form id={formId} className="bot-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label">What is it for?</span>
          <input
            value={name}
            maxLength={LIMITS.roomName}
            placeholder="e.g. Q3 launch"
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
          />
        </label>
        {!room && (
          <div className="chips">
            {NAME_IDEAS.map((idea) => (
              <button key={idea} type="button" className={`chip${name === idea ? " is-on" : ""}`} onClick={() => setName(idea)}>
                {idea}
              </button>
            ))}
          </div>
        )}

        <div className="field">
          <span className="field-label">
            Who is on it ({memberIds.length} of up to {LIMITS.roomMembers})
          </span>
          <div className="member-grid">
            {bots.map((bot) => {
              const seat = memberIds.indexOf(bot.id);
              const on = seat !== -1;
              return (
                <button
                  key={bot.id}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  className={`member${on ? " is-on" : ""}`}
                  disabled={!on && full}
                  onClick={() => toggle(bot.id)}
                >
                  <Avatar config={bot.avatar} size={44} />
                  <span className="member-text">
                    <strong>{bot.name}</strong>
                    <span>{bot.role}</span>
                  </span>
                  {on && <span className="member-seat">{seat + 1}</span>}
                </button>
              );
            })}
          </div>
          <p className="field-hint">The numbers are the speaking order: teammates answer one after another, each hearing the ones before.</p>
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

import type { Bot } from "../../shared/types";
import { Avatar } from "./Face";

/**
 * Who is in a meeting room: each member's face and name in a row. The one
 * talking right now gets a ring and a "talking" label. Clicking a member
 * mentions them in the message box.
 */
export function RoomScene({
  members,
  speakingId,
  onPick,
}: {
  name?: string;
  members: Bot[];
  /** The member who is talking right now, if any. */
  speakingId: string | null;
  /** Called when a member is clicked. Leave out to make the row a plain picture. */
  onPick?: (bot: Bot) => void;
}) {
  if (members.length === 0) return <p className="room-scene-empty">Nobody is on this task force yet.</p>;
  return (
    <ul className="room-scene" aria-label="On this task force">
      {members.map((bot) => {
        const speaking = bot.id === speakingId;
        const inner = (
          <>
            <Avatar config={bot.avatar} size={40} className={`avatar${speaking ? " is-speaking" : ""}`} />
            <span className="seat-name">{bot.name}</span>
            <span className="seat-sub">{speaking ? "Talking…" : bot.role}</span>
          </>
        );
        return (
          <li key={bot.id}>
            {onPick ? (
              <button type="button" className="seat" onClick={() => onPick(bot)} title={`Mention ${bot.name}`}>
                {inner}
              </button>
            ) : (
              <span className="seat">{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

import { useEffect, useState } from "react";
import type { Bot, Room } from "../../shared/types";
import { Cat, CatSprite, type CatMood } from "../pixel/character";
import {
  CatBedArt,
  CatGrassArt,
  CatTreeArt,
  DeskItemArt,
  FoodBowlsArt,
  LaptopArt,
  PictureArt,
  ScratchPostArt,
  ShelfArt,
  TalkBubbleArt,
  WindowArt,
} from "../pixel/props";
import { Box, INK, PixelCanvas, Px } from "../pixel/sprite";
import { HR_BOT } from "../hr";

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

// ---------- desks ----------

/** How a cat at its desk looks right now. */
export function moodFor(typing: boolean, hour: number): CatMood {
  if (typing) return "happy";
  // After hours the office naps.
  return hour >= 23 || hour < 6 ? "asleep" : "awake";
}

/**
 * A desk seen from the front, 40 x 40: the chair behind, the cat, then the
 * desk with a laptop and one small thing on it. The cat's paws rest on the
 * desk edge. Also used for the desk strip at the top of a chat.
 */
export function DeskArt({
  bot,
  busy,
  mood = "awake",
  className = "desk-art",
}: {
  bot: Pick<Bot, "id" | "avatar"> | null;
  busy: boolean;
  mood?: CatMood;
  className?: string;
}) {
  return (
    <PixelCanvas width={40} height={40} className={className}>
      {/* chair */}
      <Box x={8} y={13} w={24} h={12} fill={bot ? "#7a6f8a" : "#b3abbf"} />
      {bot ? (
        <g className={busy ? "px-bob" : mood === "asleep" ? undefined : "px-breathe"}>
          <Cat config={bot.avatar} mood={mood} crop="seated" x={6} y={0} idle />
        </g>
      ) : (
        <>
          <Box x={16} y={4} w={8} h={8} fill="#fffaf0" />
          <Px x={19} y={6} w={2} h={4} fill={INK} />
          <Px x={18} y={7} w={4} h={2} fill={INK} />
        </>
      )}
      {/* desk */}
      <Px x={3} y={39} w={34} h={1} fill={INK} opacity={0.16} />
      <Box x={2} y={28} w={36} h={11} fill="#8f5a2c" />
      <Box x={1} y={25} w={38} h={4} fill="#e9b97a" />
      <Px x={2} y={26} w={36} h={1} fill="#f6d6a4" />
      {bot && <LaptopArt x={2} y={18} busy={busy} />}
      {bot && <DeskItemArt x={33} y={18} variant={hash(bot.id)} />}
      {bot && busy && <TalkBubbleArt x={29} y={0} />}
    </PixelCanvas>
  );
}

function Desk({
  bot,
  typing,
  unread,
  selected,
  hour,
  onOpen,
}: {
  bot: Bot;
  typing: boolean;
  unread: boolean;
  selected: boolean;
  hour: number;
  onOpen: () => void;
}) {
  const mood = moodFor(typing, hour);
  const bubble = typing ? null : unread && bot.lastMessage?.sender === "bot" ? bot.lastMessage.content : null;
  return (
    <button
      type="button"
      className={`desk${selected ? " is-selected" : ""}`}
      onClick={onOpen}
      aria-label={`${bot === HR_BOT ? "Adopt through" : "Chat with"} ${bot.name}, ${bot.role}${typing ? ", typing" : mood === "asleep" ? ", napping" : unread ? ", new reply" : ""}`}
    >
      <DeskArt bot={bot} busy={typing} mood={mood} />
      {bubble && (
        <span className="desk-bubble" aria-hidden="true">
          {bubble}
        </span>
      )}
      <span className="desk-plate">
        <span className="desk-name">{bot.name}</span>
        <span className="desk-role">{bot.role}</span>
      </span>
    </button>
  );
}

function EmptyDesk({ onHire, first }: { onHire: () => void; first: boolean }) {
  return (
    <button type="button" className="desk desk-empty" onClick={onHire}>
      <DeskArt bot={null} busy={false} />
      {first && (
        <span className="desk-bubble desk-bubble-hint" aria-hidden="true">
          This desk is free. Ask {HR_BOT.name} to find a cat for it!
        </span>
      )}
      <span className="desk-plate">
        <span className="desk-name">Adopt</span>
        <span className="desk-role">Ask HR for a cat</span>
      </span>
    </button>
  );
}

// ---------- the floor ----------

export function OfficeView({
  officeName,
  bots,
  rooms,
  typingBots,
  speaking,
  unread,
  selectedId,
  hrBusy,
  onOpenChat,
  onHire,
  onNewRoom,
}: {
  officeName: string;
  bots: Bot[];
  rooms: Room[];
  /** Ids of bots that are writing a reply right now, in any chat. */
  typingBots: Set<string>;
  /** Per chat id: the bot that is talking there right now. */
  speaking: Record<string, string | null | undefined>;
  unread: Record<string, boolean | undefined>;
  /** The chat that is open beside the floor, if any: a bot id or a room id. */
  selectedId: string | null;
  /** True while HR is writing in the hiring chat. */
  hrBusy: boolean;
  onOpenChat: (chatId: string) => void;
  /** Open the hiring chat with HR. */
  onHire: () => void;
  onNewRoom: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const hour = now.getHours();
  const clock = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

  return (
    <section className="office" aria-label={`${officeName} floor`}>
      <div className="office-wall">
        <PixelCanvas width={30} height={24} className="wall-item wall-window">
          <WindowArt hour={hour} />
        </PixelCanvas>
        <PixelCanvas width={16} height={14} className="wall-item wall-picture">
          <PictureArt />
        </PixelCanvas>
        <div className="wall-item wall-board">
          <span className="wall-board-title">{officeName}</span>
          <span className="wall-board-sub">
            {bots.length === 0 ? "Now adopting" : `${bots.length} teammate${bots.length === 1 ? "" : "s"}`}
          </span>
        </div>
        <div className="wall-item wall-clock" aria-hidden="true">
          {clock}
        </div>
        <PixelCanvas width={30} height={24} className="wall-item wall-window">
          <WindowArt hour={hour} flip />
        </PixelCanvas>
        <PixelCanvas width={28} height={16} className="wall-item wall-shelf">
          <ShelfArt />
        </PixelCanvas>
      </div>
      <div className="office-baseboard" />
      <div className="office-floor">
        <div className="office-furniture" aria-hidden="true">
          <PixelCanvas width={16} height={26} className="furniture furniture-grass">
            <CatGrassArt />
          </PixelCanvas>
          <PixelCanvas width={22} height={28} className="furniture furniture-tree">
            <CatTreeArt />
          </PixelCanvas>
          <PixelCanvas width={24} height={12} className="furniture furniture-bed">
            <CatBedArt />
          </PixelCanvas>
          <PixelCanvas width={26} height={24} className="furniture furniture-bowls">
            <FoodBowlsArt />
          </PixelCanvas>
          <PixelCanvas width={14} height={28} className="furniture furniture-post">
            <ScratchPostArt />
          </PixelCanvas>
        </div>

        <div className="desk-grid">
          <Desk bot={HR_BOT} typing={hrBusy} unread={false} selected={selectedId === HR_BOT.id} hour={hour} onOpen={onHire} />
          {bots.map((bot) => (
            <Desk
              key={bot.id}
              bot={bot}
              typing={typingBots.has(bot.id)}
              unread={Boolean(unread[bot.id])}
              selected={bot.id === selectedId}
              hour={hour}
              onOpen={() => onOpenChat(bot.id)}
            />
          ))}
          <EmptyDesk onHire={onHire} first={bots.length === 0} />
        </div>

        {bots.length > 0 && (
          <div className="rooms">
            <h2 className="rooms-title">Meeting rooms</h2>
            <div className="rooms-row">
              {rooms.map((room) => {
                const members = room.memberIds
                  .map((id) => bots.find((bot) => bot.id === id))
                  .filter((bot): bot is Bot => bot !== undefined);
                const speaker = members.find((bot) => bot.id === speaking[room.id]);
                const live = speaking[room.id] !== undefined;
                return (
                  <button
                    key={room.id}
                    type="button"
                    className={`room-card px${room.id === selectedId ? " is-selected" : ""}`}
                    onClick={() => onOpenChat(room.id)}
                    aria-label={`Open the room ${room.name}${live ? ", in a meeting" : unread[room.id] ? ", new messages" : ""}`}
                  >
                    <span className="room-card-wall">
                      {members.slice(0, 4).map((bot) => (
                        <CatSprite key={bot.id} config={bot.avatar} crop="face" px={3} mood={bot === speaker ? "happy" : "awake"} />
                      ))}
                    </span>
                    <span className="room-card-ledge" />
                    <span className="room-card-plate">
                      <span className="room-card-name">{room.name}</span>
                      <span className={`room-card-sub${live ? " is-live" : ""}`}>
                        {speaker
                          ? `${speaker.name} is talking`
                          : live
                            ? "In a meeting…"
                            : `${members.length} teammate${members.length === 1 ? "" : "s"}`}
                      </span>
                    </span>
                    {unread[room.id] && <span className="unread-dot" aria-hidden="true" />}
                  </button>
                );
              })}
              <button type="button" className="room-card-new pxb" onClick={onNewRoom}>
                <span className="room-card-plus" aria-hidden="true">
                  +
                </span>
                New room
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

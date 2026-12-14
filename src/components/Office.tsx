import { useEffect, useState } from "react";
import type { Bot, Room } from "../../shared/types";
import { Character } from "../pixel/character";
import {
  BookcaseArt,
  CoffeeArt,
  CoolerArt,
  DeskItemArt,
  LaptopArt,
  PictureArt,
  PlantArt,
  ShelfArt,
  TalkBubbleArt,
  WindowArt,
} from "../pixel/props";
import { Box, INK, PixelCanvas, Px } from "../pixel/sprite";
import { HR_BOT } from "../hr";
import { PlusIcon } from "./Icons";
import { RoomScene } from "./RoomScene";

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

// ---------- desks ----------

function DeskArt({ bot, busy }: { bot: Bot | null; busy: boolean }) {
  return (
    <PixelCanvas width={34} height={32} className="desk-art">
      <Px x={3} y={31} w={28} h={1} fill={INK} opacity={0.16} />
      {/* chair */}
      <Box x={8} y={10} w={18} h={9} fill={bot ? "#7a6f8a" : "#b3abbf"} />
      {bot ? (
        <g className={busy ? "px-bob" : "px-breathe"}>
          <Character config={bot.avatar} x={9} y={0} seated />
        </g>
      ) : (
        <>
          <Box x={13} y={3} w={8} h={8} fill="#fffaf0" />
          <Px x={16} y={5} w={2} h={4} fill={INK} />
          <Px x={15} y={6} w={4} h={2} fill={INK} />
        </>
      )}
      {bot && <LaptopArt x={22} y={12} busy={busy} />}
      {bot && <DeskItemArt x={2} y={11} variant={hash(bot.id)} />}
      {bot && busy && <TalkBubbleArt x={21} y={0} />}
      {/* desk */}
      <Box x={2} y={21} w={30} h={10} fill="#9c6534" />
      <Box x={1} y={18} w={32} h={4} fill="#e9b97a" />
      <Px x={2} y={19} w={30} h={1} fill="#f6d6a4" />
    </PixelCanvas>
  );
}

function Desk({
  bot,
  typing,
  unread,
  selected,
  onOpen,
}: {
  bot: Bot;
  typing: boolean;
  unread: boolean;
  selected: boolean;
  onOpen: () => void;
}) {
  const bubble = typing ? null : unread && bot.lastMessage?.sender === "bot" ? bot.lastMessage.content : null;
  return (
    <button
      type="button"
      className={`desk${selected ? " is-selected" : ""}`}
      onClick={onOpen}
      aria-label={`${bot === HR_BOT ? "Hire through" : "Chat with"} ${bot.name}, ${bot.role}${typing ? ", typing" : unread ? ", new reply" : ""}`}
    >
      <DeskArt bot={bot} busy={typing} />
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
          This desk is free. Ask {HR_BOT.name} in HR to fill it!
        </span>
      )}
      <span className="desk-plate">
        <span className="desk-name">Hire</span>
        <span className="desk-role">Ask HR for a teammate</span>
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
            {bots.length === 0 ? "Now hiring" : `${bots.length} teammate${bots.length === 1 ? "" : "s"}`}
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
          <PixelCanvas width={16} height={26} className="furniture furniture-plant">
            <PlantArt />
          </PixelCanvas>
          <PixelCanvas width={22} height={28} className="furniture furniture-bookcase">
            <BookcaseArt />
          </PixelCanvas>
          <PixelCanvas width={26} height={24} className="furniture furniture-coffee">
            <CoffeeArt />
          </PixelCanvas>
          <PixelCanvas width={14} height={28} className="furniture furniture-cooler">
            <CoolerArt />
          </PixelCanvas>
        </div>

        <div className="desk-grid">
          <Desk bot={HR_BOT} typing={hrBusy} unread={false} selected={selectedId === HR_BOT.id} onOpen={onHire} />
          {bots.map((bot) => (
            <Desk
              key={bot.id}
              bot={bot}
              typing={typingBots.has(bot.id)}
              unread={Boolean(unread[bot.id])}
              selected={bot.id === selectedId}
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
                const live = speaking[room.id] !== undefined;
                return (
                  <button
                    key={room.id}
                    type="button"
                    className={`room-card${room.id === selectedId ? " is-selected" : ""}`}
                    onClick={() => onOpenChat(room.id)}
                    aria-label={`Open the room ${room.name}${live ? ", in a meeting" : unread[room.id] ? ", new messages" : ""}`}
                  >
                    <RoomScene name={room.name} members={members} speakingId={speaking[room.id] ?? null} thumb />
                    <span className="room-card-plate">
                      <span className="room-card-name">{room.name}</span>
                      <span className="room-card-sub">
                        {live ? "In a meeting…" : `${members.length} teammate${members.length === 1 ? "" : "s"}`}
                      </span>
                    </span>
                    {unread[room.id] && <span className="unread-dot" aria-hidden="true" />}
                  </button>
                );
              })}
              <button type="button" className="room-card room-card-new" onClick={onNewRoom}>
                <span className="room-card-plus">
                  <PlusIcon size={26} />
                </span>
                <span className="room-card-plate">
                  <span className="room-card-name">New room</span>
                  <span className="room-card-sub">Start a group chat</span>
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

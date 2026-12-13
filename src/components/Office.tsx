import { useEffect, useState } from "react";
import type { Bot } from "../../shared/types";
import { AvatarFigure } from "./Avatar";

const INK = "#2b2433";
const outline = { stroke: INK, strokeWidth: 2.5, strokeLinejoin: "round" as const };

// ---------- wall decorations ----------

type Sky = { top: string; bottom: string; body: "sun" | "low-sun" | "moon" };

function skyFor(hour: number): Sky {
  if (hour >= 6 && hour < 9) return { top: "#a9d6ff", bottom: "#ffe0b5", body: "low-sun" };
  if (hour >= 9 && hour < 17) return { top: "#79c6ff", bottom: "#d6f0ff", body: "sun" };
  if (hour >= 17 && hour < 20) return { top: "#7d6fd1", bottom: "#ffa37c", body: "low-sun" };
  return { top: "#1c1f45", bottom: "#3d4384", body: "moon" };
}

function WindowPane({ hour, variant }: { hour: number; variant: number }) {
  const sky = skyFor(hour);
  const gradient = `sky-${variant}`;
  return (
    <svg className="wall-item wall-window" viewBox="0 0 120 100" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky.top} />
          <stop offset="1" stopColor={sky.bottom} />
        </linearGradient>
      </defs>
      <rect x="6" y="6" width="108" height="84" rx="8" fill={`url(#${gradient})`} {...outline} />
      {sky.body === "sun" && <circle cx={variant % 2 ? 84 : 36} cy="30" r="10" fill="#ffd34d" {...outline} />}
      {sky.body === "low-sun" && <circle cx={variant % 2 ? 80 : 40} cy="74" r="13" fill="#ffb04d" {...outline} />}
      {sky.body === "moon" && (
        <>
          <circle cx={variant % 2 ? 82 : 38} cy="32" r="10" fill="#fff3c9" {...outline} />
          <circle cx="24" cy="24" r="1.600" fill="#fff" />
          <circle cx="60" cy="18" r="1.600" fill="#fff" />
          <circle cx="98" cy="56" r="1.600" fill="#fff" />
          <circle cx="50" cy="52" r="1.200" fill="#fff" />
        </>
      )}
      {sky.body !== "moon" && (
        <g fill="#fff" opacity="0.92">
          <ellipse cx={variant % 2 ? 40 : 82} cy="46" rx="15" ry="6" />
          <ellipse cx={variant % 2 ? 49 : 73} cy="41" rx="9" ry="6" />
        </g>
      )}
      {/* skyline */}
      <path
        d="M8 90 V72 H22 V62 H34 V76 H48 V56 H62 V70 H76 V64 H90 V78 H104 V68 H112 V90 Z"
        fill={INK}
        opacity={sky.body === "moon" ? 0.75 : 0.22}
      />
      <path d="M60 6 V90 M6 48 H114" stroke={INK} strokeWidth="2.5" />
      <rect x="2" y="88" width="116" height="8" rx="3" fill="#f8efe0" {...outline} />
    </svg>
  );
}

function WallClock({ now }: { now: Date }) {
  const minutes = now.getMinutes();
  const hours = (now.getHours() % 12) + minutes / 60;
  return (
    <svg className="wall-item wall-clock" viewBox="0 0 60 60" aria-hidden="true">
      <circle cx="30" cy="30" r="25" fill="#fffaf0" {...outline} />
      {[0, 3, 6, 9].map((n) => (
        <path key={n} d="M30 9 V13" stroke={INK} strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${n * 30} 30 30)`} />
      ))}
      <path d="M30 30 V17" stroke={INK} strokeWidth="3.5" strokeLinecap="round" transform={`rotate(${hours * 30} 30 30)`} />
      <path d="M30 30 V11" stroke="#ff7a59" strokeWidth="2.5" strokeLinecap="round" transform={`rotate(${minutes * 6} 30 30)`} />
      <circle cx="30" cy="30" r="2.800" fill={INK} />
    </svg>
  );
}

function Picture() {
  return (
    <svg className="wall-item wall-picture" viewBox="0 0 70 60" aria-hidden="true">
      <rect x="4" y="4" width="62" height="52" rx="5" fill="#fffaf0" {...outline} />
      <rect x="11" y="11" width="48" height="38" rx="2" fill="#d2f0eb" stroke={INK} strokeWidth="2" />
      <path d="M11 49 L26 29 L36 40 L44 32 L59 49 Z" fill="#3ba99c" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="47" cy="21" r="5" fill="#ffc94d" stroke={INK} strokeWidth="2" />
    </svg>
  );
}

function Shelf() {
  return (
    <svg className="wall-item wall-shelf" viewBox="0 0 110 70" aria-hidden="true">
      <rect x="10" y="26" width="9" height="30" rx="2" fill="#ff7a59" {...outline} />
      <rect x="19" y="20" width="9" height="36" rx="2" fill="#5b8def" {...outline} />
      <rect x="28" y="30" width="8" height="26" rx="2" fill="#ffc94d" {...outline} />
      <path d="M40 56 L48 26 L57 28 L50 56 Z" fill="#9b6fd6" {...outline} />
      <path d="M74 56 H94 L91 42 H77 Z" fill="#e58a5a" {...outline} />
      <path d="M84 42 Q70 30 76 16 Q86 24 84 42 Q90 22 102 22 Q100 36 84 42" fill="#6bbf59" {...outline} />
      <rect x="2" y="56" width="106" height="8" rx="3" fill="#b8733e" {...outline} />
    </svg>
  );
}

// ---------- furniture along the wall ----------

function BigPlant() {
  return (
    <svg className="furniture furniture-plant" viewBox="0 0 80 120" aria-hidden="true">
      <path d="M40 78 Q10 62 14 22 Q34 36 40 78" fill="#6bbf59" {...outline} />
      <path d="M40 78 Q70 62 66 16 Q46 34 40 78" fill="#57a94b" {...outline} />
      <path d="M40 80 Q30 40 40 6 Q52 40 40 80" fill="#7ccf69" {...outline} />
      <path d="M22 78 H58 L53 114 H27 Z" fill="#e58a5a" {...outline} />
      <rect x="18" y="72" width="44" height="11" rx="4" fill="#f09a6b" {...outline} />
    </svg>
  );
}

function WaterCooler() {
  return (
    <svg className="furniture furniture-cooler" viewBox="0 0 70 130" aria-hidden="true">
      <path d="M21 8 H49 Q54 8 54 14 V46 H16 V14 Q16 8 21 8 Z" fill="#bfe6ff" {...outline} />
      <path d="M20 24 Q35 30 50 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
      <rect x="12" y="46" width="46" height="76" rx="6" fill="#fffaf0" {...outline} />
      <rect x="21" y="60" width="28" height="18" rx="3" fill="#e3e0e7" stroke={INK} strokeWidth="2" />
      <circle cx="29" cy="69" r="3.500" fill="#5b8def" stroke={INK} strokeWidth="1.800" />
      <circle cx="41" cy="69" r="3.500" fill="#ff7a59" stroke={INK} strokeWidth="1.800" />
      <rect x="24" y="88" width="22" height="5" rx="2" fill="#c9c4d1" stroke={INK} strokeWidth="1.800" />
    </svg>
  );
}

function CoffeeStation() {
  return (
    <svg className="furniture furniture-coffee" viewBox="0 0 120 120" aria-hidden="true">
      {/* cabinet */}
      <rect x="6" y="62" width="108" height="54" rx="6" fill="#c98f52" {...outline} />
      <path d="M60 64 V114" stroke={INK} strokeWidth="2.500" />
      <circle cx="52" cy="90" r="2.800" fill={INK} />
      <circle cx="68" cy="90" r="2.800" fill={INK} />
      <rect x="2" y="56" width="116" height="10" rx="4" fill="#e9b97a" {...outline} />
      {/* machine */}
      <rect x="18" y="14" width="44" height="42" rx="6" fill="#56505e" {...outline} />
      <rect x="25" y="21" width="30" height="10" rx="3" fill="#ffc94d" stroke={INK} strokeWidth="2" />
      <rect x="31" y="38" width="18" height="18" rx="2" fill="#2b2433" />
      <path d="M34 46 H46 L44 56 H36 Z" fill="#fffaf0" stroke={INK} strokeWidth="1.800" />
      {/* mugs */}
      <path d="M76 42 H92 V56 H76 Z" fill="#ff7a59" {...outline} />
      <path d="M92 45 Q99 45 99 49.500 Q99 54 92 53" fill="none" stroke={INK} strokeWidth="2.500" />
      <path d="M80 36 Q82 32 80 28 M87 36 Q89 32 87 28" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

function Bookcase() {
  return (
    <svg className="furniture furniture-bookcase" viewBox="0 0 100 130" aria-hidden="true">
      <rect x="6" y="6" width="88" height="118" rx="6" fill="#c98f52" {...outline} />
      <rect x="13" y="14" width="74" height="30" rx="2" fill="#8f5a2c" stroke={INK} strokeWidth="2" />
      <rect x="13" y="50" width="74" height="30" rx="2" fill="#8f5a2c" stroke={INK} strokeWidth="2" />
      <rect x="13" y="86" width="74" height="30" rx="2" fill="#8f5a2c" stroke={INK} strokeWidth="2" />
      <g stroke={INK} strokeWidth="2">
        <rect x="17" y="20" width="8" height="24" fill="#5b8def" />
        <rect x="25" y="24" width="7" height="20" fill="#ffc94d" />
        <rect x="32" y="18" width="9" height="26" fill="#ff7a59" />
        <rect x="41" y="22" width="7" height="22" fill="#3ba99c" />
        <rect x="60" y="26" width="22" height="7" fill="#ef6f9a" />
        <rect x="58" y="33" width="26" height="11" fill="#9b6fd6" />
        <rect x="17" y="58" width="9" height="22" fill="#6bbf59" />
        <rect x="26" y="54" width="7" height="26" fill="#ef6f9a" />
        <rect x="33" y="60" width="8" height="20" fill="#5b8def" />
        <rect x="62" y="56" width="8" height="24" fill="#ffc94d" />
        <rect x="70" y="60" width="9" height="20" fill="#ff7a59" />
        <rect x="17" y="92" width="26" height="8" fill="#3ba99c" />
        <rect x="19" y="100" width="24" height="8" fill="#ffc94d" />
        <rect x="16" y="108" width="28" height="8" fill="#9b6fd6" />
        <rect x="66" y="92" width="8" height="24" fill="#ff7a59" />
        <rect x="74" y="96" width="8" height="20" fill="#5b8def" />
      </g>
    </svg>
  );
}

// ---------- desks ----------

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** A small object on the left side of the desk, so desks do not all look alike. */
function DeskItem({ variant }: { variant: number }) {
  switch (variant % 4) {
    case 0: // mug
      return (
        <g>
          <path d="M34 90 H50 V106 H34 Z" fill="#fffaf0" {...outline} />
          <path d="M50 93 Q57 93 57 98 Q57 103 50 102" fill="none" stroke={INK} strokeWidth="2.500" />
          <path d="M39 84 Q41 80 39 76 M45 84 Q47 80 45 76" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" opacity="0.45" />
        </g>
      );
    case 1: // plant
      return (
        <g>
          <path d="M42 92 Q30 84 32 70 Q42 76 42 92 Q46 72 58 70 Q58 84 42 92" fill="#6bbf59" {...outline} />
          <path d="M33 92 H52 L49 106 H36 Z" fill="#e58a5a" {...outline} />
        </g>
      );
    case 2: // books
      return (
        <g {...outline}>
          <rect x="28" y="98" width="30" height="8" rx="2" fill="#5b8def" />
          <rect x="31" y="90" width="26" height="8" rx="2" fill="#ffc94d" />
          <rect x="29" y="82" width="27" height="8" rx="2" fill="#ef6f9a" />
        </g>
      );
    default: // lamp
      return (
        <g>
          <path d="M44 106 V84" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <path d="M33 84 L38 68 H50 L55 84 Z" fill="#ffc94d" {...outline} />
          <rect x="35" y="102" width="18" height="5" rx="2" fill="#56505e" stroke={INK} strokeWidth="2" />
        </g>
      );
  }
}

function DeskArt({ bot, busy }: { bot: Bot | null; busy: boolean }) {
  return (
    <svg className="desk-art" viewBox="0 0 200 170" aria-hidden="true">
      <ellipse cx="100" cy="163" rx="86" ry="6" fill={INK} opacity="0.16" />
      {/* chair */}
      <rect x="64" y="34" width="72" height="84" rx="16" fill={bot ? "#7a6f8a" : "#a79fb3"} {...outline} />
      {bot ? (
        <g className={busy ? "desk-person is-busy" : "desk-person"}>
          <g transform="translate(55 16) scale(0.9)">
            <AvatarFigure config={bot.avatar} />
          </g>
        </g>
      ) : (
        <g>
          <circle cx="100" cy="66" r="22" fill="#fffaf0" stroke={INK} strokeWidth="2.500" strokeDasharray="6 5" />
          <path d="M100 55 V77 M89 66 H111" stroke={INK} strokeWidth="3.500" strokeLinecap="round" />
        </g>
      )}
      {/* laptop */}
      {bot && (
        <g>
          <rect x="118" y="76" width="48" height="31" rx="5" fill="#e3e9f5" {...outline} />
          <circle className={busy ? "laptop-light is-busy" : "laptop-light"} cx="142" cy="91" r="4.500" />
          <rect x="113" y="104" width="58" height="5" rx="2.500" fill="#b9c2d3" stroke={INK} strokeWidth="2" />
        </g>
      )}
      {bot && <DeskItem variant={hash(bot.id)} />}
      {/* desk */}
      <rect x="22" y="120" width="156" height="42" rx="5" fill="#9c6534" {...outline} />
      <rect x="12" y="106" width="176" height="17" rx="6" fill="#e9b97a" {...outline} />
    </svg>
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
      aria-label={`Chat with ${bot.name}, ${bot.role}${typing ? ", typing" : unread ? ", new reply" : ""}`}
    >
      <DeskArt bot={bot} busy={typing} />
      {typing && (
        <span className="desk-bubble desk-bubble-typing" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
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
          This desk is free. Hire your first teammate!
        </span>
      )}
      <span className="desk-plate">
        <span className="desk-name">Hire</span>
        <span className="desk-role">Add a teammate</span>
      </span>
    </button>
  );
}

// ---------- the room ----------

export function OfficeView({
  officeName,
  bots,
  streaming,
  unread,
  selectedBotId,
  onOpenBot,
  onHire,
}: {
  officeName: string;
  bots: Bot[];
  streaming: Record<string, string | undefined>;
  unread: Record<string, boolean | undefined>;
  selectedBotId: string | null;
  onOpenBot: (botId: string) => void;
  onHire: () => void;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const hour = now.getHours();

  return (
    <section className="office" aria-label={`${officeName} floor`}>
      <div className="office-wall">
        <WindowPane hour={hour} variant={0} />
        <Picture />
        <div className="wall-item wall-board">
          <span className="wall-board-title">{officeName}</span>
          <span className="wall-board-sub">
            {bots.length === 0 ? "Now hiring" : `${bots.length} teammate${bots.length === 1 ? "" : "s"}`}
          </span>
        </div>
        <WallClock now={now} />
        <WindowPane hour={hour} variant={1} />
        <Shelf />
      </div>
      <div className="office-baseboard" />
      <div className="office-floor">
        <div className="office-furniture" aria-hidden="true">
          <BigPlant />
          <Bookcase />
          <CoffeeStation />
          <WaterCooler />
        </div>
        <div className="desk-grid">
          {bots.map((bot) => (
            <Desk
              key={bot.id}
              bot={bot}
              typing={streaming[bot.id] !== undefined}
              unread={Boolean(unread[bot.id])}
              selected={bot.id === selectedBotId}
              onOpen={() => onOpenBot(bot.id)}
            />
          ))}
          <EmptyDesk onHire={onHire} first={bots.length === 0} />
        </div>
      </div>
    </section>
  );
}

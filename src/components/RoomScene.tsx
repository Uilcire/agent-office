import type { Bot } from "../../shared/types";
import { Character } from "../pixel/character";
import { ClockArt, PictureArt, TalkBubbleArt } from "../pixel/props";
import { Box, INK, PixelCanvas, Px } from "../pixel/sprite";

const WIDTH = 96;
/** Horizontal space each seat takes, in pixel units. */
const PITCH = 20;
const PER_ROW = 4;

function shortName(name: string): string {
  return name.length > 7 ? `${name.slice(0, 6)}.` : name;
}

/**
 * The conference room: a table with every member of a room seated around it.
 * Up to four sit behind the table; any more sit on the near side.
 */
export function RoomScene({
  name,
  members,
  speakingId,
  onPick,
  thumb = false,
}: {
  name: string;
  members: Bot[];
  /** The member who is talking right now, if any. */
  speakingId: string | null;
  /** Called when a member is clicked. Leave out to make the scene a plain picture. */
  onPick?: (bot: Bot) => void;
  /** A small preview: no name labels. */
  thumb?: boolean;
}) {
  const backCount = members.length > PER_ROW ? Math.ceil(members.length / 2) : members.length;
  const back = members.slice(0, backCount);
  const front = members.slice(backCount);
  const height = front.length > 0 ? 74 : 53;

  const seatX = (count: number, index: number) => (WIDTH - count * PITCH) / 2 + 2 + index * PITCH;
  const tableWidth = Math.max(back.length, front.length, 2) * PITCH + 8;
  const tableX = (WIDTH - tableWidth) / 2;

  const seat = (bot: Bot, x: number, y: number, row: "back" | "front") => {
    const speaking = bot.id === speakingId;
    return (
      <g
        key={bot.id}
        className={onPick ? "seat is-clickable" : "seat"}
        onClick={onPick ? () => onPick(bot) : undefined}
      >
        {onPick && <title>{`Mention ${bot.name}`}</title>}
        <Box x={x - 1} y={y + 12} w={18} h={row === "back" ? 7 : 9} fill="#7a6f8a" />
        <g className={speaking ? "px-bob" : undefined}>
          <Character config={bot.avatar} x={x} y={y} seated={row === "back"} />
        </g>
        {speaking && <TalkBubbleArt x={x + 10} y={y - 4} />}
        {/* A clear area so the whole seat can be clicked. */}
        <rect x={x - 1} y={y + 2} width={18} height={20} fill="transparent" />
      </g>
    );
  };

  return (
    <PixelCanvas width={WIDTH} height={height} className="room-scene">
      {/* wall */}
      <Px x={0} y={0} w={WIDTH} h={26} fill="#efe2c6" />
      {Array.from({ length: WIDTH / 12 }, (_, i) => (
        <Px key={i} x={i * 12} y={0} w={6} h={26} fill="#f4e9d1" />
      ))}
      <Px x={0} y={26} w={WIDTH} h={1} fill={INK} />
      <Px x={0} y={27} w={WIDTH} h={2} fill="#b8733e" />
      <Px x={0} y={29} w={WIDTH} h={1} fill={INK} />
      {/* carpet */}
      <Px x={0} y={30} w={WIDTH} h={height - 30} fill="#a9bfd6" />
      {Array.from({ length: Math.ceil((height - 30) / 6) * (WIDTH / 12) }, (_, i) => {
        const row = Math.floor(i / (WIDTH / 12));
        return <Px key={i} x={(i % (WIDTH / 12)) * 12 + (row % 2 ? 7 : 1)} y={33 + row * 6} w={2} h={1} fill="#98b0ca" />;
      })}

      {/* wall: picture, screen with the room's name, clock */}
      <PictureArt x={5} y={5} />
      <ClockArt x={WIDTH - 17} y={7} />
      <Box x={24} y={2} w={48} h={13} fill="#fffdf8" />
      <Px x={26} y={4} w={2} h={2} fill="#ff7a59" />
      <Px x={68} y={4} w={2} h={2} fill="#3ba99c" />
      <Px x={29} y={15} w={38} h={1} fill="#9d94a8" />
      {!thumb && (
        <text className="room-scene-title" x={WIDTH / 2} y={10.2} textAnchor="middle">
          {name.length > 13 ? `${name.slice(0, 12)}…` : name}
        </text>
      )}
      {thumb && (
        <>
          <Px x={32} y={6} w={32} h={2} fill="#c9c4d1" />
          <Px x={38} y={10} w={20} h={2} fill="#dedae4" />
        </>
      )}

      {back.map((bot, index) => seat(bot, seatX(back.length, index), 17, "back"))}

      {/* table */}
      <Px x={tableX + 2} y={47} w={tableWidth - 4} h={2} fill={INK} opacity={0.18} />
      <Box x={tableX + 1} y={40} w={tableWidth - 2} h={8} fill="#9c6534" />
      <Box x={tableX} y={35} w={tableWidth} h={7} fill="#e9b97a" />
      <Px x={tableX + 1} y={36} w={tableWidth - 2} h={1} fill="#f6d6a4" />
      {!thumb &&
        back.map((bot, index) => {
          const x = seatX(back.length, index);
          return (
            <g key={bot.id}>
              <Box x={x - 1} y={41} w={18} h={6} fill="#fffdf8" />
              <text className="room-scene-name" x={x + 8} y={45.1} textAnchor="middle">
                {shortName(bot.name)}
              </text>
            </g>
          );
        })}
      {members.length === 0 && !thumb && (
        <text className="room-scene-name" x={WIDTH / 2} y={45.1} textAnchor="middle" fill="#fffaf0">
          Empty room
        </text>
      )}

      {front.map((bot, index) => seat(bot, seatX(front.length, index), 45, "front"))}
      {!thumb &&
        front.map((bot, index) => (
          <text
            key={bot.id}
            className="room-scene-name"
            x={seatX(front.length, index) + 8}
            y={71.6}
            textAnchor="middle"
          >
            {shortName(bot.name)}
          </text>
        ))}
    </PixelCanvas>
  );
}

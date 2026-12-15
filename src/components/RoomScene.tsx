import type { Bot } from "../../shared/types";
import { Cat } from "../pixel/character";
import { ClockArt, PictureArt, TalkBubbleArt } from "../pixel/props";
import { Box, INK, PixelCanvas, Px } from "../pixel/sprite";

/** Horizontal space each seat takes, in pixel units: one cat (28) plus a gap. */
const PITCH = 30;
const HEIGHT = 56;
/** Where the seated cats' heads start, and where the table top is. */
const CAT_Y = 11;
const TABLE_Y = 36;

function shortName(name: string): string {
  return name.length > 9 ? `${name.slice(0, 8)}.` : name;
}

/**
 * The conference room: a table with every member of a room seated behind it,
 * paws up on the table. The room grows wider with more members.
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
  const WIDTH = Math.max(4, members.length) * PITCH + 12;
  const seatX = (index: number) => (WIDTH - members.length * PITCH) / 2 + 1 + index * PITCH;
  const tableWidth = Math.max(members.length, 2) * PITCH + 6;
  const tableX = (WIDTH - tableWidth) / 2;

  const seat = (bot: Bot, x: number) => {
    const speaking = bot.id === speakingId;
    return (
      <g key={bot.id} className={onPick ? "seat is-clickable" : "seat"} onClick={onPick ? () => onPick(bot) : undefined}>
        {onPick && <title>{`Mention ${bot.name}`}</title>}
        <Box x={x + 2} y={CAT_Y + 13} w={24} h={12} fill="#7a6f8a" />
        <g className={speaking ? "px-bob" : undefined}>
          <Cat config={bot.avatar} crop="seated" mood={speaking ? "happy" : "awake"} x={x} y={CAT_Y} idle />
        </g>
        {speaking && <TalkBubbleArt x={x + 18} y={CAT_Y - 9} />}
        {/* A clear area so the whole seat can be clicked. */}
        <rect x={x} y={CAT_Y} width={28} height={TABLE_Y - CAT_Y} fill="transparent" />
      </g>
    );
  };

  return (
    <PixelCanvas width={WIDTH} height={HEIGHT} className="room-scene">
      {/* wall */}
      <Px x={0} y={0} w={WIDTH} h={26} fill="#efe2c6" />
      {Array.from({ length: Math.ceil(WIDTH / 12) }, (_, i) => (
        <Px key={i} x={i * 12} y={0} w={6} h={26} fill="#f4e9d1" />
      ))}
      <Px x={0} y={26} w={WIDTH} h={1} fill={INK} />
      <Px x={0} y={27} w={WIDTH} h={2} fill="#b8733e" />
      <Px x={0} y={29} w={WIDTH} h={1} fill={INK} />
      {/* carpet */}
      <Px x={0} y={30} w={WIDTH} h={HEIGHT - 30} fill="#a9bfd6" />
      {Array.from({ length: Math.ceil((HEIGHT - 30) / 6) * Math.ceil(WIDTH / 12) }, (_, i) => {
        const perRow = Math.ceil(WIDTH / 12);
        const row = Math.floor(i / perRow);
        return <Px key={i} x={(i % perRow) * 12 + (row % 2 ? 7 : 1)} y={33 + row * 6} w={2} h={1} fill="#98b0ca" />;
      })}

      {/* wall: picture, screen with the room's name, clock */}
      <PictureArt x={5} y={5} />
      <ClockArt x={WIDTH - 17} y={7} />
      <Box x={WIDTH / 2 - 24} y={1} w={48} h={9} fill="#fffdf8" />
      <Px x={WIDTH / 2 - 22} y={3} w={2} h={2} fill="#ff7a59" />
      <Px x={WIDTH / 2 + 20} y={3} w={2} h={2} fill="#3ba99c" />
      <Px x={WIDTH / 2 - 19} y={10} w={38} h={1} fill="#9d94a8" />
      {!thumb && (
        <text className="room-scene-title" x={WIDTH / 2} y={7.4} textAnchor="middle">
          {name.length > 13 ? `${name.slice(0, 12)}…` : name}
        </text>
      )}
      {thumb && (
        <>
          <Px x={WIDTH / 2 - 16} y={3} w={32} h={2} fill="#c9c4d1" />
          <Px x={WIDTH / 2 - 10} y={6} w={20} h={2} fill="#dedae4" />
        </>
      )}

      {members.map((bot, index) => seat(bot, seatX(index)))}

      {/* table */}
      <Px x={tableX + 2} y={HEIGHT - 2} w={tableWidth - 4} h={2} fill={INK} opacity={0.18} />
      <Box x={tableX + 1} y={TABLE_Y + 3} w={tableWidth - 2} h={HEIGHT - TABLE_Y - 5} fill="#8f5a2c" />
      <Box x={tableX} y={TABLE_Y} w={tableWidth} h={4} fill="#e9b97a" />
      <Px x={tableX + 1} y={TABLE_Y + 1} w={tableWidth - 2} h={1} fill="#f6d6a4" />
      {!thumb &&
        members.map((bot, index) => (
          <g key={bot.id}>
            <Box x={seatX(index) + 2} y={TABLE_Y + 6} w={24} h={8} fill="#fffdf8" />
            <text className="room-scene-name" x={seatX(index) + 14} y={TABLE_Y + 11.4} textAnchor="middle">
              {shortName(bot.name)}
            </text>
          </g>
        ))}
      {members.length === 0 && !thumb && (
        <text className="room-scene-name" x={WIDTH / 2} y={TABLE_Y + 11.4} textAnchor="middle" fill="#fffaf0">
          Empty room
        </text>
      )}
    </PixelCanvas>
  );
}

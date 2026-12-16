// Ported from the web app's src/pixel/props.tsx (same drawings, react-native-svg).
// Pixel-art furniture and wall decorations. Each piece is drawn in pixel
// units from its own top-left corner, for placing inside a pixel canvas.

import type { ReactNode } from "react";
import { G, Rect } from "react-native-svg";

import { Box, INK, Px } from "./sprite";

function Place({ x = 0, y = 0, children }: { x?: number; y?: number; children: ReactNode }) {
  return (
    <G x={x} y={y}>
      {children}
    </G>
  );
}

type At = { x?: number; y?: number };

// ---------- wall ----------

type Sky = { bands: [string, string, string]; body: "sun" | "low-sun" | "moon"; city: string };

function skyFor(hour: number): Sky {
  if (hour >= 6 && hour < 9) return { bands: ["#a9d6ff", "#cfe6fa", "#ffe0b5"], body: "low-sun", city: "#8fa6c9" };
  if (hour >= 9 && hour < 17) return { bands: ["#79c6ff", "#a6dbff", "#d6f0ff"], body: "sun", city: "#8fb0d6" };
  if (hour >= 17 && hour < 20) return { bands: ["#7d6fd1", "#c486b4", "#ffa37c"], body: "low-sun", city: "#5b4a8c" };
  return { bands: ["#1c1f45", "#2a2e63", "#3d4384"], body: "moon", city: "#11132e" };
}

/** A window showing the sky for the given hour of the day. 30 x 24. */
export function WindowArt({ hour, flip = false, ...at }: At & { hour: number; flip?: boolean }) {
  const sky = skyFor(hour);
  const night = sky.body === "moon";
  const sunX = flip ? 20 : 6;
  return (
    <Place {...at}>
      <Box x={1} y={0} w={28} h={21} fill="#fffaf0" />
      <Px x={3} y={2} w={24} h={6} fill={sky.bands[0]} />
      <Px x={3} y={8} w={24} h={5} fill={sky.bands[1]} />
      <Px x={3} y={13} w={24} h={6} fill={sky.bands[2]} />
      {sky.body === "sun" && <Px x={sunX} y={4} w={4} h={4} fill="#ffd34d" />}
      {sky.body === "low-sun" && <Px x={sunX} y={13} w={5} h={5} fill="#ffb04d" />}
      {night && (
        <>
          <Px x={sunX} y={4} w={3} h={3} fill="#fff3c9" />
          <Px x={flip ? 7 : 22} y={4} fill="#ffffff" />
          <Px x={flip ? 11 : 18} y={7} fill="#ffffff" />
          <Px x={flip ? 5 : 24} y={9} fill="#ffffff" />
        </>
      )}
      {!night && (
        <>
          <Px x={flip ? 6 : 17} y={7} w={7} h={2} fill="#ffffff" />
          <Px x={flip ? 8 : 19} y={6} w={3} h={1} fill="#ffffff" />
        </>
      )}
      {/* skyline */}
      <Px x={3} y={15} w={4} h={4} fill={sky.city} />
      <Px x={7} y={12} w={4} h={7} fill={sky.city} />
      <Px x={11} y={16} w={4} h={3} fill={sky.city} />
      <Px x={17} y={11} w={4} h={8} fill={sky.city} />
      <Px x={21} y={14} w={3} h={5} fill={sky.city} />
      <Px x={24} y={16} w={3} h={3} fill={sky.city} />
      {night && (
        <>
          <Px x={8} y={14} fill="#ffc94d" />
          <Px x={18} y={13} fill="#ffc94d" />
          <Px x={19} y={16} fill="#ffc94d" />
          <Px x={22} y={16} fill="#ffc94d" />
        </>
      )}
      {/* frame bars */}
      <Px x={14} y={2} w={2} h={17} fill="#fffaf0" />
      <Px x={3} y={10} w={24} h={1} fill="#fffaf0" />
      <Box x={0} y={20} w={30} h={4} fill="#f8efe0" />
    </Place>
  );
}

/** A framed landscape. 16 x 14. */
export function PictureArt(at: At) {
  return (
    <Place {...at}>
      <Box x={0} y={0} w={16} h={14} fill="#c98f52" />
      <Px x={2} y={2} w={12} h={10} fill="#d2f0eb" />
      <Px x={11} y={3} w={2} h={2} fill="#ffc94d" />
      <Px x={7} y={5} w={2} h={2} fill="#3ba99c" />
      <Px x={5} y={7} w={6} h={2} fill="#3ba99c" />
      <Px x={3} y={9} w={10} h={3} fill="#3ba99c" />
      <Px x={7} y={5} w={2} h={1} fill="#fffaf0" />
    </Place>
  );
}

/** A wall shelf with books and a small plant. 28 x 16. */
export function ShelfArt(at: At) {
  return (
    <Place {...at}>
      <Box x={2} y={5} w={4} h={9} fill="#ff7a59" />
      <Box x={5} y={3} w={4} h={11} fill="#5b8def" />
      <Box x={8} y={6} w={4} h={8} fill="#ffc94d" />
      <Box x={11} y={4} w={3} h={10} fill="#9b6fd6" />
      <Box x={20} y={3} w={4} h={7} fill="#6bbf59" />
      <Px x={21} y={4} w={1} h={3} fill="#a5e596" />
      <Box x={19} y={9} w={6} h={5} fill="#e58a5a" />
      <Box x={0} y={13} w={28} h={3} fill="#b8733e" />
    </Place>
  );
}

/** A small analog clock. 9 x 9. */
export function ClockArt(at: At) {
  return (
    <Place {...at}>
      <Box x={0} y={0} w={9} h={9} fill="#fffaf0" />
      <Px x={4} y={2} w={1} h={3} fill={INK} />
      <Px x={4} y={4} w={3} h={1} fill="#ff7a59" />
    </Place>
  );
}

// ---------- furniture ----------

/** A tall potted plant. 16 x 26. */
export function PlantArt(at: At) {
  return (
    <Place {...at}>
      <Box x={2} y={7} w={5} h={11} fill="#6bbf59" />
      <Box x={3} y={5} w={3} h={3} fill="#6bbf59" />
      <Box x={9} y={5} w={5} h={13} fill="#57a94b" />
      <Box x={10} y={3} w={3} h={3} fill="#57a94b" />
      <Box x={6} y={2} w={4} h={16} fill="#7ccf69" />
      <Box x={7} y={0} w={2} h={3} fill="#7ccf69" />
      <Px x={7} y={3} w={1} h={8} fill="#b4eea6" />
      <Px x={3} y={8} w={1} h={5} fill="#96de86" />
      <Px x={11} y={6} w={1} h={6} fill="#7cc76f" />
      <Box x={4} y={19} w={8} h={7} fill="#e58a5a" />
      <Box x={3} y={17} w={10} h={3} fill="#f09a6b" />
    </Place>
  );
}

/** A bookcase. 22 x 28. */
export function BookcaseArt(at: At) {
  const book = (x: number, shelf: number, w: number, h: number, fill: string) => (
    <Px x={x} y={shelf - h} w={w} h={h} fill={fill} />
  );
  return (
    <Place {...at}>
      <Box x={0} y={0} w={22} h={28} fill="#c98f52" />
      <Px x={2} y={2} w={18} h={7} fill="#8f5a2c" />
      <Px x={2} y={11} w={18} h={7} fill="#8f5a2c" />
      <Px x={2} y={20} w={18} h={6} fill="#8f5a2c" />
      {book(3, 9, 2, 6, "#5b8def")}
      {book(5, 9, 2, 5, "#ffc94d")}
      {book(7, 9, 2, 6, "#ff7a59")}
      {book(9, 9, 2, 4, "#3ba99c")}
      {book(14, 9, 5, 2, "#ef6f9a")}
      {book(13, 7, 6, 2, "#9b6fd6")}
      {book(3, 18, 2, 5, "#6bbf59")}
      {book(5, 18, 2, 6, "#ef6f9a")}
      {book(7, 18, 2, 4, "#5b8def")}
      {book(14, 18, 2, 6, "#ffc94d")}
      {book(16, 18, 2, 5, "#ff7a59")}
      {book(3, 26, 7, 2, "#3ba99c")}
      {book(4, 24, 6, 2, "#ffc94d")}
      {book(15, 26, 2, 5, "#ff7a59")}
      {book(17, 26, 2, 4, "#5b8def")}
    </Place>
  );
}

/** A cabinet with a coffee machine and a mug. 26 x 24. */
export function CoffeeArt(at: At) {
  return (
    <Place {...at}>
      <Box x={1} y={12} w={24} h={12} fill="#c98f52" />
      <Px x={13} y={14} w={1} h={9} fill={INK} />
      <Px x={11} y={18} fill={INK} />
      <Px x={15} y={18} fill={INK} />
      <Box x={3} y={1} w={10} h={11} fill="#56505e" />
      <Px x={5} y={3} w={6} h={2} fill="#ffc94d" />
      <Px x={6} y={6} w={4} h={5} fill={INK} />
      <Px x={7} y={9} w={2} h={2} fill="#fffaf0" />
      <Box x={16} y={6} w={5} h={6} fill="#ff7a59" />
      <Px x={21} y={8} w={1} h={2} fill={INK} />
      <Px x={17} y={3} w={1} h={2} fill="#ffffff" opacity={0.7} />
      <Px x={19} y={2} w={1} h={2} fill="#ffffff" opacity={0.7} />
      <Box x={0} y={11} w={26} h={3} fill="#e9b97a" />
    </Place>
  );
}

/** A water cooler. 14 x 28. */
export function CoolerArt(at: At) {
  return (
    <Place {...at}>
      <Box x={3} y={0} w={8} h={11} fill="#bfe6ff" />
      <Px x={5} y={2} w={1} h={5} fill="#ffffff" />
      <Px x={4} y={7} w={6} h={3} fill="#8fd0ff" />
      <Box x={2} y={10} w={10} h={18} fill="#fffaf0" />
      <Px x={4} y={13} w={6} h={4} fill="#e3e0e7" />
      <Px x={5} y={14} w={1} h={2} fill="#5b8def" />
      <Px x={8} y={14} w={1} h={2} fill="#ff7a59" />
      <Px x={4} y={20} w={6} h={1} fill="#c9c4d1" />
    </Place>
  );
}

// ---------- small things that sit on a desk ----------

/** One of four desk objects, 7 wide, standing on the line y = 7. */
export function DeskItemArt({ variant, ...at }: At & { variant: number }) {
  switch (variant % 4) {
    case 0: // mug
      return (
        <Place {...at}>
          <Px x={2} y={0} w={1} h={1} fill="#ffffff" opacity={0.7} />
          <Box x={1} y={2} w={5} h={5} fill="#fffaf0" />
          <Px x={6} y={3} w={1} h={2} fill={INK} />
        </Place>
      );
    case 1: // plant
      return (
        <Place {...at}>
          <Box x={1} y={0} w={5} h={5} fill="#6bbf59" />
          <Px x={2} y={1} w={1} h={2} fill="#a5e596" />
          <Box x={1} y={4} w={5} h={3} fill="#e58a5a" />
        </Place>
      );
    case 2: // books
      return (
        <Place {...at}>
          <Box x={1} y={0} w={5} h={3} fill="#ef6f9a" />
          <Box x={0} y={2} w={6} h={3} fill="#ffc94d" />
          <Box x={1} y={4} w={6} h={3} fill="#5b8def" />
        </Place>
      );
    default: // lamp
      return (
        <Place {...at}>
          <Px x={3} y={2} w={1} h={4} fill={INK} />
          <Box x={1} y={0} w={5} h={3} fill="#ffc94d" />
          <Px x={2} y={6} w={3} h={1} fill={INK} />
        </Place>
      );
  }
}

/** A laptop seen from behind, 10 x 7, with a light that can blink. */
export function LaptopArt({ busy, ...at }: At & { busy: boolean }) {
  return (
    <Place {...at}>
      <Box x={0} y={0} w={10} h={7} fill="#dfe6f3" />
      <Px x={1} y={1} w={8} h={1} fill="#f4f7fc" />
      <Rect x={4} y={3} width={2} height={1} fill={busy ? "#6bbf59" : "#c9c4d1"} />
    </Place>
  );
}

/** Three dots in a speech bubble, 11 x 8, for someone who is talking. */
export function TalkBubbleArt(at: At) {
  return (
    <Place {...at}>
      <G>
        <Box x={0} y={0} w={11} h={7} fill="#ffffff" />
        <Px x={2} y={6} w={2} h={1} fill="#ffffff" />
        <Px x={1} y={7} w={1} h={1} fill={INK} />
        <Px x={2} y={7} w={1} h={1} fill="#ffffff" />
        <Px x={3} y={7} w={1} h={1} fill={INK} />
        <Rect x={2} y={3} width={1} height={1} fill={INK} />
        <Rect x={5} y={3} width={1} height={1} fill={INK} />
        <Rect x={8} y={3} width={1} height={1} fill={INK} />
      </G>
    </Place>
  );
}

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
  const pink = "#ef6f9a";
  return (
    <Place {...at}>
      <Box x={0} y={0} w={16} h={14} fill="#c98f52" />
      <Px x={2} y={2} w={12} h={10} fill="#ffe1d6" />
      <Px x={4} y={5} w={2} h={2} fill={pink} />
      <Px x={6} y={3} w={2} h={2} fill={pink} />
      <Px x={8} y={3} w={2} h={2} fill={pink} />
      <Px x={10} y={5} w={2} h={2} fill={pink} />
      <Px x={6} y={7} w={4} h={3} fill={pink} />
      <Px x={5} y={8} w={6} h={2} fill={pink} />
    </Place>
  );
}

/** A wall shelf with yarn, a jar of treats and a toy mouse. 28 x 16. */
export function ShelfArt(at: At) {
  return (
    <Place {...at}>
      <Box x={2} y={6} w={7} h={7} fill="#ef6f9a" />
      <Px x={3} y={8} w={5} h={1} fill="#f59bbb" />
      <Px x={4} y={10} w={4} h={1} fill="#f59bbb" />
      <Box x={8} y={8} w={5} h={5} fill="#5b8def" />
      <Px x={9} y={10} w={3} h={1} fill="#8fb3f5" />
      <Box x={15} y={4} w={7} h={9} fill="#d2f0eb" />
      <Box x={14} y={2} w={9} h={3} fill="#ff7a59" />
      <Px x={17} y={8} w={3} h={2} fill="#ffc94d" />
      <Px x={16} y={9} fill="#ffc94d" />
      <Box x={23} y={9} w={4} h={4} fill="#c9c4d1" />
      <Px x={24} y={8} w={1} h={1} fill={INK} />
      <Px x={22} y={11} w={1} h={1} fill={INK} />
      <Box x={0} y={13} w={28} h={3} fill="#b8733e" />
    </Place>
  );
}

/** A cat-face clock. 9 x 9. */
export function ClockArt(at: At) {
  return (
    <Place {...at}>
      <Px x={1} y={0} w={2} h={2} fill={INK} />
      <Px x={6} y={0} w={2} h={2} fill={INK} />
      <Box x={0} y={1} w={9} h={8} fill="#fffaf0" />
      <Px x={4} y={3} w={1} h={3} fill={INK} />
      <Px x={4} y={5} w={3} h={1} fill="#ff7a59" />
    </Place>
  );
}

// ---------- furniture ----------

const CARPET = "#9b6fd6";
const CARPET_LIGHT = "#b892e6";
const SISAL = "#e6c88f";
const SISAL_DARK = "#c9a66a";
const WOOD = "#c98f52";

/** A pot of cat grass. 16 x 26. */
export function CatGrassArt(at: At) {
  const blades: [number, number, string][] = [
    [3, 9, "#57a94b"],
    [4, 6, "#7ccf69"],
    [5, 3, "#6bbf59"],
    [6, 7, "#96de86"],
    [7, 1, "#57a94b"],
    [8, 5, "#7ccf69"],
    [9, 2, "#6bbf59"],
    [10, 6, "#96de86"],
    [11, 4, "#57a94b"],
    [12, 8, "#7ccf69"],
  ];
  return (
    <Place {...at}>
      {blades.map(([x, top, fill]) => (
        <Px key={x} x={x} y={top} w={1} h={17 - top} fill={fill} />
      ))}
      {blades.map(([x, top]) => (
        <Px key={`t${x}`} x={x} y={top - 1} fill={INK} />
      ))}
      <Box x={3} y={18} w={10} h={8} fill="#e58a5a" />
      <Box x={2} y={16} w={12} h={3} fill="#f09a6b" />
      <Px x={7} y={22} w={2} h={2} fill="#fffaf0" />
      <Px x={6} y={20} fill="#fffaf0" />
      <Px x={7} y={19} w={2} h={1} fill="#fffaf0" />
      <Px x={9} y={20} fill="#fffaf0" />
    </Place>
  );
}

/** A two-level cat tree with a cubby and a dangling pompom. 22 x 28. */
export function CatTreeArt(at: At) {
  return (
    <Place {...at}>
      <Box x={0} y={24} w={22} h={4} fill={WOOD} />
      <Px x={1} y={25} w={20} h={1} fill="#e0b07a" />
      <Box x={4} y={10} w={4} h={14} fill={SISAL} />
      {[12, 14, 16, 18, 20, 22].map((y) => (
        <Px key={`l${y}`} x={5} y={y} w={2} h={1} fill={SISAL_DARK} />
      ))}
      <Box x={15} y={4} w={4} h={11} fill={SISAL} />
      {[6, 8, 10, 12].map((y) => (
        <Px key={`r${y}`} x={16} y={y} w={2} h={1} fill={SISAL_DARK} />
      ))}
      <Box x={9} y={14} w={13} h={10} fill={CARPET} />
      <Px x={13} y={17} w={5} h={1} fill="#4a3560" />
      <Px x={12} y={18} w={7} h={6} fill="#4a3560" />
      <Px x={10} y={15} w={11} h={1} fill={CARPET_LIGHT} />
      <Box x={11} y={1} w={11} h={4} fill={CARPET} />
      <Px x={12} y={2} w={9} h={1} fill={CARPET_LIGHT} />
      <Box x={0} y={7} w={11} h={4} fill={CARPET} />
      <Px x={1} y={8} w={9} h={1} fill={CARPET_LIGHT} />
      <Px x={1} y={11} w={1} h={4} fill={INK} />
      <Box x={0} y={15} w={3} h={3} fill="#ffc94d" />
    </Place>
  );
}

/** A bag of kibble with a food bowl and a water bowl on a mat. 26 x 24. */
export function FoodBowlsArt(at: At) {
  return (
    <Place {...at}>
      <Box x={2} y={4} w={11} h={16} fill="#ffc94d" />
      <Px x={3} y={5} w={9} h={2} fill="#ffe08a" />
      <Px x={5} y={10} w={4} h={3} fill="#5b8def" />
      <Px x={9} y={11} fill="#5b8def" />
      <Px x={10} y={10} fill="#5b8def" />
      <Px x={10} y={12} fill="#5b8def" />
      <Px x={6} y={11} fill={INK} />
      <Px x={4} y={15} w={7} h={1} fill="#e0a92e" />
      <Px x={4} y={17} w={5} h={1} fill="#e0a92e" />
      <Box x={0} y={20} w={26} h={4} fill="#ef6f9a" />
      <Px x={1} y={21} w={24} h={1} fill="#f59bbb" />
      <Px x={15} y={13} w={3} h={1} fill="#8f5a2c" />
      <Px x={14} y={14} w={5} h={1} fill="#a8774c" />
      <Box x={13} y={15} w={7} h={5} fill="#ff7a59" />
      <Px x={14} y={16} w={5} h={1} fill="#ff9b80" />
      <Box x={20} y={15} w={6} h={5} fill="#5b8def" />
      <Px x={21} y={16} w={4} h={1} fill="#bfe6ff" />
    </Place>
  );
}

/** A sisal scratching post with a toy on a string. 14 x 28. */
export function ScratchPostArt(at: At) {
  return (
    <Place {...at}>
      <Box x={0} y={23} w={14} h={5} fill={WOOD} />
      <Px x={1} y={24} w={12} h={1} fill="#e0b07a" />
      <Box x={4} y={5} w={6} h={19} fill={SISAL} />
      {[7, 9, 11, 13, 15, 17, 19, 21].map((y) => (
        <Px key={y} x={5} y={y} w={4} h={1} fill={SISAL_DARK} />
      ))}
      <Box x={2} y={2} w={10} h={4} fill={CARPET} />
      <Px x={3} y={3} w={8} h={1} fill={CARPET_LIGHT} />
      <Px x={11} y={6} w={1} h={5} fill={INK} />
      <Box x={10} y={11} w={3} h={3} fill="#ef6f9a" />
    </Place>
  );
}

/** A round cat bed with a fish toy on its cushion. 24 x 12. */
export function CatBedArt(at: At) {
  return (
    <Place {...at}>
      <Box x={0} y={3} w={24} h={9} fill="#5b8def" />
      <Px x={1} y={4} w={22} h={1} fill="#8fb3f5" />
      <Box x={3} y={5} w={18} h={5} fill="#ffe1d6" />
      <Box x={7} y={4} w={6} h={3} fill="#ffc94d" />
      <Px x={13} y={4} w={1} h={1} fill={INK} />
      <Px x={13} y={5} w={2} h={1} fill="#ffc94d" />
      <Px x={13} y={6} w={1} h={1} fill={INK} />
      <Px x={8} y={5} fill={INK} />
    </Place>
  );
}

// ---------- small things that sit on a desk ----------

/** One of four small pet things on a desk, 7 wide, standing on the line y = 7. */
export function DeskItemArt({ variant, ...at }: At & { variant: number }) {
  switch (variant % 4) {
    case 0: // a mug with cat ears
      return (
        <Place {...at}>
          <Px x={1} y={1} fill={INK} />
          <Px x={5} y={1} fill={INK} />
          <Box x={1} y={2} w={5} h={5} fill="#fffaf0" />
          <Px x={2} y={4} fill={INK} />
          <Px x={4} y={4} fill={INK} />
          <Px x={6} y={3} w={1} h={2} fill={INK} />
        </Place>
      );
    case 1: // a ball of yarn
      return (
        <Place {...at}>
          <Box x={1} y={2} w={5} h={5} fill="#ef6f9a" />
          <Px x={2} y={4} w={3} h={1} fill="#f59bbb" />
          <Px x={0} y={6} fill="#ef6f9a" />
        </Place>
      );
    case 2: // a fish plush
      return (
        <Place {...at}>
          <Box x={0} y={3} w={5} h={4} fill="#5b8def" />
          <Box x={4} y={2} w={3} h={5} fill="#8fb3f5" />
          <Px x={1} y={4} fill={INK} />
        </Place>
      );
    default: // a toy mouse
      return (
        <Place {...at}>
          <Px x={4} y={2} w={2} h={1} fill={INK} />
          <Box x={1} y={3} w={6} h={4} fill="#c9c4d1" />
          <Px x={5} y={4} fill={INK} />
          <Px x={0} y={6} fill={INK} />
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

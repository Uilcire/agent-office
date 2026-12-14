// Pixel-art drawing helpers, ported from the web app's src/pixel/sprite.tsx to
// react-native-svg. Everything is drawn in whole "pixel" units and scaled up.

import type { ReactNode } from 'react';
import Svg, { G, Path, Rect } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';

export const INK = '#2b2433';

/**
 * A drawing as rows of characters, one character per pixel. Each character is
 * a key into a palette; "." is an empty pixel.
 */
export type Grid = string[];

/** Stack drawings: a pixel comes from the last layer that fills it. */
export function stack(...layers: Grid[]): Grid {
  const height = Math.max(...layers.map((layer) => layer.length));
  const width = Math.max(...layers.map((layer) => layer[0]?.length ?? 0));
  const rows: Grid = [];
  for (let y = 0; y < height; y++) {
    let row = '';
    for (let x = 0; x < width; x++) {
      let pixel = '.';
      for (const layer of layers) {
        const candidate = layer[y]?.[x];
        if (candidate && candidate !== '.') pixel = candidate;
      }
      row += pixel;
    }
    rows.push(row);
  }
  return rows;
}

/** One SVG path per palette key, built from horizontal runs of pixels. */
function pathsFor(grid: Grid): [string, string][] {
  const paths = new Map<string, string>();
  grid.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const key = row[x];
      let end = x + 1;
      while (end < row.length && row[end] === key) end++;
      if (key !== '.') paths.set(key, `${paths.get(key) ?? ''}M${x} ${y}h${end - x}v1h${x - end}z`);
      x = end;
    }
  });
  return [...paths];
}

const pathCache = new WeakMap<Grid, [string, string][]>();

/** Draw a grid at (x, y) inside a pixel canvas. Keys missing from the palette are not drawn. */
export function Pixels({
  grid,
  palette,
  x = 0,
  y = 0,
}: {
  grid: Grid;
  palette: Record<string, string>;
  x?: number;
  y?: number;
}) {
  let paths = pathCache.get(grid);
  if (!paths) {
    paths = pathsFor(grid);
    pathCache.set(grid, paths);
  }
  return (
    <G x={x} y={y}>
      {paths.map(([key, d]) => (palette[key] ? <Path key={key} d={d} fill={palette[key]} /> : null))}
    </G>
  );
}

/** A filled rectangle with a one-pixel ink outline drawn inside its bounds. */
export function Box({ x, y, w, h, fill, line = INK }: { x: number; y: number; w: number; h: number; fill: string; line?: string }) {
  return (
    <>
      <Rect x={x} y={y} width={w} height={h} fill={line} />
      <Rect x={x + 1} y={y + 1} width={w - 2} height={h - 2} fill={fill} />
    </>
  );
}

/** A plain rectangle of pixels. */
export function Px({ x, y, w = 1, h = 1, fill, opacity }: { x: number; y: number; w?: number; h?: number; fill: string; opacity?: number }) {
  return <Rect x={x} y={y} width={w} height={h} fill={fill} opacity={opacity} />;
}

/**
 * A canvas measured in pixel units, drawn `scale` points per pixel. Whole
 * numbers keep every pixel the same size.
 */
export function PixelCanvas({
  width,
  height,
  scale,
  viewBox,
  style,
  children,
}: {
  width: number;
  height: number;
  scale: number;
  viewBox?: string;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <Svg width={width * scale} height={height * scale} viewBox={viewBox ?? `0 0 ${width} ${height}`} style={style}>
      {children}
    </Svg>
  );
}

function channel(hex: string, index: number): number {
  return parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
}

/** Mix a "#rrggbb" color toward another by `amount` (0 keeps it, 1 replaces it). */
export function mix(hex: string, toward: string, amount: number): string {
  const part = (index: number) =>
    Math.round(channel(hex, index) + (channel(toward, index) - channel(hex, index)) * amount)
      .toString(16)
      .padStart(2, '0');
  return `#${part(0)}${part(1)}${part(2)}`;
}

export const darken = (hex: string, amount: number) => mix(hex, '#1a1420', amount);
export const lighten = (hex: string, amount: number) => mix(hex, '#ffffff', amount);

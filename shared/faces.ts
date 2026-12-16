// Smooth vector avatar heads (64x64), shared by web and phone.
// Each teammate kind is a short list of SVG paths; the signature colour
// paints the clothes and the background tint.
import type { Character } from "./types";

export interface Shape { d: string; fill?: string; stroke?: string; sw?: number }
interface HumanOpts {
  skin: string; hair?: string; shirt?: string; hairStyle?: string; eyes?: string; face?: string;
  beard?: string; hat?: string; hatColor?: string; tie?: string; collar?: boolean; headphones?: boolean;
}

// Smooth avatar heads, 64x64. Each shape is a path.
function C(cx: number,cy: number,r: number): string {return `M${cx-r} ${cy}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0z`}
function E(cx: number,cy: number,rx: number,ry: number): string {return `M${cx-rx} ${cy}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0z`}
function R(x: number,y: number,w: number,h: number,r: number): string {return `M${x+r} ${y}h${w-2*r}a${r} ${r} 0 0 1 ${r} ${r}v${h-2*r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w-2*r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h-2*r)}a${r} ${r} 0 0 1 ${r} ${-r}z`}
const INK='#2a2730';
const SK=['#f6d3b8','#e8b48f','#c68a5e','#8d5b3e','#5f3e2c'];
export function mix(a: string,b: string,t: number): string {const p=(h: string)=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const x=p(a),y=p(b);return'#'+x.map((v,i)=>Math.round(v+(y[i]-v)*t).toString(16).padStart(2,'0')).join('')}
function human(o: HumanOpts,color: string): Shape[] {
  const s: Shape[]=[],skin=o.skin,hair=o.hair||'#3a2a22';
  const shirt=o.shirt||color;
  // shoulders
  s.push({d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:shirt});
  if(o.hairStyle==='long') s.push({d:'M16 30c0-12 7-19 16-19s16 7 16 19v18c-4 3-8 3-10 0h-12c-2 3-6 3-10 0z',fill:hair});
  s.push({d:'M27 40h10v8c-3 2-7 2-10 0z',fill:mix(skin,INK,0.12)}); // neck
  s.push({d:E(32,29,12,13.5),fill:skin}); // head
  s.push({d:C(20.5,30,2.6),fill:skin},{d:C(43.5,30,2.6),fill:skin}); // ears
  const hs=o.hairStyle;
  if(hs==='short') s.push({d:'M20 27c0-9 5-14 12-14s12 5 12 14c-2-4-5-6-9-6h-6c-4 0-7 2-9 6z',fill:hair});
  if(hs==='side') s.push({d:'M20 28c-1-10 5-15 12-15 8 0 13 5 12 15-3-5-9-8-17-7-3 0-5 3-7 7z',fill:hair});
  if(hs==='long') s.push({d:'M20 29c0-10 5-16 12-16s12 6 12 16c-5-2-9-6-11-10-3 5-8 8-13 10z',fill:hair});
  if(hs==='curly') s.push({d:C(23,20,5)+C(29,16,5.5)+C(36,16,5.5)+C(42,21,5)+C(20,26,4)+C(44,27,4),fill:hair});
  if(hs==='bun') s.push({d:C(32,11,5),fill:hair},{d:'M20 27c0-9 5-14 12-14s12 5 12 14c-3-5-7-7-12-7s-9 2-12 7z',fill:hair});
  if(hs==='bald') s.push({d:'M20 31c0-3 1-5 2-6v8zM44 31c0-3-1-5-2-6v8z',fill:hair});
  if(hs==='mohawk') s.push({d:'M29 8h6l1 14h-8z',fill:hair},{d:'M21 28c1-4 2-6 4-7v5zM43 28c-1-4-2-6-4-7v5z',fill:mix(skin,INK,0.25)});
  // eyes
  if(o.eyes==='shades') s.push({d:'M22 27h20v2c0 4-2 6-5 6s-5-2-5-5c0 3-2 5-5 5s-5-2-5-6z',fill:INK});
  else s.push({d:C(27.5,30,1.7)+C(36.5,30,1.7),fill:INK});
  if(o.eyes==='glasses') s.push({d:C(27.5,30,4.6)+C(36.5,30,4.6)+'M32 30h0',fill:'none',stroke:INK,sw:1.6},{d:'M31.6 29.5h0.8',fill:'none',stroke:INK,sw:1.6});
  if(o.eyes==='patch') s.push({d:C(27.5,30,3.4),fill:INK},{d:'M20 24l24 4',stroke:INK,sw:1.2,fill:'none'});
  // brows
  if(!o.hat||o.hat==='cap') s.push({d:'M25 25.5h5M34 25.5h5',stroke:mix(hair,INK,0.3),sw:1.4,fill:'none'});
  // mouth / facial hair
  if(o.face==='beard') s.push({d:'M20 31c1 10 5 15 12 15s11-5 12-15c-2 4-5 6-8 6h-8c-3 0-6-2-8-6z',fill:o.beard||hair});
  if(o.face==='long') s.push({d:'M20 31c0 14 5 24 12 26 7-2 12-12 12-26-2 4-5 6-8 6h-8c-3 0-6-2-8-6z',fill:o.beard||hair});
  if(o.face==='goatee') s.push({d:'M29 38h6c0 3-1 5-3 5s-3-2-3-5z',fill:o.beard||hair});
  if(o.face==='mustache'||o.face==='beard'||o.face==='long') s.push({d:'M25.5 36.5c2-2.5 4.5-2.5 6.5-1 2-1.5 4.5-1.5 6.5 1-2 1.2-4.5 1.2-6.5 0-2 1.2-4.5 1.2-6.5 0z',fill:o.beard||hair});
  else s.push({d:'M29 37c2 1.6 4 1.6 6 0',stroke:mix(skin,INK,0.55),sw:1.4,fill:'none'});
  s.push({d:C(24.5,34.5,1.8)+C(39.5,34.5,1.8),fill:mix(skin,'#ff6b6b',0.25)}); // cheeks
  // extras
  if(o.tie) s.push({d:'M30 47h4l1 3-3 10-3-10z',fill:o.tie},{d:'M26 46l6 4 6-4',stroke:'#fff',sw:2,fill:'none'});
  if(o.collar) s.push({d:'M26 46l6 5 6-5',stroke:'#fff',sw:2.2,fill:'none'});
  if(o.headphones) s.push({d:'M19 30c0-11 6-17 13-17s13 6 13 17',stroke:INK,sw:2.4,fill:'none'},{d:R(16,26,6,10,3)+R(42,26,6,10,3),fill:color});
  const hat=o.hat;
  if(hat==='wizard') s.push({d:'M14 22c6-2 30-2 36 0-4 3-32 3-36 0z',fill:color},{d:'M20 21c4-6 8-14 16-17-2 5 0 10 8 17z',fill:color},{d:'M31 13l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z',fill:'#ffd34d'});
  if(hat==='beanie') s.push({d:'M19 25c0-9 6-14 13-14s13 5 13 14z',fill:o.hatColor||color},{d:R(18,22,28,5,2.5),fill:mix(o.hatColor||color,'#ffffff',0.35)},{d:C(32,10,2.6),fill:mix(o.hatColor||color,'#ffffff',0.35)});
  if(hat==='chef') s.push({d:C(25,12,6)+C(32,9,7)+C(39,12,6),fill:'#fff'},{d:R(22,13,20,10,2),fill:'#fff'},{d:'M22 21h20',stroke:'#e4e1da',sw:1.2,fill:'none'});
  if(hat==='cowboy') s.push({d:'M10 22c8 4 36 4 44 0-3 4-38 6-44 0z',fill:o.hatColor||color},{d:'M21 21c0-7 3-11 6-11 2 0 3 1 5 1s3-1 5-1c3 0 6 4 6 11z',fill:o.hatColor||color},{d:'M21 19h22v2.5H21z',fill:mix(o.hatColor||color,INK,0.35)});
  if(hat==='fedora') s.push({d:'M13 22c6 3 32 3 38 0-2 3-36 4-38 0z',fill:o.hatColor||color},{d:'M21 21c0-6 3-10 11-10s11 4 11 10z',fill:o.hatColor||color},{d:'M21 18h22v3H21z',fill:color});
  if(hat==='cap') s.push({d:'M20 24c0-8 5-12 12-12s12 4 12 12z',fill:color},{d:'M32 22c6-1 13 0 17 3-5 1-12 1-17 0z',fill:mix(color,INK,0.2)});
  if(hat==='pirate') s.push({d:'M12 21c4-8 12-11 20-11s16 3 20 11c-6 3-34 3-40 0z',fill:INK},{d:C(32,15,2.4),fill:'#fff'});
  if(hat==='viking') s.push({d:'M19 24c0-8 6-12 13-12s13 4 13 12z',fill:'#9aa3b5'},{d:'M19 21c-6-1-8-6-7-11 2 4 5 6 8 6zM45 21c6-1 8-6 7-11-2 4-5 6-8 6z',fill:'#efe3c2'},{d:'M18 23h28v2.6H18z',fill:'#7d8596'});
  if(hat==='band') s.push({d:'M20 24h24v4H20z',fill:color},{d:'M44 25l6-2-1 4zM44 27l5 3-1-4z',fill:color});
  return s;
}
const KINDS: Record<Character,(o: string)=>Shape[]>={
 mustache:(o)=>human({skin:SK[1],hairStyle:'short',hair:'#5a3a26',face:'mustache'},o),
 lumberjack:(o)=>human({skin:SK[0],hairStyle:'short',hair:'#b5562b',face:'beard',hat:'beanie',hatColor:'#e07b39',shirt:mix(o,INK,0.1)},o),
 manager:(o)=>human({skin:SK[2],hairStyle:'side',hair:'#2a2230',tie:o,shirt:'#5f6470'},o),
 professor:(o)=>human({skin:SK[0],hairStyle:'bald',hair:'#b9b9b9',face:'beard',beard:'#d6d6d6',eyes:'glasses',collar:true},o),
 designer:(o)=>human({skin:SK[1],hairStyle:'long',hair:'#7b4fc9'},o),
 punk:(o)=>human({skin:SK[3],hairStyle:'mohawk',hair:'#6bd14b',eyes:'shades',face:'goatee',beard:'#2a1f1a',shirt:'#2d2a33'},o),
 dj:(o)=>human({skin:SK[4],hairStyle:'curly',hair:'#1e1a1a',headphones:true},o),
 scholar:(o)=>human({skin:SK[0],hairStyle:'bun',hair:'#b0412e',eyes:'glasses',collar:true},o),
 wizard:(o)=>human({skin:SK[0],hairStyle:'none',face:'long',beard:'#eeeeee',hat:'wizard'},o),
 chef:(o)=>human({skin:SK[1],hairStyle:'none',face:'mustache',hair:'#2a1f1a',hat:'chef',shirt:'#ffffff',collar:false},o),
 cowboy:(o)=>human({skin:SK[2],hairStyle:'short',hair:'#3a2618',face:'mustache',hat:'cowboy',hatColor:'#9a6a3a'},o),
 detective:(o)=>human({skin:SK[1],hairStyle:'none',eyes:'glasses',hat:'fedora',hatColor:'#6a6a72',shirt:'#a8865a',collar:true},o),
 pirate:(o)=>human({skin:SK[2],hairStyle:'none',face:'beard',beard:'#2a1f1a',eyes:'patch',hat:'pirate'},o),
 viking:(o)=>human({skin:SK[0],hairStyle:'none',face:'long',beard:'#e07b39',hat:'viking',shirt:'#7a5634'},o),
 ninja:(o)=>{const s: Shape[]=[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:'#2b2d3c'},{d:E(32,29,13,14.5),fill:'#2b2d3c'},{d:R(21,26,22,8,4),fill:SK[1]},{d:C(27.5,30,1.7)+C(36.5,30,1.7),fill:INK},{d:'M19 23h26v3.4H19z',fill:o},{d:'M44 24l7-3-1 5zM44 26l6 4-2-5z',fill:o}];return s},
 knight:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:'#9aa3b5'},{d:'M24 47h16v17H24z',fill:o},{d:'M19 30c0-11 6-17 13-17s13 6 13 17v10c0 4-6 7-13 7s-13-3-13-7z',fill:'#b5bdcc'},{d:'M22 28h20v3.4H22z',fill:INK},{d:'M32 13v21',stroke:'#8e97a8',sw:1.4,fill:'none'},{d:'M30 13c0-6 3-9 8-9-2 3-3 6-3 9z',fill:'#d9534a'}],
 astronaut:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:'#eceef3'},{d:R(26,52,6,5,1.5),fill:o},{d:R(34,52,6,5,1.5),fill:'#3fa7d6'},{d:C(32,29,16),fill:'#eceef3'},{d:R(21,21,22,16,8),fill:'#2f5d8a'},{d:'M25 25c2-2 5-3 8-2',stroke:'#cdeaff',sw:2,fill:'none'}],
 skeleton:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:o},{d:'M24 50h16M23 55h18M24 60h16',stroke:'#efe9d8',sw:2.4,fill:'none'},{d:'M20 28c0-9 5-15 12-15s12 6 12 15c0 5-2 8-4 9v5h-16v-5c-2-1-4-4-4-9z',fill:'#efe9d8'},{d:E(26.5,29,3.4,3.8)+E(37.5,29,3.4,3.8),fill:INK},{d:'M32 33l-1.6 3h3.2z',fill:INK},{d:'M27 39v3M30 39v3M34 39v3M37 39v3',stroke:INK,sw:1.2,fill:'none'}],
 zombie:(o)=>human({skin:'#93b27a',hairStyle:'short',hair:'#3b3a30',shirt:mix(o,'#8a7f9e',0.4)},o).concat([{d:'M35 24l4 3M36 27l3-2',stroke:'#c23b3b',sw:1.2,fill:'none'}]),
 ghost:(o)=>[{d:'M16 60V30c0-11 7-18 16-18s16 7 16 18v30l-4-3-4 3-4-3-4 3-4-3-4 3-4-3z',fill:'#f3f5f9'},{d:E(27,30,2.8,3.6)+E(37,30,2.8,3.6),fill:INK},{d:E(32,38,2.4,2.8),fill:INK},{d:C(22,35,2)+C(42,35,2),fill:mix(o,'#ffffff',0.5)}],
 robot:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:o},{d:C(26,55,2)+C(32,55,2),fill:'#ffd34d'},{d:'M32 12V6',stroke:'#8e97a8',sw:2,fill:'none'},{d:C(32,5,2.6),fill:'#d9534a'},{d:R(18,12,28,28,7),fill:'#b5bdcc'},{d:R(21,19,22,11,5),fill:INK},{d:C(27,24.5,2.2)+C(37,24.5,2.2),fill:'#7ff0ff'},{d:'M26 35h12',stroke:'#7d8596',sw:2,fill:'none'},{d:R(15,22,3,8,1.5)+R(46,22,3,8,1.5),fill:'#8e97a8'},{d:'M28 40h8v6h-8z',fill:'#8e97a8'}],
 alligator:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:o},{d:'M24 47c2 6 14 6 16 0v17H24z',fill:'#d9e3a0'},{d:'M18 30c0-9 6-15 14-15s14 6 14 15c4 0 10 1 12 4 0 5-6 8-16 8H22c-3 0-4-6-4-12z',fill:'#4f9a4a'},{d:C(25,16,4.5)+C(37,16,4.5),fill:'#4f9a4a'},{d:C(25,16,2.8)+C(37,16,2.8),fill:'#f2c64b'},{d:'M25 14.5v3M37 14.5v3',stroke:INK,sw:1.6,fill:'none'},{d:'M24 37h33',stroke:'#2f6a2b',sw:1.4,fill:'none'},{d:'M30 37l1.5 2.5L33 37l1.5 2.5L36 37l1.5 2.5L39 37l1.5 2.5L42 37l1.5 2.5L45 37',stroke:'#fff',sw:1.2,fill:'none'},{d:C(53,33,0.9)+C(50,33,0.9),fill:'#2f6a2b'}],
 alien:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:'#b9c2d0'},{d:'M24 14l-5-8M40 14l5-8',stroke:'#8fd36a',sw:2,fill:'none'},{d:C(19,6,2.6)+C(45,6,2.6),fill:o},{d:'M17 28c0-10 7-16 15-16s15 6 15 16c0 10-8 18-15 18s-15-8-15-18z',fill:'#8fd36a'},{d:'M20 28c2-4 6-5 9-3 0 4-3 7-7 7-2 0-3-2-2-4zM44 28c-2-4-6-5-9-3 0 4 3 7 7 7 2 0 3-2 2-4z',fill:INK},{d:C(23,27,1)+C(37,27,1),fill:'#fff'},{d:'M29 39c2 1.2 4 1.2 6 0',stroke:'#3f7a2a',sw:1.4,fill:'none'}],
 cyclops:(o)=>[{d:'M10 64c0-12 10-18 22-18s22 6 22 18z',fill:mix(o,INK,0.15)},{d:'M19 16c-3-4-3-8-1-11 1 4 4 6 6 7zM45 16c3-4 3-8 1-11-1 4-4 6-6 7z',fill:'#efe3c2'},{d:R(16,13,32,34,14),fill:o},{d:C(32,27,8),fill:'#fff'},{d:C(32,28,4),fill:INK},{d:C(33.5,26.5,1.2),fill:'#fff'},{d:'M25 40h14',stroke:INK,sw:1.6,fill:'none'},{d:'M28 40v2.5M32 40v2.5M36 40v2.5',stroke:'#fff',sw:1.6,fill:'none'}],
};

/** Paths for one avatar, back to front. */
export function faceShapes(kind: Character, color: string): Shape[] {
  return (KINDS[kind] ?? KINDS.mustache)(color);
}

/** Light background circle behind the head. */
export function faceTint(color: string): string {
  return mix(color, "#ffffff", 0.75);
}

const NAMES: Record<Character, string> = {
  mustache: "Mustache", lumberjack: "Lumberjack", manager: "Manager", professor: "Professor",
  designer: "Designer", punk: "Punk", dj: "DJ", scholar: "Scholar", wizard: "Wizard",
  knight: "Knight", astronaut: "Astronaut", ninja: "Ninja", pirate: "Pirate", chef: "Chef",
  detective: "Detective", cowboy: "Cowboy", viking: "Viking", skeleton: "Skeleton",
  zombie: "Zombie", ghost: "Ghost", robot: "Robot", alligator: "Alligator", alien: "Alien",
  cyclops: "Cyclops",
};

export function characterLabel(kind: Character): string {
  return NAMES[kind] ?? "Teammate";
}

export function isCharacter(kind: unknown): kind is Character {
  return typeof kind === "string" && kind in NAMES;
}

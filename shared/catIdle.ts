// The small things a cat does now and then while it sits at its desk: a blink,
// an ear twitch, a tail flick, a yawn or a stretch. Shared by the web app and
// the phone app, which each draw the poses in their own character.tsx.

export type CatPose = "none" | "blink" | "ear" | "tail" | "yawn" | "stretch";

/** One idle action: how long to wait before it, then its frames (pose, milliseconds). */
export interface IdleAction {
  wait: number;
  frames: [CatPose, number][];
}

/**
 * The next idle action. A sleeping cat only twitches an ear or flicks its
 * tail; an awake one mostly blinks, and now and then yawns or stretches.
 */
export function nextIdle(asleep: boolean, random: () => number = Math.random): IdleAction {
  const wait = 3000 + Math.floor(random() * 9000);
  const r = random();
  if (asleep) {
    return r < 0.5
      ? { wait: wait * 1.5, frames: [["ear", 180], ["none", 140], ["ear", 180]] }
      : { wait: wait * 1.5, frames: [["tail", 260], ["none", 260], ["tail", 260]] };
  }
  if (r < 0.28) return { wait, frames: [["blink", 140]] };
  if (r < 0.4) return { wait, frames: [["blink", 120], ["none", 120], ["blink", 120]] };
  if (r < 0.56) return { wait, frames: [["ear", 180], ["none", 140], ["ear", 180]] };
  if (r < 0.78) return { wait, frames: [["tail", 200], ["none", 200], ["tail", 200], ["none", 200], ["tail", 200]] };
  if (r < 0.9) return { wait, frames: [["yawn", 1100]] };
  return { wait, frames: [["stretch", 900]] };
}

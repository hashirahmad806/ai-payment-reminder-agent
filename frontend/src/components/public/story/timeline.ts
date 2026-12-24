/** The home story runs from 0 (first screen) to 4 (delivered). One unit is one screen of scrolling. */
export const STORY_END = 4

export function clamp01(value: number) {
  return Math.min(1, Math.max(0, value))
}

/** Eases from 0 to 1 while the story moves from `from` to `to`. */
export function phase(at: number, from: number, to: number) {
  const x = clamp01((at - from) / (to - from))
  return x * x * (3 - 2 * x)
}

export function storyPosition(sectionTop: number, screenHeight: number) {
  return Math.max(0, -sectionTop / Math.max(1, screenHeight))
}

export function storyState(at: number) {
  return {
    /** The wheel of cards turns until the late payment faces the visitor. */
    wheel: phase(at, 0, 0.9),
    lift: phase(at, 0.6, 1.05),
    recede: phase(at, 1.05, 1.75),
    /** Half turns: 1 shows the message, 2 shows the card again. */
    flips: phase(at, 1.35, 1.85) + phase(at, 3.3, 3.75),
    gate: phase(at, 2.1, 2.7),
    approved: phase(at, 3.12, 3.28),
    pass: phase(at, 3.2, 3.95),
  }
}

/** How far plate `index` is pulled out of the stack. Plate 0 belongs to the first screen after the opening one. */
export function stackWeight(at: number, index: number, count: number) {
  const leaves = index === count - 1 ? 0 : phase(at, index + 1.3, index + 1.7)
  return phase(at, index + 0.35, index + 0.85) * (1 - leaves)
}

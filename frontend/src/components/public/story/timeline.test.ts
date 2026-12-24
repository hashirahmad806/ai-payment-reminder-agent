import { expect, it } from 'vitest'
import { STORY_END, stackWeight, storyPosition, storyState } from './timeline'

it('follows the scroll, starting at the top', () => {
  expect(storyPosition(300, 900)).toBe(0)
  expect(storyPosition(-1800, 900)).toBe(2)
  expect(storyState(storyPosition(-9000, 900))).toEqual(storyState(STORY_END))
})

it('never lets the message through the gate before it is approved', () => {
  for (let at = 0; at <= STORY_END; at += 0.01) {
    const { approved, pass } = storyState(at)
    if (pass > 0.15) expect(approved).toBe(1)
  }
})

it('holds the message at a waiting gate while the visitor reads the approval step', () => {
  expect(storyState(3)).toMatchObject({ gate: 1, approved: 0, pass: 0, flips: 1 })
})

it('shows exactly one plate on each step of How it works', () => {
  for (let screen = 1; screen <= 6; screen += 1) {
    expect(Array.from({ length: 6 }, (_, index) => stackWeight(screen, index, 6))).toEqual([1, 2, 3, 4, 5, 6].map((step) => (step === screen ? 1 : 0)))
  }
})

it('ends with the card facing the visitor on the far side', () => {
  expect(storyState(STORY_END)).toMatchObject({ approved: 1, pass: 1, flips: 2 })
})

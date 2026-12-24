import { expect, it } from 'vitest'
import { STORY_END, storyPosition, storyState } from './timeline'

it('follows the scroll and stops at both ends', () => {
  expect(storyPosition(300, 900)).toBe(0)
  expect(storyPosition(-1800, 900)).toBe(2)
  expect(storyPosition(-9000, 900)).toBe(STORY_END)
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

it('ends with the card facing the visitor on the far side', () => {
  expect(storyState(STORY_END)).toMatchObject({ approved: 1, pass: 1, flips: 2 })
})

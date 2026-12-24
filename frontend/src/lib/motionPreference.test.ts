import { afterEach, expect, it } from 'vitest'
import { applyMotion, chooseMotion, currentMotion } from './motionPreference'
import { prefersReducedMotion } from './publicMotion'

afterEach(() => {
  window.localStorage.clear()
  applyMotion()
})

it('follows the computer until the visitor chooses, then remembers the choice', () => {
  applyMotion()
  expect(document.documentElement.dataset.motion).toBe('full')
  chooseMotion('reduced')
  expect(currentMotion()).toBe('reduced')
  expect(document.documentElement.dataset.motion).toBe('reduced')
  expect(prefersReducedMotion()).toBe(true)
  chooseMotion('full')
  expect(prefersReducedMotion()).toBe(false)
})

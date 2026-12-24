import { expect, it } from 'vitest'
import { codeFromPaste, readSignUpPass, signUpLink } from './signUpLink'

it('keeps the code after the # so it is never sent to a server', () => {
  const link = new URL(signUpLink('activate', 'a-b_C1'))
  expect(link.pathname + link.search).toBe('/onboarding')
  expect(readSignUpPass(link.hash)).toEqual({ kind: 'activate', code: 'a-b_C1' })
})

it('reads a pasted link or a bare code', () => {
  expect(codeFromPaste(` ${signUpLink('invite', 'xyz')} `)).toBe('xyz')
  expect(codeFromPaste(' xyz ')).toBe('xyz')
  expect(readSignUpPass('#overview')).toBeNull()
})

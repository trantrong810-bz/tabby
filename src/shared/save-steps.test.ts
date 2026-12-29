import { describe, expect, it } from 'vitest'
import { nextSaveStep } from './save-steps'
import type { SaveCheck } from './types'

const check = (patch: Partial<SaveCheck> = {}): SaveCheck => ({
  signIn: 'in',
  existing: null,
  move: 'no',
  ...patch,
})
const has = (open: boolean) => ({ accountId: 17, open })

describe('nextSaveStep', () => {
  it.each(['in', 'unknown'] as const)('saves at once when sign-in is %s', (signIn) => {
    expect(nextSaveStep(check({ signIn }), {})).toBe('save')
    expect(nextSaveStep(check({ signIn, move: 'sure' }), {})).toBe('save')
  })

  it('never saves a page that is certainly signed out', () => {
    expect(nextSaveStep(check({ signIn: 'out' }), { signIn: true, account: 'new' })).toBe(
      'signedOut',
    )
  })

  it('asks in the order of the flow', () => {
    const all = check({ signIn: 'maybeOut', existing: has(false), move: 'warn' })
    expect(nextSaveStep(all, {})).toBe('askSignIn')
    expect(nextSaveStep(all, { signIn: true })).toBe('askExisting')
    expect(nextSaveStep(all, { signIn: true, account: 17 })).toBe('askMove')
    expect(nextSaveStep(all, { signIn: true, account: 'new', move: true })).toBe('save')
  })

  it('only updates the account that was found, open or not', () => {
    expect(nextSaveStep(check({ existing: has(true) }), {})).toBe('askExisting')
    expect(nextSaveStep(check({ existing: has(true) }), { account: 17 })).toBe('save')
    expect(nextSaveStep(check({ existing: has(true) }), { account: 'new' })).toBe('save')
    expect(nextSaveStep(check({ existing: has(false) }), { account: 18 })).toBe('askExisting')
    expect(nextSaveStep(check(), { account: 17 })).toBe('askExisting')
  })
})

import { describe, expect, it } from 'vitest'
import { isAddressBarShortcut, isPaletteShortcut, type ShortcutInput } from './shortcuts'

const key = (patch: Partial<ShortcutInput>): ShortcutInput => ({
  type: 'keyDown',
  key: 'k',
  control: true,
  meta: false,
  alt: false,
  shift: false,
  ...patch,
})

describe('isPaletteShortcut', () => {
  it('matches Ctrl+K and Cmd+K on key down', () => {
    expect(isPaletteShortcut(key({}))).toBe(true)
    expect(isPaletteShortcut(key({ key: 'K' }))).toBe(true)
    expect(isPaletteShortcut(key({ control: false, meta: true }))).toBe(true)
  })

  it('ignores other keys, key up and extra modifiers', () => {
    expect(isPaletteShortcut(key({ key: 'f' }))).toBe(false)
    expect(isPaletteShortcut(key({ type: 'keyUp' }))).toBe(false)
    expect(isPaletteShortcut(key({ control: false }))).toBe(false)
    expect(isPaletteShortcut(key({ shift: true }))).toBe(false)
    expect(isPaletteShortcut(key({ alt: true }))).toBe(false)
  })
})

describe('isAddressBarShortcut', () => {
  const k = (key: string, mods: Partial<ShortcutInput> = {}): ShortcutInput => ({
    type: 'keyDown',
    key,
    control: false,
    meta: false,
    alt: false,
    shift: false,
    ...mods,
  })
  it('matches Ctrl+L, Cmd+L, F6 and Alt+D on key down', () => {
    expect(isAddressBarShortcut(k('l', { control: true }))).toBe(true)
    expect(isAddressBarShortcut(k('L', { meta: true }))).toBe(true)
    expect(isAddressBarShortcut(k('F6'))).toBe(true)
    expect(isAddressBarShortcut(k('d', { alt: true }))).toBe(true)
  })
  it('ignores other keys, key up and extra modifiers', () => {
    expect(isAddressBarShortcut(k('l'))).toBe(false)
    expect(isAddressBarShortcut({ ...k('l', { control: true }), type: 'keyUp' })).toBe(false)
    expect(isAddressBarShortcut(k('l', { control: true, shift: true }))).toBe(false)
    expect(isAddressBarShortcut(k('F6', { control: true }))).toBe(false)
    expect(isAddressBarShortcut(k('d', { control: true }))).toBe(false)
  })
})

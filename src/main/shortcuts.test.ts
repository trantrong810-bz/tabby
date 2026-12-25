import { describe, expect, it } from 'vitest'
import {
  isAddressBarShortcut,
  isPaletteShortcut,
  pageShortcut,
  type ShortcutInput,
} from './shortcuts'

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

describe('pageShortcut', () => {
  it('names the tab shortcuts of Chrome', () => {
    expect(pageShortcut(key({ key: 't' }))).toBe('newPage')
    expect(pageShortcut(key({ key: 'T', shift: true }))).toBe('reopenPage')
    expect(pageShortcut(key({ key: 'w' }))).toBe('closePage')
    expect(pageShortcut(key({ key: 'W' }))).toBe('closePage')
    expect(pageShortcut(key({ key: 'Tab' }))).toBe('nextPage')
    expect(pageShortcut(key({ key: 'Tab', shift: true }))).toBe('previousPage')
    expect(pageShortcut(key({ key: 't', control: false, meta: true }))).toBe('newPage')
  })

  it('ignores other keys, key up and extra modifiers', () => {
    expect(pageShortcut(key({ key: 'f' }))).toBeNull()
    expect(pageShortcut(key({ key: 't', type: 'keyUp' }))).toBeNull()
    expect(pageShortcut(key({ key: 't', control: false }))).toBeNull()
    expect(pageShortcut(key({ key: 'Tab', control: false }))).toBeNull()
    expect(pageShortcut(key({ key: 'Tab', control: false, meta: true }))).toBeNull()
    expect(pageShortcut(key({ key: 'w', shift: true }))).toBeNull()
    for (const k of ['t', 'w', 'Tab']) expect(pageShortcut(key({ key: k, alt: true }))).toBeNull()
  })

  const none = { control: false }

  it('goes back, forward and home with Alt', () => {
    expect(pageShortcut(key({ ...none, alt: true, key: 'ArrowLeft' }))).toBe('goBack')
    expect(pageShortcut(key({ ...none, alt: true, key: 'ArrowRight' }))).toBe('goForward')
    expect(pageShortcut(key({ ...none, alt: true, key: 'Home' }))).toBe('goHome')
    for (const k of ['ArrowLeft', 'ArrowRight', 'Home']) {
      expect(pageShortcut(key({ ...none, key: k }))).toBeNull()
      expect(pageShortcut(key({ key: k }))).toBeNull()
      expect(pageShortcut(key({ alt: true, key: k }))).toBeNull()
      expect(pageShortcut(key({ ...none, alt: true, shift: true, key: k }))).toBeNull()
      expect(pageShortcut(key({ ...none, alt: true, meta: true, key: k }))).toBeNull()
      expect(pageShortcut(key({ ...none, alt: true, key: k, type: 'keyUp' }))).toBeNull()
    }
  })

  it('reloads with F5 and Ctrl+R, without the cache when Shift or Ctrl+F5 is held', () => {
    expect(pageShortcut(key({ ...none, key: 'F5' }))).toBe('reload')
    expect(pageShortcut(key({ key: 'r' }))).toBe('reload')
    expect(pageShortcut(key({ key: 'r', control: false, meta: true }))).toBe('reload')
    expect(pageShortcut(key({ key: 'R', shift: true }))).toBe('hardReload')
    expect(pageShortcut(key({ key: 'F5' }))).toBe('hardReload')
    expect(pageShortcut(key({ ...none, key: 'F5', shift: true }))).toBe('hardReload')
    expect(pageShortcut(key({ ...none, key: 'r' }))).toBeNull()
    expect(pageShortcut(key({ ...none, key: 'F5', alt: true }))).toBeNull()
    expect(pageShortcut(key({ key: 'r', alt: true }))).toBeNull()
    expect(pageShortcut(key({ ...none, key: 'F5', type: 'keyUp' }))).toBeNull()
  })

  it('picks a tab with Ctrl+1 to Ctrl+8, and the last one with Ctrl+9', () => {
    for (let n = 1; n <= 8; n++)
      expect(pageShortcut(key({ key: String(n), code: `Digit${n}` }))).toBe(`page${n}`)
    expect(pageShortcut(key({ key: '9', code: 'Digit9' }))).toBe('lastPage')
    expect(pageShortcut(key({ key: '3', code: 'Numpad3' }))).toBe('page3')
    expect(pageShortcut(key({ key: '2', control: false, meta: true }))).toBe('page2')
    // Ctrl+0 là zoom về 100%.
    expect(pageShortcut(key({ key: '0', code: 'Digit0' }))).toBeNull()
    expect(pageShortcut(key({ ...none, key: '1', code: 'Digit1' }))).toBeNull()
    expect(pageShortcut(key({ key: '1', code: 'Digit1', alt: true }))).toBeNull()
    expect(pageShortcut(key({ key: '!', code: 'Digit1', shift: true }))).toBeNull()
  })

  it('knows the number row by its place, but not the number pad with Num Lock off', () => {
    expect(pageShortcut(key({ key: 'ă', code: 'Digit1' }))).toBe('page1')
    expect(pageShortcut(key({ key: 'ArrowLeft', code: 'Numpad4' }))).toBeNull()
  })
})

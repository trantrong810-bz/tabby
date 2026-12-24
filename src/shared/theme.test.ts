import { describe, expect, it } from 'vitest'
import { isThemeChoice, resolveTheme, themeSource } from './theme'

describe('theme', () => {
  it('accepts only the known choices', () => {
    expect(['modern', 'light', 'dark', 'system'].every(isThemeChoice)).toBe(true)
    for (const v of ['', 'Dark', null, undefined, 1, {}]) expect(isThemeChoice(v)).toBe(false)
  })

  it('follows Windows only for the system choice', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
    expect(resolveTheme('modern', true)).toBe('modern')
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })

  it('tells web pages light or dark, and leaves modern to Windows', () => {
    expect(themeSource('light')).toBe('light')
    expect(themeSource('dark')).toBe('dark')
    expect(themeSource('modern')).toBe('system')
    expect(themeSource('system')).toBe('system')
  })
})

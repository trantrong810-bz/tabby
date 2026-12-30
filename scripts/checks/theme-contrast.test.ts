import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Tương phản chữ và nền của ba theme (docs/plans/theme.md): chữ thường từ 4,5:1.

const css = readFileSync(join(import.meta.dirname, '../../src/renderer/src/styles.css'), 'utf8')

type Rgba = [number, number, number, number]

function tokens(theme: string): Map<string, string> {
  const block = (selector: string): string => {
    const at = css.indexOf(selector)
    return css.slice(at, css.indexOf('\n}\n', at))
  }
  // `:root` đứng trước: token giống nhau ở mọi theme, theme khai báo lại thì theo theme.
  const both = block(':root {') + block(`[data-theme='${theme}'] {`)
  return new Map([...both.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!]))
}

function parse(value: string): Rgba {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
    const n = Number.parseInt(full, 16)
    return [n >> 16, (n >> 8) & 255, n & 255, 1]
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/.exec(value)
  if (!rgb) throw new Error(`cannot read colour ${value}`)
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), Number(rgb[4]) / 100]
}

const over = (top: Rgba, base: Rgba): Rgba => [
  top[0] * top[3] + base[0] * (1 - top[3]),
  top[1] * top[3] + base[1] * (1 - top[3]),
  top[2] * top[3] + base[2] * (1 - top[3]),
  1,
]

function luminance([r, g, b]: Rgba): number {
  const channel = (v: number): number => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(fg: Rgba, bg: Rgba): number {
  const a = luminance(over(fg, bg))
  const b = luminance(bg)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** [chữ, nền] trên thẻ nội dung. */
const CARD: [string, string][] = [
  ...['--card-surface', '--card-popup', '--card-surface-muted', '--card-selected'].flatMap(
    (bg): [string, string][] => [
      ['--card-text', bg],
      ['--card-text-muted', bg],
    ],
  ),
  ['--card-text', '--card-surface-hover'],
  ['--card-accent', '--card-surface'],
  ['--card-accent', '--color-accent-soft'],
  ['--card-accent-text', '--card-accent-fill'],
  ['--card-accent-text', '--card-accent-fill-hover'],
  ['--card-accent-text', '--color-danger-strong'],
  ['--card-danger', '--card-surface'],
  ['--card-danger', '--card-popup'],
  ['--card-danger', '--color-danger-soft'],
  ['--color-success', '--card-surface'],
  ['--color-success', '--color-success-soft'],
  ['--color-warning', '--color-warning-soft'],
  ['--color-ai-ink', '--color-ai-soft'],
  ['--noti-badge-text', '--noti-badge'],
  ['--tooltip-text', '--tooltip-bg'],
  ['--color-quota-week-low-ink', '--color-quota-week-low-soft'],
  ['--row-on-text', '--row-on'],
  ['--row-on-ai', '--row-on'],
  ['--sidebar-fill-text', '--sidebar-fill'],
  ['--sidebar-text', '--sidebar-bg'],
  ['--sidebar-text-secondary', '--sidebar-bg'],
]

/** Chữ nằm thẳng trên nền loang: phải đọc được ở mọi màu của nền. */
const SHELL = [
  '--sidebar-text',
  '--sidebar-text-secondary',
  '--sidebar-text-muted',
  '--sidebar-danger',
  '--sidebar-focus',
  '--sidebar-ai',
]

describe.each(['modern', 'light', 'dark'])('%s theme contrast', (theme) => {
  const t = tokens(theme)
  const read = (name: string): Rgba => {
    const value = t.get(name)
    if (value === undefined) throw new Error(`${name} is missing in ${theme}`)
    return parse(value)
  }

  it('keeps text on cards readable', () => {
    const bad = CARD.map(([fg, bg]) => ({ fg, bg, ratio: contrast(read(fg), read(bg)) }))
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ fg, bg, ratio }) => `${fg} on ${bg}: ${ratio.toFixed(2)}`)
    expect(bad).toEqual([])
  })

  it('keeps text on the app frame readable, also under hover and in inputs', () => {
    const bad: string[] = []
    for (const colour of t.get('--shell')!.match(/#[0-9a-f]{6}/g)!)
      for (const layer of [null, '--sidebar-hover', '--sidebar-input', '--field-bg']) {
        const bg = layer ? over(read(layer), parse(colour)) : parse(colour)
        for (const fg of SHELL) {
          const ratio = contrast(read(fg), bg)
          if (ratio < 4.5) bad.push(`${fg} on ${colour} ${layer ?? ''}: ${ratio.toFixed(2)}`)
        }
      }
    expect(bad).toEqual([])
  })
})

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(import.meta.dirname, '../../src/renderer/src/styles.css'), 'utf8')

// Design system "Than chì" (DESIGN.md): mã màu chỉ được khai báo trong :root của styles.css.

function splitRoot(source: string): { root: string; rest: string } {
  const start = source.indexOf(':root {')
  const end = source.indexOf('\n}\n', start)
  if (start === -1 || end === -1) throw new Error(':root block not found')
  return {
    root: source.slice(start, end + 2),
    rest: source.slice(0, start) + source.slice(end + 2),
  }
}

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/gi

describe('styles.css tokens', () => {
  it('has no colour literal outside :root', () => {
    const { rest } = splitRoot(css)
    const withoutComments = rest.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(withoutComments.match(COLOR) ?? []).toEqual([])
  })

  it('only references tokens that are declared', () => {
    const declared = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]))
    const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]))
    const missing = [...used].filter((name) => !declared.has(name))
    expect(missing).toEqual([])
  })
})

// Kiểu nút chung của hộp thoại không được đè lên chip lọc và nút X của chip (lỗi đợt nhập tài khoản
// 2026-12-22: chip trong hộp nhập hiện một ô trắng to thay cho dấu X).
describe('dialog button reset', () => {
  it('leaves the chip remove button alone', () => {
    const generic = css.match(/button:not\([^)]*\)/g) ?? []
    expect(generic.length).toBeGreaterThan(0)
    for (const selector of generic) {
      expect(selector).toContain('.chip-remove')
      expect(selector).toContain('.chip-toggle')
    }
  })
})

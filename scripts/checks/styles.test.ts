import { describe, expect, it } from 'vitest'
import { readStyles, styleFilesOnDisk, styleImports } from './read-styles'

const css = readStyles()

// DESIGN.md: mã màu chỉ được khai báo ở khối token đầu file (:root và mỗi theme một khối [data-theme]).

const TOKEN_BLOCK =
  /^(?::root|:root,\n\[data-theme='modern'\]|\[data-theme='(?:light|dark)'\]) \{\n[\s\S]*?\n\}\n/gm

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/gi

describe('styles.css', () => {
  it('loads every file in styles/, once', () => {
    expect(styleImports().sort()).toEqual(styleFilesOnDisk())
  })
})

describe('tokens', () => {
  it('declares the same tokens for every theme', () => {
    const [, ...themes] = css.match(TOKEN_BLOCK) ?? []
    const names = themes.map((block) =>
      [...block.matchAll(/^ {2}(--[a-z0-9-]+):/gm)].map((m) => m[1]),
    )
    expect(names[0]!.length).toBeGreaterThan(50)
    expect(names[1]).toEqual(names[0])
    expect(names[2]).toEqual(names[0])
  })

  it('has no colour literal outside the token blocks', () => {
    expect(css.match(TOKEN_BLOCK)).toHaveLength(4)
    const withoutComments = css.replace(TOKEN_BLOCK, '').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(withoutComments.match(COLOR) ?? []).toEqual([])
  })

  it('only references tokens that are declared', () => {
    const declared = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]))
    const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]))
    const missing = [...used].filter((name) => !declared.has(name))
    expect(missing).toEqual([])
  })
})

// Bảng nổi mở từ vùng nền loang phải về màu thẻ (nền đặc). Bảng lọc thanh bên từng bị bỏ sót nên trong
// suốt, không đọc được lựa chọn (chủ dự án báo 2026-12-27).
describe('popups on the gradient', () => {
  it('all get the opaque card colours', () => {
    const lists = css.match(/:is\(\s*dialog,[^)]*\)/g) ?? []
    expect(lists).toHaveLength(3)
    for (const list of lists)
      for (const popup of ['.menu-list', '.filter-panel', '.picker-popup', '.credential-menu'])
        expect(list).toContain(popup)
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

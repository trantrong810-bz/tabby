import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readStyles } from './read-styles'

// Chặn các mẫu giao diện cũ đã gây lỗi (rà soát giao diện đợt 3: "làm sao để không lặp lỗi").
// Thêm quy tắc mới ở đây mỗi khi một lỗi giao diện được sửa, để lỗi đó không quay lại.

const root = join(import.meta.dirname, '../../src/renderer/src')
const css = readStyles().replace(/\/\*[\s\S]*?\*\//g, '')
const components = readdirSync(join(root, 'components'))
  .filter((f) => f.endsWith('.tsx') && !f.endsWith('.test.tsx'))
  .map((f) => ({ file: f, src: readFileSync(join(root, 'components', f), 'utf8') }))

describe('UI patterns (đợt 3)', () => {
  it('every <select> uses the shared .input look (or sits in <Field>, which adds it)', () => {
    const bad: string[] = []
    for (const { file, src } of components) {
      // IconSelect chỉ chuyển className của nơi dùng xuống; nơi dùng cũng bị kiểm tra ở đây.
      if (file === 'IconSelect.tsx') continue
      for (const m of src.matchAll(/<(?:select|IconSelect)\b([\s\S]*?)>/g)) {
        const before = src.slice(Math.max(0, m.index - 400), m.index)
        const inField = before.lastIndexOf('<Field') > before.lastIndexOf('</Field>')
        if (!/className=\{?["'`][^"'`]*\binput\b/.test(m[1] ?? '') && !inField) bad.push(file)
      }
    }
    expect(bad).toEqual([])
  })

  it('command menus use MenuList (focus, arrow keys, Esc) instead of hand-made role="menu"', () => {
    const bad = components
      .filter(({ file }) => file !== 'MenuList.tsx')
      .filter(({ src }) => /role="menu"|className="menu-item/.test(src))
      .map(({ file }) => file)
    expect(bad).toEqual([])
  })

  it('proxy status dots use ProxyDot, so they always say the status in words too', () => {
    const bad = components
      .filter(({ file }) => file !== 'ProxyDot.tsx')
      .filter(({ src }) => /proxy-dot(?!-gap)/.test(src))
      .map(({ file }) => file)
    expect(bad).toEqual([])
  })

  it('no legacy "<label>text<input/></label>" fields in dialogs: use <Field>', () => {
    const bad: string[] = []
    for (const { file, src } of components) {
      if (!/<Dialog\b/.test(src)) continue
      if (/bodyClassName="form[ "]/.test(src)) bad.push(`${file}: bodyClassName="form"`)
      for (const m of src.matchAll(/<label(?:\s[^>]*)?>([\s\S]*?)<\/label>/g)) {
        const inner = m[1] ?? ''
        const textControl =
          /<(select|textarea)\b/.test(inner) ||
          [...inner.matchAll(/<input\b([^>]*)/g)].some(
            (i) => !/type="(checkbox|radio)"/.test(i[1] ?? ''),
          )
        if (textControl) bad.push(`${file}: ${inner.trim().split('\n')[0]}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('the actions column of tables is never sticky (only ⋯, unpinned; pin checkbox + ID instead)', () => {
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    const bad = rules
      .filter(
        ([, sel, body]) => /col-actions/.test(sel ?? '') && /position:\s*sticky/.test(body ?? ''),
      )
      .map(([, sel]) => sel?.trim())
    expect(bad).toEqual([])
  })

  it('screen-level "form" selectors do not leak into dialogs opened from that screen', () => {
    const bad = [...css.matchAll(/\.[a-z-]+-screen form(?!:not\(\.dialog-form\))/g)].map(
      (m) => m[0],
    )
    expect(bad).toEqual([])
  })

  it('management tables have no ⋯ button, actions column or select column', () => {
    const bad = components
      // Thanh bên và hộp Loại tài khoản là danh sách, không phải bảng (ảnh mẫu duyệt 2026-12-23),
      // bảng thông báo thả từ chuông cũng vậy (2026-12-25).
      .filter(
        ({ file }) =>
          ![
            'MenuList.tsx',
            'Sidebar.tsx',
            'AccountTypesDialog.tsx',
            'NotificationPanel.tsx',
          ].includes(file),
      )
      .filter(({ src }) => /<MoreIcon\s*\/>/.test(src))
      .map(({ file }) => file)
    expect(bad).toEqual([])
    // Chủ dự án 2026-12-22: chuột phải để mở menu, chọn hàng như thanh bên.
    for (const file of ['AccountsTable.tsx', 'ProxiesScreen.tsx']) {
      const src = components.find((c) => c.file === file)?.src ?? ''
      expect(src).not.toMatch(/col-actions|col-select/)
      expect(src).toContain('useRowTable')
    }
  })

  it('menus inside scrolling areas float, so they are never cut off', () => {
    for (const file of ['Sidebar.tsx', 'AccountsTable.tsx']) {
      const src = components.find((c) => c.file === file)?.src ?? ''
      const menus =
        src.match(/<(MenuList|FilterPanel)\b[^>]*?(?=\n\s+(items|label|groups)=)/g) ?? []
      expect(menus.length).toBeGreaterThan(0)
      for (const menu of menus) expect(menu).toMatch(/floating|at=\{/)
    }
  })
})

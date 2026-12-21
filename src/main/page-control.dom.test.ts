// @vitest-environment jsdom
// Chạy script đọc trang của page-control trong một trang jsdom thật.
import { describe, expect, it } from 'vitest'
import { snapshotScript } from './page-control'

/** Chạy script đọc trang trong một trang jsdom (mọi phần tử coi như hiện, cỡ 10×10). */
function runInPage(html: string, code: string): unknown {
  const g = globalThis as unknown as {
    document: { body: { outerHTML: string; innerHTML: string } }
    Element: { prototype: { getBoundingClientRect(): unknown } }
  }
  g.document.body.innerHTML = html
  g.Element.prototype.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 10,
    bottom: 10,
    width: 10,
    height: 10,
  })
  // Script chạy như trong world riêng của trang: một biểu thức trả kết quả.
  return (0, eval)(code)
}

const PAGE = `
  <button>Tạo video</button>
  <button aria-label="Stop generating">■</button>
  <a href="/files/a.mp4">Tải về</a>
  <input placeholder="Mô tả">
  <video src="https://cdn.test/v1.mp4"></video>
  <div class="card">Video đã xong</div>
`

type Found = {
  total: number
  elements: { ref: number; role: string; name: string; src?: string; href?: string }[]
  error?: string
}

describe('snapshotScript queries', () => {
  it('finds elements by text ignoring case and accents, by role and by selector', () => {
    const byText = runInPage(PAGE, snapshotScript(20, { text: 'TAO VIDEO' })) as Found
    expect(byText.elements.map((e) => e.name)).toEqual(['Tạo video'])
    const byRole = runInPage(PAGE, snapshotScript(20, { role: 'textbox' })) as Found
    expect(byRole.elements.map((e) => e.name)).toEqual(['Mô tả'])
    const bySelector = runInPage(PAGE, snapshotScript(20, { selector: 'div.card' })) as Found
    expect(bySelector.elements).toHaveLength(1)
    expect(bySelector.elements[0]!.name).toBe('Video đã xong')
    const all = runInPage(PAGE, snapshotScript(20)) as Found
    expect(all.elements.map((e) => e.role)).toEqual(['button', 'button', 'link', 'textbox'])
  })

  it('reports media src and link href', () => {
    const video = runInPage(PAGE, snapshotScript(20, { selector: 'video' })) as Found
    expect(video.elements[0]).toMatchObject({ role: 'video', src: 'https://cdn.test/v1.mp4' })
    const link = runInPage(PAGE, snapshotScript(20, { role: 'link' })) as Found
    expect(link.elements[0]).toMatchObject({
      href: expect.stringMatching(/\/files\/a\.mp4$/) as unknown,
    })
  })

  it('flags an invalid CSS selector', () => {
    expect(runInPage(PAGE, snapshotScript(20, { selector: 'div[' }))).toEqual({ error: 'selector' })
  })
})

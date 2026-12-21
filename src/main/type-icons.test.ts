import { describe, expect, it, vi } from 'vitest'
import {
  faviconFor,
  pngFromIco,
  faviconFromPage,
  iconCandidates,
  isPublicWebUrl,
  type IconFetchDeps,
} from './type-icons'

describe('isPublicWebUrl', () => {
  it('allows public http(s) sites only', () => {
    expect(isPublicWebUrl('https://www.facebook.com/favicon.ico')).toBe(true)
    expect(isPublicWebUrl('http://muse.ai/x.png')).toBe(true)
    for (const bad of [
      'file:///C:/x.png',
      'data:image/png;base64,AA==',
      'javascript:alert(1)',
      'https://localhost/x.png',
      'http://127.0.0.1:65480/',
      'http://10.0.0.5/',
      'http://192.168.1.1/',
      'http://172.16.0.1/',
      'http://169.254.169.254/latest',
      'http://[::1]/',
      'http://printer.local/',
      'https://user:pw@site.example/',
      'not a url',
    ]) {
      expect(isPublicWebUrl(bad), bad).toBe(false)
    }
  })
})

describe('iconCandidates', () => {
  it('lists declared icons in page order, then /favicon.ico, resolved and without duplicates', () => {
    const html = `<html><head>
      <link rel="stylesheet" href="/a.css">
      <link rel="icon" type="image/png" href="/img/icon-32.png">
      <LINK REL="shortcut icon" HREF="https://cdn.site.example/fav.ico">
      <link href="apple.png" rel="apple-touch-icon">
      <link rel="icon" href="/img/icon-32.png">
      <link rel="icon" href="http://127.0.0.1/x.png">
      <link rel="icon" href="data:image/svg+xml,<svg/>">
    </head></html>`
    expect(iconCandidates(html, 'https://www.site.example/home/')).toEqual([
      'https://www.site.example/img/icon-32.png',
      'https://cdn.site.example/fav.ico',
      'https://www.site.example/home/apple.png',
      'https://www.site.example/favicon.ico',
    ])
  })

  it('falls back to /favicon.ico when the page declares nothing', () => {
    expect(iconCandidates('', 'https://muse.ai/')).toEqual(['https://muse.ai/favicon.ico'])
  })
})

type Mocked = {
  [K in keyof IconFetchDeps]: ReturnType<typeof vi.fn<IconFetchDeps[K]>>
}

function deps(patch: Partial<IconFetchDeps> = {}): Mocked {
  return {
    fetchText: vi.fn(patch.fetchText ?? (() => Promise.resolve('<link rel="icon" href="/i.png">'))),
    fetchBytes: vi.fn(
      patch.fetchBytes ??
        ((url: string) =>
          Promise.resolve(url.endsWith('/i.png') ? new Uint8Array([1, 2, 3]) : null)),
    ),
    toPngDataUrl: vi.fn(
      patch.toPngDataUrl ??
        ((bytes: Uint8Array) => (bytes.length > 0 ? 'data:image/png;base64,AQID' : null)),
    ),
  }
}

describe('faviconFor', () => {
  it('uses the first candidate that decodes as an image', async () => {
    const d = deps()
    expect(await faviconFor('https://site.example/', d)).toBe('data:image/png;base64,AQID')
    expect(d.fetchText).toHaveBeenCalledWith('https://site.example/')
  })

  it('tries the next candidate when one is missing or not an image', async () => {
    const d = deps({
      fetchText: () => Promise.resolve('<link rel="icon" href="/broken.png">'),
      fetchBytes: (url) =>
        Promise.resolve(url.endsWith('/broken.png') ? new Uint8Array([0]) : new Uint8Array([9])),
      toPngDataUrl: vi.fn((bytes: Uint8Array) =>
        bytes[0] === 0 ? null : 'data:image/png;base64,AQID',
      ),
    })
    expect(await faviconFor('https://site.example/', d)).toBe('data:image/png;base64,AQID')
    expect(d.toPngDataUrl).toHaveBeenCalledTimes(2)
  })

  it('waits for an async decoder, as used for ICO files', async () => {
    const d = deps({
      fetchText: () => Promise.resolve('<link rel="icon" href="/broken.png">'),
      fetchBytes: (url) =>
        Promise.resolve(url.endsWith('/broken.png') ? new Uint8Array([0]) : new Uint8Array([9])),
      toPngDataUrl: vi.fn((bytes: Uint8Array) =>
        Promise.resolve(bytes[0] === 0 ? null : 'data:image/png;base64,ICO'),
      ),
    })
    expect(await faviconFor('https://site.example/', d)).toBe('data:image/png;base64,ICO')
  })

  it('prefers the home host /favicon.ico when the home page redirects to another site', async () => {
    // mail.google.com chưa đăng nhập chuyển sang trang Google Workspace (icon chữ G).
    const fetchBytes = vi.fn((url: string) =>
      Promise.resolve(url === 'https://mail.google.com/favicon.ico' ? new Uint8Array([7]) : null),
    )
    const d = deps({
      fetchText: () =>
        Promise.resolve({
          text: '<link rel="shortcut icon" href="/g.png">',
          url: 'https://workspace.google.com/gmail/',
        }),
      fetchBytes,
    })
    expect(await faviconFor('https://mail.google.com/', d)).toBe('data:image/png;base64,AQID')
    expect(fetchBytes.mock.calls[0]![0]).toBe('https://mail.google.com/favicon.ico')
  })

  it('resolves icons against the final page address after a same-site redirect', async () => {
    const fetchBytes = vi.fn((url: string) =>
      Promise.resolve(new Uint8Array([url.length > 0 ? 1 : 0])),
    )
    const d = deps({
      fetchText: () =>
        Promise.resolve({
          text: '<link rel="icon" href="i.png">',
          url: 'https://site.example/app/',
        }),
      fetchBytes,
    })
    await faviconFor('https://site.example/', d)
    expect(fetchBytes.mock.calls[0]![0]).toBe('https://site.example/app/i.png')
  })

  it('still tries /favicon.ico when the page cannot be read', async () => {
    const fetchBytes = vi.fn(() => Promise.resolve(new Uint8Array([1])))
    const d = deps({ fetchText: () => Promise.reject(new Error('offline')), fetchBytes })
    expect(await faviconFor('https://site.example/x', d)).toBe('data:image/png;base64,AQID')
    expect(fetchBytes).toHaveBeenCalledWith('https://site.example/favicon.ico')
  })

  it('returns null for non-public home pages without fetching anything', async () => {
    const d = deps()
    expect(await faviconFor('http://127.0.0.1:65480/', d)).toBeNull()
    expect(d.fetchText).not.toHaveBeenCalled()
    expect(d.fetchBytes).not.toHaveBeenCalled()
  })

  it('never throws', async () => {
    const d = deps({
      fetchText: () => Promise.reject(new Error('x')),
      fetchBytes: () => Promise.reject(new Error('y')),
    })
    await expect(faviconFor('https://site.example/', d)).resolves.toBeNull()
  })
})

describe('faviconFromPage', () => {
  it('uses the first public icon URL the page reported, skipping private ones', async () => {
    const fetchBytes = vi.fn(() => Promise.resolve(new Uint8Array([1])))
    const d = deps({ fetchBytes })
    expect(
      await faviconFromPage(['http://192.168.1.1/a.ico', 'https://site.example/b.ico'], d),
    ).toBe('data:image/png;base64,AQID')
    expect(fetchBytes).toHaveBeenCalledTimes(1)
    expect(fetchBytes).toHaveBeenCalledWith('https://site.example/b.ico')
  })

  it('returns null when nothing usable was reported', async () => {
    expect(await faviconFromPage([], deps())).toBeNull()
    expect(await faviconFromPage(['data:image/png;base64,AA=='], deps())).toBeNull()
  })
})

describe('pngFromIco', () => {
  const png = (tag: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, tag])
  function ico(entries: { w: number; data: Uint8Array }[]): Uint8Array {
    const head = 6 + 16 * entries.length
    const total = head + entries.reduce((n, e) => n + e.data.length, 0)
    const out = new Uint8Array(total)
    const view = new DataView(out.buffer)
    view.setUint16(2, 1, true)
    view.setUint16(4, entries.length, true)
    let offset = head
    entries.forEach((e, i) => {
      const at = 6 + 16 * i
      out[at] = e.w === 256 ? 0 : e.w
      out[at + 1] = e.w === 256 ? 0 : e.w
      view.setUint32(at + 8, e.data.length, true)
      view.setUint32(at + 12, offset, true)
      out.set(e.data, offset)
      offset += e.data.length
    })
    return out
  }

  it('returns the largest embedded PNG, as in the Gmail favicon (one 256×256 PNG)', () => {
    expect(pngFromIco(ico([{ w: 256, data: png(1) }]))).toEqual(png(1))
    expect(
      pngFromIco(
        ico([
          { w: 16, data: png(2) },
          { w: 48, data: png(3) },
        ]),
      ),
    ).toEqual(png(3))
  })

  it('returns null for bitmap-only ICO files and non-ICO bytes', () => {
    expect(pngFromIco(ico([{ w: 16, data: new Uint8Array(40) }]))).toBeNull()
    expect(pngFromIco(png(1))).toBeNull()
    expect(pngFromIco(new Uint8Array([0, 0, 1, 0, 9, 0]))).toBeNull()
  })
})

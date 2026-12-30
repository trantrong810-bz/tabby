import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { secureWebContents } from './tab-security'

const UID1 = '11111111-1111-4111-8111-111111111111'

class FakeWebContents extends EventEmitter {
  openHandler: ((d: { url: string; disposition?: string }) => unknown) | null = null
  setWindowOpenHandler(fn: (d: { url: string; disposition?: string }) => unknown) {
    this.openHandler = fn
  }
}

describe('secureWebContents', () => {
  it('opens web popups in the same partition and denies other schemes', () => {
    const wc = new FakeWebContents()
    secureWebContents(wc as never, `persist:acc-${UID1}`)
    const allow = wc.openHandler!({ url: 'https://accounts.google.com/o/oauth2/auth' }) as {
      action: string
      overrideBrowserWindowOptions: { webPreferences: { partition: string; preload?: string } }
    }
    expect(allow.action).toBe('allow')
    expect(allow.overrideBrowserWindowOptions.webPreferences.partition).toBe(`persist:acc-${UID1}`)
    expect(allow.overrideBrowserWindowOptions.webPreferences.preload).toBeUndefined()
    expect(wc.openHandler!({ url: 'file:///C:/x' })).toEqual({ action: 'deny' })
  })

  it('applies the same rules to popups opened from popups', () => {
    const wc = new FakeWebContents()
    secureWebContents(wc as never, `persist:acc-${UID1}`)
    const child = new FakeWebContents()
    wc.emit('did-create-window', { webContents: child })
    expect(child.openHandler).not.toBeNull()
  })

  it('blocks navigation to non-web schemes', () => {
    const wc = new FakeWebContents()
    secureWebContents(wc as never, `persist:acc-${UID1}`)
    const bad = { preventDefault: vi.fn() }
    const good = { preventDefault: vi.fn() }
    wc.emit('will-navigate', bad, 'file:///C:/Windows')
    wc.emit('will-navigate', good, 'https://m.facebook.com/')
    expect(bad.preventDefault).toHaveBeenCalled()
    expect(good.preventDefault).not.toHaveBeenCalled()
    const frame = { url: 'javascript:alert(1)', preventDefault: vi.fn() }
    wc.emit('will-frame-navigate', frame)
    expect(frame.preventDefault).toHaveBeenCalled()
  })
})

describe('secureWebContents: new-tab links', () => {
  it('turns new-tab links into pages of the same account and keeps sized popups as popups', () => {
    const wc = new FakeWebContents()
    const onOpenPage = vi.fn()
    secureWebContents(wc as never, `persist:acc-${UID1}`, onOpenPage)
    expect(wc.openHandler!({ url: 'https://a.example/', disposition: 'foreground-tab' })).toEqual({
      action: 'deny',
    })
    expect(wc.openHandler!({ url: 'https://b.example/', disposition: 'background-tab' })).toEqual({
      action: 'deny',
    })
    expect(onOpenPage).toHaveBeenNthCalledWith(1, 'https://a.example/', false)
    expect(onOpenPage).toHaveBeenNthCalledWith(2, 'https://b.example/', true)
    const popup = wc.openHandler!({
      url: 'https://accounts.google.com/o/oauth2/auth',
      disposition: 'new-window',
    }) as { action: string }
    expect(popup.action).toBe('allow')
    expect(onOpenPage).toHaveBeenCalledTimes(2)
  })

  it('never opens a page for non-web links, and popups of popups also open pages', () => {
    const wc = new FakeWebContents()
    const onOpenPage = vi.fn()
    secureWebContents(wc as never, `persist:acc-${UID1}`, onOpenPage)
    expect(wc.openHandler!({ url: 'file:///C:/x', disposition: 'foreground-tab' })).toEqual({
      action: 'deny',
    })
    expect(onOpenPage).not.toHaveBeenCalled()
    const child = new FakeWebContents()
    wc.emit('did-create-window', { webContents: child })
    child.openHandler!({ url: 'https://c.example/', disposition: 'foreground-tab' })
    expect(onOpenPage).toHaveBeenCalledWith('https://c.example/', false)
  })
})

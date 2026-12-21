import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import {
  chromeBrands,
  chromeUserAgentMetadata,
  formatBrands,
  guardGoogleSignIn,
  isGoogleSignInUrl,
  rewriteSignInHeaders,
} from './google-signin'

const V = '142.0.7444.59'

describe('isGoogleSignInUrl', () => {
  it('matches only the https Google sign-in host', () => {
    expect(isGoogleSignInUrl('https://accounts.google.com/v3/signin/identifier?x=1')).toBe(true)
    expect(isGoogleSignInUrl('https://ACCOUNTS.google.com/')).toBe(true)
    expect(isGoogleSignInUrl('http://accounts.google.com/')).toBe(false)
    expect(isGoogleSignInUrl('https://www.youtube.com/')).toBe(false)
    expect(isGoogleSignInUrl('https://accounts.google.com.evil.test/')).toBe(false)
    expect(isGoogleSignInUrl('nonsense')).toBe(false)
  })
})

describe('brands', () => {
  it('lists Google Chrome and Chromium with the core version', () => {
    const { brands, fullVersionList } = chromeBrands(V)
    expect(formatBrands(brands)).toBe(
      '"Google Chrome";v="142", "Chromium";v="142", "Not_A Brand";v="24"',
    )
    expect(fullVersionList[0]).toEqual({ brand: 'Google Chrome', version: V })
  })

  it('builds Windows metadata for CDP', () => {
    const meta = chromeUserAgentMetadata(V, 'win32')
    expect(meta.platform).toBe('Windows')
    expect(meta.fullVersion).toBe(V)
    expect(meta.mobile).toBe(false)
    expect(chromeUserAgentMetadata(V, 'plan9').platform).toBe('Windows')
  })
})

describe('rewriteSignInHeaders', () => {
  it('replaces client-hint brands and keeps other headers', () => {
    const out = rewriteSignInHeaders(
      {
        'User-Agent': 'UA',
        'sec-ch-ua': '"Chromium";v="142", "Not_A Brand";v="24"',
        'sec-ch-ua-full-version-list': '"Chromium";v="142.0.7444.59"',
      },
      V,
    )
    expect(out['User-Agent']).toBe('UA')
    expect(out['sec-ch-ua']).toContain('"Google Chrome";v="142"')
    expect(out['sec-ch-ua-full-version-list']).toContain(`"Google Chrome";v="${V}"`)
  })

  it('adds sec-ch-ua when missing', () => {
    expect(rewriteSignInHeaders({}, V)['sec-ch-ua']).toContain('Google Chrome')
  })
})

class FakeWc extends EventEmitter {
  attached = false
  destroyed = false
  debugger = {
    isAttached: () => this.attached,
    attach: vi.fn(() => {
      this.attached = true
    }),
    detach: vi.fn(() => {
      this.attached = false
    }),
    sendCommand: vi.fn(() => Promise.resolve({})),
  }
  isDestroyed = () => this.destroyed
  getUserAgent = () => 'Mozilla/5.0 Chrome/142.0.7444.59 Safari/537.36'
}

function nav(wc: FakeWc, url: string, isMainFrame = true) {
  wc.emit('did-start-navigation', { url, isMainFrame })
}

describe('guardGoogleSignIn', () => {
  it('applies the Chrome override on the sign-in page and removes it after', () => {
    const wc = new FakeWc()
    guardGoogleSignIn(wc, { chromeVersion: V, osPlatform: 'win32' })
    nav(wc, 'https://www.youtube.com/')
    expect(wc.debugger.attach).not.toHaveBeenCalled()

    nav(wc, 'https://accounts.google.com/ServiceLogin')
    expect(wc.debugger.attach).toHaveBeenCalledWith('1.3')
    expect(wc.debugger.sendCommand).toHaveBeenCalledWith(
      'Emulation.setUserAgentOverride',
      expect.objectContaining({
        userAgent: 'Mozilla/5.0 Chrome/142.0.7444.59 Safari/537.36',
        userAgentMetadata: expect.objectContaining({ platform: 'Windows' }) as unknown,
      }),
    )
    nav(wc, 'https://accounts.google.com/v3/signin/challenge')
    expect(wc.debugger.sendCommand).toHaveBeenCalledTimes(1)

    nav(wc, 'https://www.youtube.com/', false)
    expect(wc.debugger.detach).not.toHaveBeenCalled()
    nav(wc, 'https://www.youtube.com/')
    expect(wc.debugger.detach).toHaveBeenCalledTimes(1)
  })

  it('logs instead of throwing when the debugger cannot attach', () => {
    const wc = new FakeWc()
    wc.debugger.attach.mockImplementation(() => {
      throw new Error('busy')
    })
    const log = vi.fn()
    guardGoogleSignIn(wc, { chromeVersion: V, osPlatform: 'win32', log })
    nav(wc, 'https://accounts.google.com/')
    expect(log).toHaveBeenCalledWith('google sign-in override failed', expect.any(Error))
  })
})

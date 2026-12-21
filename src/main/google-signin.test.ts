import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { debuggerHolders } from './debugger-lease'
import {
  firefoxIdentity,
  firefoxVersion,
  guardGoogleSignIn,
  HIDE_UA_DATA_SCRIPT,
  isGoogleSignInUrl,
  rewriteSignInHeaders,
} from './google-signin'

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

describe('Firefox identity', () => {
  it('follows the 4-week release train, one version behind', () => {
    expect(firefoxVersion(Date.UTC(2025, 0, 1))).toBe(146)
    expect(firefoxVersion(Date.UTC(2025, 11, 9))).toBe(146)
    expect(firefoxVersion(Date.UTC(2026, 0, 6))).toBe(146)
    expect(firefoxVersion(Date.UTC(2026, 1, 3))).toBe(147)
    expect(firefoxVersion(Date.UTC(2026, 11, 21))).toBe(158)
  })

  it('builds the Windows user agent and platform', () => {
    const id = firefoxIdentity('win32', Date.UTC(2026, 11, 21))
    expect(id.userAgent).toBe(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:158.0) Gecko/20100101 Firefox/158.0',
    )
    expect(id.platform).toBe('Win32')
    expect(firefoxIdentity('plan9').platform).toBe('Win32')
    expect(firefoxIdentity('darwin').userAgent).toContain('Macintosh')
  })
})

describe('rewriteSignInHeaders', () => {
  it('sends the Firefox user agent and drops client hints', () => {
    const out = rewriteSignInHeaders(
      {
        'user-agent': 'Chrome UA',
        'sec-ch-ua': '"Chromium";v="142"',
        'Sec-CH-UA-Mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        Accept: 'text/html',
      },
      'FF',
    )
    expect(out).toEqual({ Accept: 'text/html', 'User-Agent': 'FF' })
  })
})

class FakeWc extends EventEmitter {
  attached = false
  destroyed = false
  url = ''
  reload = vi.fn()
  debugger = {
    isAttached: () => this.attached,
    attach: vi.fn(() => {
      this.attached = true
    }),
    detach: vi.fn(() => {
      this.attached = false
    }),
    sendCommand: vi.fn((method: string) =>
      Promise.resolve(
        method === 'Page.addScriptToEvaluateOnNewDocument' ? { identifier: 's1' } : {},
      ),
    ),
  }
  isDestroyed = () => this.destroyed
  getURL = () => this.url
}

function nav(wc: FakeWc, url: string, isMainFrame = true) {
  wc.emit('did-start-navigation', { url, isMainFrame })
}

const flush = () => new Promise((r) => setTimeout(r, 0))

describe('guardGoogleSignIn', () => {
  afterEach(() => vi.restoreAllMocks())

  it('presents as Firefox on the sign-in page and removes it after', async () => {
    const wc = new FakeWc()
    guardGoogleSignIn(wc, { osPlatform: 'win32' })
    nav(wc, 'https://www.youtube.com/')
    expect(wc.debugger.attach).not.toHaveBeenCalled()

    nav(wc, 'https://accounts.google.com/ServiceLogin')
    expect(wc.debugger.attach).toHaveBeenCalledWith('1.3')
    expect(wc.debugger.sendCommand).toHaveBeenCalledWith(
      'Emulation.setUserAgentOverride',
      expect.objectContaining({
        userAgent: expect.stringContaining('Firefox/') as unknown,
        platform: 'Win32',
      }),
    )
    expect(wc.debugger.sendCommand).toHaveBeenCalledWith('Page.addScriptToEvaluateOnNewDocument', {
      source: HIDE_UA_DATA_SCRIPT,
    })
    const override = wc.debugger.sendCommand.mock.calls.find(
      (c) => c[0] === 'Emulation.setUserAgentOverride',
    ) as unknown as [string, Record<string, unknown>]
    expect(override[1]).not.toHaveProperty('userAgentMetadata')
    await flush()
    nav(wc, 'https://accounts.google.com/v3/signin/challenge')
    expect(wc.debugger.sendCommand).toHaveBeenCalledTimes(2)

    nav(wc, 'https://www.youtube.com/', false)
    expect(wc.debugger.detach).not.toHaveBeenCalled()
    nav(wc, 'https://www.youtube.com/')
    expect(wc.debugger.sendCommand).toHaveBeenCalledWith('Emulation.setUserAgentOverride', {
      userAgent: '',
    })
    expect(wc.debugger.sendCommand).toHaveBeenCalledWith(
      'Page.removeScriptToEvaluateOnNewDocument',
      { identifier: 's1' },
    )
    expect(wc.debugger.detach).toHaveBeenCalledTimes(1)
    expect(debuggerHolders(wc.debugger)).toBe(0)
  })

  it('reloads a popup that opened straight on the sign-in page', () => {
    const wc = new FakeWc()
    wc.url = 'https://accounts.google.com/o/oauth2/auth?client_id=x'
    guardGoogleSignIn(wc, { osPlatform: 'win32' })
    expect(wc.debugger.attach).toHaveBeenCalled()
    expect(wc.reload).toHaveBeenCalledTimes(1)

    const other = new FakeWc()
    other.url = 'https://www.youtube.com/'
    guardGoogleSignIn(other, { osPlatform: 'win32' })
    expect(other.reload).not.toHaveBeenCalled()
  })

  it('logs instead of throwing when the debugger cannot attach', () => {
    const wc = new FakeWc()
    wc.debugger.attach.mockImplementation(() => {
      throw new Error('busy')
    })
    const log = vi.fn()
    guardGoogleSignIn(wc, { osPlatform: 'win32', log })
    nav(wc, 'https://accounts.google.com/')
    expect(log).toHaveBeenCalledWith('google sign-in override failed', expect.any(Error))
    expect(wc.reload).not.toHaveBeenCalled()
  })
})

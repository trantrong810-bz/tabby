import { describe, expect, it, vi } from 'vitest'
import {
  cleanUserAgent,
  createPartitionCleaner,
  isPermissionAllowed,
  orphanPartitionDirs,
  isWebUrl,
  partitionFor,
  setupAccountSession,
} from './partitions'

const UID = '0b9f3c1e-5a7d-4c2b-9e8f-1a2b3c4d5e6f'

describe('partitionFor', () => {
  it('builds a persistent partition from the uid', () => {
    expect(partitionFor(UID)).toBe(`persist:acc-${UID}`)
  })
  it('rejects anything that is not a uuid', () => {
    expect(() => partitionFor('../x')).toThrow()
    expect(() => partitionFor('')).toThrow()
  })
})

describe('cleanUserAgent', () => {
  it('removes Electron and the app name only', () => {
    const ua =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Tabby/0.0.0 Chrome/142.0.7444.59 Electron/45.8.1 Safari/537.36'
    expect(cleanUserAgent(ua, 'Tabby')).toBe(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.7444.59 Safari/537.36',
    )
  })
})

describe('permissions', () => {
  it('allows only harmless permissions', () => {
    expect(isPermissionAllowed('fullscreen')).toBe(true)
    expect(isPermissionAllowed('clipboard-sanitized-write')).toBe(true)
    for (const p of [
      'media',
      'geolocation',
      'notifications',
      'clipboard-read',
      'midiSysex',
      'openExternal',
      'hid',
      'serial',
      'usb',
    ]) {
      expect(isPermissionAllowed(p)).toBe(false)
    }
  })
})

describe('isWebUrl', () => {
  it('accepts http and https only', () => {
    expect(isWebUrl('https://accounts.google.com/o/oauth2')).toBe(true)
    expect(isWebUrl('http://muse.ai')).toBe(true)
    expect(isWebUrl('file:///C:/Windows')).toBe(false)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
    expect(isWebUrl('not a url')).toBe(false)
  })
})

describe('setupAccountSession', () => {
  it('installs handlers and a clean user agent once per session', () => {
    const ses = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      setDevicePermissionHandler: vi.fn(),
      setUserAgent: vi.fn(),
      getUserAgent: () => 'Mozilla/5.0 Chrome/142 Electron/45.8.1 Safari/537.36',
      webRequest: { onBeforeSendHeaders: vi.fn() },
    }
    setupAccountSession(ses as never, 'Tabby')
    setupAccountSession(ses as never, 'Tabby')
    expect(ses.setPermissionRequestHandler).toHaveBeenCalledTimes(1)
    expect(ses.setUserAgent).toHaveBeenCalledWith('Mozilla/5.0 Chrome/142 Safari/537.36')
    expect(ses.webRequest.onBeforeSendHeaders).toHaveBeenCalledTimes(1)
    const [filter, onHeaders] = ses.webRequest.onBeforeSendHeaders.mock.calls[0]! as [
      { urls: string[] },
      (d: { requestHeaders: Record<string, string> }, cb: (r: unknown) => void) => void,
    ]
    expect(filter.urls).toEqual(['https://accounts.google.com/*'])
    const headersCb = vi.fn()
    onHeaders({ requestHeaders: { 'sec-ch-ua': '"Chromium";v="142"' } }, headersCb)
    const sent = (headersCb.mock.calls[0]![0] as { requestHeaders: Record<string, string> })
      .requestHeaders
    expect(sent['sec-ch-ua']).toBeUndefined()
    expect(sent['User-Agent']).toContain('Firefox/')

    const request = ses.setPermissionRequestHandler.mock.calls[0]![0] as (
      wc: unknown,
      p: string,
      cb: (ok: boolean) => void,
    ) => void
    const cb = vi.fn()
    request(null, 'media', cb)
    expect(cb).toHaveBeenCalledWith(false)
  })
})

describe('createPartitionCleaner', () => {
  it('clears site data and removes the folder of each purged account', async () => {
    const ses = {
      clearStorageData: vi.fn(() => Promise.resolve()),
      clearCache: vi.fn(() => Promise.resolve()),
      clearAuthCache: vi.fn(() => Promise.resolve()),
      storagePath: `/data/Partitions/acc-${UID}`,
    }
    const fromPartition = vi.fn(() => ses)
    const removeDir = vi.fn(() => Promise.reject(new Error('EBUSY')))
    await createPartitionCleaner({ fromPartition, removeDir }).clear([UID])
    expect(fromPartition).toHaveBeenCalledWith(`persist:acc-${UID}`)
    expect(ses.clearStorageData).toHaveBeenCalled()
    expect(ses.clearCache).toHaveBeenCalled()
    expect(removeDir).toHaveBeenCalledWith(`/data/Partitions/acc-${UID}`)
  })

  it('skips invalid uids without throwing', async () => {
    const log = vi.fn()
    const fromPartition = vi.fn()
    await createPartitionCleaner({ fromPartition, removeDir: vi.fn(), log }).clear(['../x'])
    expect(fromPartition).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalled()
  })
})

describe('orphanPartitionDirs', () => {
  it('returns only account folders whose uid is unknown', () => {
    const other = '11111111-2222-3333-4444-555555555555'
    expect(
      orphanPartitionDirs([`acc-${UID}`, `acc-${other}`, 'acc-x', 'google', `ACC-${other}`], [UID]),
    ).toEqual([`acc-${other}`, `ACC-${other}`])
    expect(orphanPartitionDirs([`acc-${UID.toUpperCase()}`], [UID])).toEqual([])
  })
})

describe('full screen permission', () => {
  it('asks the app whether this page may go full screen', () => {
    const ses = {
      setPermissionRequestHandler: vi.fn(),
      setPermissionCheckHandler: vi.fn(),
      setDevicePermissionHandler: vi.fn(),
      setUserAgent: vi.fn(),
      getUserAgent: () => 'Mozilla/5.0 Chrome/142',
      webRequest: { onBeforeSendHeaders: vi.fn() },
    }
    const shown = { id: 1 }
    setupAccountSession(ses as never, 'Tabby', (wc) => wc === (shown as never))
    const handler = ses.setPermissionRequestHandler.mock.calls[0]![0] as (
      wc: unknown,
      permission: string,
      callback: (ok: boolean) => void,
    ) => void
    const ask = (wc: unknown, permission: string) => {
      const callback = vi.fn()
      handler(wc, permission, callback)
      return callback.mock.calls[0]![0] as boolean
    }
    expect(ask(shown, 'fullscreen')).toBe(true)
    expect(ask({ id: 2 }, 'fullscreen')).toBe(false)
    expect(ask({ id: 2 }, 'pointerLock')).toBe(true)
    expect(ask(shown, 'media')).toBe(false)
  })
})

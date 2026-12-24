import { describe, expect, it } from 'vitest'
import {
  createLockOverlayWebPreferences,
  createMainWindowOptions,
  createPopupWindowOptions,
  createHiddenPageWebPreferences,
  createTabWebPreferences,
} from './window-options'

describe('createMainWindowOptions', () => {
  const opts = createMainWindowOptions('/app/out/preload/index.cjs')

  it('isolates the renderer from Node', () => {
    expect(opts.webPreferences?.contextIsolation).toBe(true)
    expect(opts.webPreferences?.sandbox).toBe(true)
    expect(opts.webPreferences?.nodeIntegration).toBe(false)
    expect(opts.webPreferences?.webviewTag).toBe(false)
  })

  it('uses the given preload script', () => {
    expect(opts.webPreferences?.preload).toBe('/app/out/preload/index.cjs')
  })

  it('opens at a usable default size and stays hidden until ready', () => {
    expect(opts.width).toBe(1280)
    expect(opts.height).toBe(800)
    expect(opts.minWidth).toBe(900)
    expect(opts.minHeight).toBe(600)
    expect(opts.show).toBe(false)
  })
})

describe('tab and popup web preferences', () => {
  it('give each account page its own partition with no preload and no Node', () => {
    const p = createTabWebPreferences('persist:acc-u1')
    expect(p).toMatchObject({
      partition: 'persist:acc-u1',
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      webSecurity: true,
    })
    expect(p.preload).toBeUndefined()
  })

  it('open popups in the same partition as the tab', () => {
    const o = createPopupWindowOptions('persist:acc-u2')
    expect(o.webPreferences?.partition).toBe('persist:acc-u2')
    expect(o.webPreferences?.preload).toBeUndefined()
    expect(o.webPreferences?.sandbox).toBe(true)
  })

  it('gives the lock overlay the same safe settings as the main window', () => {
    const prefs = createLockOverlayWebPreferences('/p/preload.cjs')
    expect(prefs).toMatchObject({
      preload: '/p/preload.cjs',
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
    })
  })
})

describe('createHiddenPageWebPreferences', () => {
  it('keeps every restriction of an account page and draws off screen', () => {
    expect(createHiddenPageWebPreferences('persist:x')).toEqual({
      ...createTabWebPreferences('persist:x'),
      offscreen: true,
    })
  })
})

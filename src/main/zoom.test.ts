import { describe, expect, it } from 'vitest'
import { isZoomAction, stepZoom, ZoomStore, zoomKey, zoomShortcut } from './zoom'

function memoryBackend(initial: string | null = null) {
  const box = { value: initial }
  return {
    box,
    backend: {
      read: () => box.value,
      write: (v: string | null) => {
        box.value = v
      },
    },
  }
}

const key = (k: string, extra: Partial<{ control: boolean; alt: boolean; type: string }> = {}) => ({
  type: 'keyDown',
  key: k,
  control: true,
  meta: false,
  alt: false,
  ...extra,
})

describe('stepZoom', () => {
  it('moves through Chrome-like steps and stops at the ends', () => {
    expect(stepZoom(1, 'in')).toBe(1.1)
    expect(stepZoom(1.1, 'in')).toBe(1.25)
    expect(stepZoom(1, 'out')).toBe(0.9)
    expect(stepZoom(5, 'in')).toBe(5)
    expect(stepZoom(0.25, 'out')).toBe(0.25)
    expect(stepZoom(1.75, 'reset')).toBe(1)
  })

  it('snaps an odd level to the next step in that direction', () => {
    expect(stepZoom(1.05, 'in')).toBe(1.1)
    expect(stepZoom(1.05, 'out')).toBe(1)
  })
})

describe('zoomKey', () => {
  it('uses the lowercase host of http(s) addresses only', () => {
    expect(zoomKey('https://WWW.Facebook.com/a?b=1')).toBe('www.facebook.com')
    expect(zoomKey('http://localhost:3000/')).toBe('localhost')
    expect(zoomKey('about:blank')).toBeNull()
    expect(zoomKey('not a url')).toBeNull()
  })
})

describe('zoomShortcut', () => {
  it('maps Ctrl + = / + / - / 0', () => {
    expect(zoomShortcut(key('='))).toBe('in')
    expect(zoomShortcut(key('+'))).toBe('in')
    expect(zoomShortcut(key('-'))).toBe('out')
    expect(zoomShortcut(key('0'))).toBe('reset')
  })

  it('ignores other keys, key up, missing Ctrl and Alt', () => {
    expect(zoomShortcut(key('k'))).toBeNull()
    expect(zoomShortcut(key('=', { type: 'keyUp' }))).toBeNull()
    expect(zoomShortcut(key('=', { control: false }))).toBeNull()
    expect(zoomShortcut(key('=', { alt: true }))).toBeNull()
  })
})

describe('isZoomAction', () => {
  it('accepts only the three actions', () => {
    expect(isZoomAction('in')).toBe(true)
    expect(isZoomAction('reset')).toBe(true)
    expect(isZoomAction('big')).toBe(false)
    expect(isZoomAction(1)).toBe(false)
  })
})

describe('ZoomStore', () => {
  it('remembers a level per host and forgets it at 100%', () => {
    const { box, backend } = memoryBackend()
    const store = new ZoomStore(backend)
    store.set('https://www.facebook.com/x', 1.25)
    expect(store.get('https://www.facebook.com/other')).toBe(1.25)
    expect(store.get('https://muse.ai/')).toBe(1)
    expect(JSON.parse(box.value!)).toEqual({ 'www.facebook.com': 1.25 })
    store.set('https://www.facebook.com/', 1)
    expect(store.get('https://www.facebook.com/')).toBe(1)
    expect(box.value).toBeNull()
  })

  it('loads saved levels and drops broken values', () => {
    const { backend } = memoryBackend(JSON.stringify({ 'a.com': 1.5, 'b.com': 99, 'c.com': 'x' }))
    const store = new ZoomStore(backend)
    expect(store.get('https://a.com/')).toBe(1.5)
    expect(store.get('https://b.com/')).toBe(1)
    expect(store.get('https://c.com/')).toBe(1)
    expect(new ZoomStore(memoryBackend('{bad').backend).get('https://a.com/')).toBe(1)
  })

  it('ignores non-web addresses', () => {
    const { box, backend } = memoryBackend()
    new ZoomStore(backend).set('about:blank', 2)
    expect(box.value).toBeNull()
  })
})

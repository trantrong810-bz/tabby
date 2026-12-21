import { Script } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import { debuggerHolders } from './debugger-lease'
import {
  checkUploadPath,
  hasTextScript,
  PAGE_WORLD,
  PageControl,
  snapshotScript,
  StaleElementError,
  type PageTarget,
  type UploadFs,
  withTimeout,
} from './page-control'

function fakeTarget(answer: (code: string) => unknown) {
  let attached = false
  const sent: [string, unknown][] = []
  const wc = {
    debugger: {
      isAttached: () => attached,
      attach: vi.fn(() => {
        attached = true
      }),
      detach: vi.fn(() => {
        attached = false
      }),
      sendCommand: vi.fn((method: string, params?: unknown) => {
        sent.push([method, params])
        if (method === 'DOM.getDocument') return Promise.resolve({ root: { nodeId: 1 } })
        if (method === 'DOM.querySelector') return Promise.resolve({ nodeId: 42 })
        return Promise.resolve({})
      }),
    },
    executeJavaScriptInIsolatedWorld: vi.fn((world: number, scripts: { code: string }[]) => {
      expect(world).toBe(PAGE_WORLD)
      return Promise.resolve(answer(scripts[0]!.code))
    }),
    isDestroyed: () => false,
    isLoading: vi.fn(() => false),
    getURL: () => 'https://x/',
    getTitle: () => 'X',
  }
  return { wc: wc as typeof wc & PageTarget, sent }
}

const fs: UploadFs = {
  realpath: (p) =>
    p.includes('missing') ? Promise.reject(new Error('ENOENT')) : Promise.resolve(p),
  stat: (p) => Promise.resolve({ isFile: () => !p.endsWith('/dir') }),
}

function control(
  wc: PageTarget,
  extra: Partial<ConstructorParameters<typeof PageControl>[0]> = {},
) {
  return new PageControl({
    target: () => wc,
    uploadRoot: () => '/home/u/Downloads/Tabby',
    fs,
    ...extra,
  })
}

const at = { x: 50, y: 20, covered: false, coveredBy: '' }

describe('PageControl', () => {
  it('reads elements from the private world and caps the count', async () => {
    const { wc } = fakeTarget(() => ({
      url: 'https://muse.ai/',
      title: 'Muse',
      total: 1,
      elements: [{ ref: 0, role: 'button', name: 'Generate', in_view: true }],
    }))
    const snap = await control(wc).snapshot(1, 9999)
    expect(snap.elements[0]!.name).toBe('Generate')
    const code = wc.executeJavaScriptInIsolatedWorld.mock.calls[0]![1][0]!.code
    expect(code).toContain('const max = 300;')
    expect(code).toContain("'password'")
  })

  it('clicks the middle of the element with trusted mouse events, then lets go of the debugger', async () => {
    const { wc, sent } = fakeTarget(() => at)
    expect(await control(wc).click(1, 3)).toEqual({ coveredBy: null })
    expect(sent.map(([m, p]) => [m, (p as { type: string }).type])).toEqual([
      ['Input.dispatchMouseEvent', 'mouseMoved'],
      ['Input.dispatchMouseEvent', 'mousePressed'],
      ['Input.dispatchMouseEvent', 'mouseReleased'],
    ])
    expect(sent[1]![1]).toMatchObject({ x: 50, y: 20, button: 'left', clickCount: 1 })
    expect(wc.debugger.detach).toHaveBeenCalledTimes(1)
    expect(debuggerHolders(wc.debugger)).toBe(0)
  })

  it('reports what covers the element', async () => {
    const { wc } = fakeTarget(() => ({ ...at, covered: true, coveredBy: 'Cookie banner' }))
    expect(await control(wc).click(1, 3)).toEqual({ coveredBy: 'Cookie banner' })
  })

  it('asks for a fresh list when the element is gone', async () => {
    const { wc } = fakeTarget(() => ({ error: 'stale' }))
    await expect(control(wc).click(1, 3)).rejects.toBeInstanceOf(StaleElementError)
    expect(wc.debugger.attach).not.toHaveBeenCalled()
  })

  it('types after clicking, can clear first and submit with Enter', async () => {
    const { wc, sent } = fakeTarget(() => at)
    expect(await control(wc).type(1, 2, 'a cat video', { clear: true, submit: true })).toBe(11)
    const methods = sent.map(([m, p]) => `${m}:${(p as { type?: string }).type ?? ''}`)
    expect(methods).toEqual([
      'Input.dispatchMouseEvent:mouseMoved',
      'Input.dispatchMouseEvent:mousePressed',
      'Input.dispatchMouseEvent:mouseReleased',
      'Input.dispatchKeyEvent:rawKeyDown',
      'Input.dispatchKeyEvent:keyUp',
      'Input.dispatchKeyEvent:rawKeyDown',
      'Input.dispatchKeyEvent:keyUp',
      'Input.insertText:',
      'Input.dispatchKeyEvent:keyDown',
      'Input.dispatchKeyEvent:keyUp',
    ])
    expect(sent[3]![1]).toMatchObject({ modifiers: 2, commands: ['selectAll'] })
    expect(sent[7]![1]).toEqual({ text: 'a cat video' })
    expect(sent[8]![1]).toMatchObject({ key: 'Enter', text: '\r' })
    expect(debuggerHolders(wc.debugger)).toBe(0)
  })

  it('refuses text that is too long', async () => {
    const { wc } = fakeTarget(() => at)
    await expect(control(wc).type(1, null, 'x'.repeat(5001))).rejects.toThrow(/longer/)
  })

  it('scrolls with the mouse wheel in the middle of the page', async () => {
    const { wc, sent } = fakeTarget((code) =>
      code.includes('innerWidth') ? { w: 1000, h: 800 } : [0, 0, 0],
    )
    const sleep = vi.fn(() => Promise.resolve())
    await control(wc, { sleep }).scroll(1, 'up', 600, null)
    // Chờ tới khi vị trí cuộn không đổi giữa hai lần đọc.
    expect(sleep).toHaveBeenCalledTimes(2)
    expect(sent).toEqual([
      ['Input.dispatchMouseEvent', { type: 'mouseWheel', x: 500, y: 400, deltaX: 0, deltaY: -600 }],
    ])
  })

  it('waits for text to appear, polling once a second', async () => {
    let t = 0
    let calls = 0
    const { wc } = fakeTarget(() => ++calls >= 3)
    const sleep = vi.fn((ms: number) => {
      t += ms
      return Promise.resolve()
    })
    const pc = control(wc, { sleep, now: () => t })
    expect(await pc.waitForText(1, 'Done', false, 10_000)).toEqual({ found: true, waitedMs: 2000 })
    expect(sleep).toHaveBeenCalledWith(1000)
  })

  it('gives up waiting at the timeout, and can wait for text to go away', async () => {
    let t = 0
    const { wc } = fakeTarget(() => true)
    const sleep = (ms: number) => {
      t += ms
      return Promise.resolve()
    }
    const pc = control(wc, { sleep, now: () => t })
    expect(await pc.waitForText(1, 'Generating', true, 2500)).toEqual({
      found: false,
      waitedMs: 2500,
    })
    expect(await pc.waitForText(1, 'Generating', false, 2500)).toMatchObject({ found: true })
  })

  it('uploads files from the Tabby download folder into the file input', async () => {
    const { wc, sent } = fakeTarget(() => ({
      selector: 'html > body:nth-child(2) > input:nth-child(1)',
      multiple: false,
    }))
    expect(await control(wc).upload(1, 4, ['/home/u/Downloads/Tabby/12_cat.png'])).toEqual([
      '12_cat.png',
    ])
    expect(sent[1]).toEqual([
      'DOM.querySelector',
      { nodeId: 1, selector: 'html > body:nth-child(2) > input:nth-child(1)' },
    ])
    expect(sent[2]).toEqual([
      'DOM.setFileInputFiles',
      { files: ['/home/u/Downloads/Tabby/12_cat.png'], nodeId: 42 },
    ])
    expect(debuggerHolders(wc.debugger)).toBe(0)
  })

  it('refuses uploads outside the Tabby folder, many files into a single input, and non-file inputs', async () => {
    const { wc } = fakeTarget(() => ({ selector: 'html', multiple: false }))
    const pc = control(wc)
    await expect(pc.upload(1, 4, ['/home/u/.ssh/id_rsa'])).rejects.toThrow(/only files inside/)
    await expect(
      pc.upload(1, 4, ['/home/u/Downloads/Tabby/a.png', '/home/u/Downloads/Tabby/b.png']),
    ).rejects.toThrow(/only one file/)
    await expect(pc.upload(1, 4, [])).rejects.toThrow(/1 to 10/)
    const other = fakeTarget(() => ({ error: 'not-file' }))
    await expect(control(other.wc).upload(1, 4, ['/home/u/Downloads/Tabby/a.png'])).rejects.toThrow(
      /not a file input/,
    )
    expect(wc.debugger.attach).not.toHaveBeenCalled()
  })
})

describe('PageControl find and wait', () => {
  const hit = {
    url: 'https://x/',
    title: 'X',
    total: 1,
    elements: [{ ref: 0, role: 'video', name: '', in_view: true, src: 'https://cdn/v.mp4' }],
  }
  const none = { url: 'https://x/', title: 'X', total: 0, elements: [] }

  it('finds elements with a query and caps the count', async () => {
    const { wc } = fakeTarget(() => hit)
    const snap = await control(wc).find(1, { selector: 'video' }, 999)
    expect(snap.elements[0]!.src).toBe('https://cdn/v.mp4')
    const code = wc.executeJavaScriptInIsolatedWorld.mock.calls[0]![1][0]!.code
    expect(code).toContain('const max = 50;')
    expect(code).toContain('"selector":"video"')
  })

  it('rejects an invalid CSS selector', async () => {
    const { wc } = fakeTarget(() => ({ error: 'selector' }))
    await expect(control(wc).find(1, { selector: 'div[' })).rejects.toThrow(/invalid CSS selector/)
  })

  it('waits for an element every 500 ms and returns it', async () => {
    let t = 0
    let calls = 0
    const { wc } = fakeTarget(() => (++calls >= 3 ? hit : none))
    const sleep = vi.fn((ms: number) => {
      t += ms
      return Promise.resolve()
    })
    const r = await control(wc, { sleep, now: () => t }).waitForElement(
      1,
      { selector: 'video' },
      false,
      10_000,
    )
    expect(r).toEqual({ found: true, waitedMs: 1000, elements: hit.elements })
    expect(sleep).toHaveBeenCalledWith(500)
  })

  it('gives up waiting for an element at the timeout, and can wait for it to go away', async () => {
    let t = 0
    const { wc } = fakeTarget(() => hit)
    const sleep = (ms: number) => {
      t += ms
      return Promise.resolve()
    }
    const pc = control(wc, { sleep, now: () => t })
    expect(await pc.waitForElement(1, { text: 'Stop' }, true, 1200)).toEqual({
      found: false,
      waitedMs: 1200,
      elements: hit.elements,
    })
    expect(await pc.waitForElement(1, { text: 'Stop' }, false, 1200)).toMatchObject({ found: true })
  })

  it('waits for the page to load', async () => {
    let t = 0
    const { wc } = fakeTarget((code) => (code === 'document.readyState' ? 'complete' : null))
    let loading = 3
    wc.isLoading.mockImplementation(() => loading-- > 0)
    const sleep = (ms: number) => {
      t += ms
      return Promise.resolve()
    }
    const r = await control(wc, { sleep, now: () => t }).waitForLoad(1, 30_000)
    expect(r).toEqual({ loaded: true, waitedMs: 600, url: 'https://x/', title: 'X' })
  })

  it('stops waiting for a load at the timeout', async () => {
    let t = 0
    const { wc } = fakeTarget(() => 'loading')
    wc.isLoading.mockImplementation(() => true)
    const sleep = (ms: number) => {
      t += ms
      return Promise.resolve()
    }
    expect(await control(wc, { sleep, now: () => t }).waitForLoad(1, 1000)).toMatchObject({
      loaded: false,
      waitedMs: 1000,
    })
  })
})

describe('checkUploadPath', () => {
  const root = '/home/u/Downloads/Tabby'
  it('accepts files inside the folder, also in subfolders', async () => {
    expect(await checkUploadPath(`${root}/x/a.mp4`, root, fs)).toBe(`${root}/x/a.mp4`)
  })

  it('rejects relative paths, escapes, the folder itself, folders and missing files', async () => {
    await expect(checkUploadPath('a.png', root, fs)).rejects.toThrow(/absolute/)
    await expect(
      checkUploadPath(`${root}/../secret.txt`, root, {
        ...fs,
        realpath: (p) => Promise.resolve(p.replace('/Tabby/..', '')),
      }),
    ).rejects.toThrow(/only files inside/)
    await expect(checkUploadPath('/home/u/Downloads/Tabby2/a.png', root, fs)).rejects.toThrow(
      /only files inside/,
    )
    await expect(checkUploadPath(root, root, fs)).rejects.toThrow(/only files inside/)
    await expect(checkUploadPath(`${root}/dir`, root, fs)).rejects.toThrow(/not a file/)
    await expect(checkUploadPath(`${root}/missing.png`, root, fs)).rejects.toThrow(/not found/)
  })

  it('follows links to their real place', async () => {
    const linked: UploadFs = {
      ...fs,
      realpath: (p) => Promise.resolve(p.endsWith('link.png') ? '/etc/passwd' : p),
    }
    await expect(checkUploadPath(`${root}/link.png`, root, linked)).rejects.toThrow(
      /only files inside/,
    )
  })
})

describe('withTimeout', () => {
  it('passes the result through, or fails with the message when too slow', async () => {
    await expect(withTimeout(Promise.resolve(7), 50, 'slow')).resolves.toBe(7)
    await expect(withTimeout(new Promise(() => undefined), 10, 'slow')).rejects.toThrow('slow')
  })
})

describe('page scripts', () => {
  it('embed the searched text safely', () => {
    expect(hasTextScript('a"); alert(1); ("')).toContain(JSON.stringify('a"); alert(1); ("'))
  })

  it('are valid JavaScript', () => {
    expect(() => new Script(snapshotScript(10))).not.toThrow()
  })
})

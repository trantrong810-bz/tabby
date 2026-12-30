import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import type { TabManagerDeps } from './tab-types'

const fake = vi.hoisted((): { deps: unknown } => ({ deps: null }))
vi.mock('electron', () => ({ WebContentsView: class {} }))
vi.mock('./tabs', () => ({
  TabManager: class {
    windowResized = vi.fn()
    activeWebContents = () => null
    constructor(deps: unknown) {
      fake.deps = deps
    }
  },
}))
const { setupTabs } = await import('./tabs-setup')

function create() {
  const steps: string[] = []
  const state = { quitting: false }
  const failed = vi.fn()
  const blanks = { remember: vi.fn() }
  const closed = vi.fn()
  const onProxyFailed = vi.fn()
  const record = vi.fn()
  const contentView = Object.assign(new EventEmitter(), {
    addChildView: () => void steps.push('add'),
    removeChildView: vi.fn(),
  })
  const prepare = vi.fn(() => {
    steps.push('proxy')
    return Promise.resolve()
  })
  setupTabs({
    win: {
      isDestroyed: () => false,
      contentView,
      webContents: { session: { setDisplayMediaRequestHandler: vi.fn() } },
    } as never,
    area: () => ({ x: 0, y: 0, width: 1, height: 1 }),
    settings: { get: () => null, set: vi.fn(), delete: vi.fn() },
    blanks: {
      blanks,
      closed,
      ready: () => {
        steps.push('cookies')
        return Promise.resolve()
      },
    } as never,
    browsers: { ofPartition: () => ({ id: 3 }) } as never,
    proxies: {
      manager: { prepare, failed } as never,
      of: () => ({ id: 7, name: 'HN-02' }) as never,
    },
    history: { record, setTitle: vi.fn() },
    setupPartition: vi.fn(),
    watchPage: vi.fn(),
    watchMenu: vi.fn(),
    language: () => 'vi',
    quitting: () => state.quitting,
    onAdded: () => void steps.push('raise'),
    onLayout: vi.fn(),
    onResized: () => void steps.push('resized'),
    onClosed: vi.fn(),
    onProxyFailed,
    onFavicon: vi.fn(),
    publish: vi.fn(),
  })
  const deps = fake.deps as Required<TabManagerDeps>
  return { deps, steps, state, prepare, failed, blanks, closed, onProxyFailed, record, contentView }
}

describe('setupTabs', () => {
  it('loads a page only after the cookies are copied and the proxy is applied', async () => {
    const { deps, steps, prepare } = create()
    await deps.prepareLoad('p', {} as never)
    expect(steps).toEqual(['cookies', 'proxy'])
    prepare.mockRejectedValueOnce(new Error('no proxy'))
    await expect(deps.prepareLoad('p', {} as never)).rejects.toThrow('no proxy')
  })

  it('shows the proxy page and reports the proxy only for proxy errors', () => {
    const { deps, failed, onProxyFailed } = create()
    deps.failedLoadPage('p', -105, 'https://t.test/')
    expect(onProxyFailed).not.toHaveBeenCalled()
    expect(deps.failedLoadPage('p', -130, 'https://t.test/')).toContain('data:')
    expect(failed).toHaveBeenCalledWith('p')
    expect(onProxyFailed).toHaveBeenCalledWith(7)
  })

  it('keeps "Trống" browsers when tabs close because the app quits', () => {
    const { deps, state, closed, blanks } = create()
    const snapshot = { tabs: [{ id: -1, pages: [], activePageId: 1 }] } as never
    deps.onClosed(-1)
    deps.host.publish(snapshot)
    expect(closed).toHaveBeenCalledTimes(1)
    expect(blanks.remember).toHaveBeenCalledTimes(1)
    state.quitting = true
    deps.onClosed(-1)
    deps.host.publish(snapshot)
    expect(closed).toHaveBeenCalledTimes(1)
    expect(blanks.remember).toHaveBeenCalledTimes(1)
  })

  it('puts the overlays back on top of a new page', () => {
    const { deps, steps, contentView } = create()
    deps.host.addView({} as never)
    contentView.emit('bounds-changed')
    expect(steps).toEqual(['add', 'raise', 'resized'])
  })

  it('records history for accounts only', () => {
    const { deps, record } = create()
    deps.onVisit(-1, 'https://t.test/', '')
    deps.onVisit(3, 'https://t.test/', 'T')
    expect(record.mock.calls).toEqual([[3, 'https://t.test/', 'T']])
  })
})

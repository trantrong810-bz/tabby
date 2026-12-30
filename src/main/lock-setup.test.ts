import { describe, expect, it, vi } from 'vitest'
import { setupLock } from './lock-setup'

function create() {
  const children: unknown[] = []
  const page = {
    setBounds: vi.fn(),
    webContents: { focus: vi.fn(), on: vi.fn(), send: vi.fn(), isDestroyed: () => false },
  }
  const createPage = vi.fn(() => page)
  const lock = setupLock({
    win: {
      isDestroyed: () => false,
      isFocused: () => true,
      contentView: {
        addChildView: (view: unknown) => void children.push(view),
        removeChildView: (view: unknown) => void children.splice(children.indexOf(view), 1),
      },
    } as never,
    area: () => ({ x: 0, y: 0, width: 800, height: 600 }),
    createPage: createPage as never,
    visiblePage: () => null,
  })
  return { lock, children, page, createPage }
}

describe('setupLock', () => {
  it('covers the whole window on lock and uncovers it on unlock, with one page', () => {
    const { lock, children, page, createPage } = create()
    expect(lock.pages()).toEqual([])
    lock.cover(() => true)
    expect(children).toEqual([page])
    expect(page.setBounds).toHaveBeenCalledWith({ x: 0, y: 0, width: 800, height: 600 })
    expect(lock.overlay.shown).toBe(true)
    lock.uncover()
    expect(children).toEqual([])
    lock.cover(() => true)
    expect(createPage).toHaveBeenCalledTimes(1)
    expect(lock.pages()).toEqual([page])
  })

  it('tells the lock page about the vault once it exists', () => {
    const { lock, page } = create()
    lock.publish({ state: 'locked' } as never)
    expect(page.webContents.send).not.toHaveBeenCalled()
    lock.cover(() => true)
    lock.publish({ state: 'locked' } as never)
    expect(page.webContents.send).toHaveBeenCalledTimes(1)
  })
})

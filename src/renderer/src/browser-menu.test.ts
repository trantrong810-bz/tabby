import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { TFunction } from 'i18next'
import { browserMenuItems } from './browser-menu'
import { initI18n } from './i18n'
import { makeAccount } from './test-accounts'

let t: TFunction
beforeAll(async () => {
  t = (await initI18n()).t
})

const setup = () => ({
  onManage: vi.fn(),
  onOpen: vi.fn(),
  onClose: vi.fn(),
  onSetAlwaysOn: vi.fn(),
})
const a = makeAccount(1)
const b = makeAccount(2, { alwaysOn: true })

describe('browserMenuItems', () => {
  it('names the browser of one account when it has no row of its own', () => {
    const h = { ...setup(), onRename: vi.fn() }
    const item = browserMenuItems(t, [a], h).find((i) => i.label === 'Đặt tên trình duyệt')!
    item.onSelect()
    expect(h.onRename).toHaveBeenCalled()
    expect(browserMenuItems(t, [a, b], h)).toHaveLength(3)
  })

  it('has exactly the four agreed items for one browser', () => {
    const h = setup()
    const items = browserMenuItems(t, [a], h)
    expect(items.map((i) => i.label)).toEqual([
      'Tới quản lý tài khoản',
      'Đi tới',
      'Đóng',
      'Bật luôn chạy',
    ])
    for (const item of items) item.onSelect()
    expect(h.onManage).toHaveBeenCalledWith([a])
    expect(h.onOpen).toHaveBeenCalledWith(a)
    expect(h.onClose).toHaveBeenCalledWith([a])
    expect(h.onSetAlwaysOn).toHaveBeenCalledWith([a], true)
  })

  it('can put one account in the browser being viewed', () => {
    const h = { ...setup(), onOpenHere: vi.fn() }
    const item = browserMenuItems(t, [a], h)[2]!
    expect(item.label).toBe('Mở trong trình duyệt đang xem')
    item.onSelect()
    expect(h.onOpenHere).toHaveBeenCalledWith(a)
    expect(browserMenuItems(t, [a, b], h).map((i) => i.label)).not.toContain(item.label)
  })

  it('turns always-on off when it is on', () => {
    const h = setup()
    const item = browserMenuItems(t, [b], h).at(-1)!
    expect(item.label).toBe('Tắt luôn chạy')
    item.onSelect()
    expect(h.onSetAlwaysOn).toHaveBeenCalledWith([b], false)
  })

  it('acts on the whole selection, without "Đi tới"', () => {
    const h = setup()
    const items = browserMenuItems(t, [a, b], h)
    expect(items.map((i) => i.label)).toEqual([
      'Tới quản lý tài khoản',
      'Đóng 2 tài khoản',
      'Bật luôn chạy',
    ])
    for (const item of items) item.onSelect()
    expect(h.onManage).toHaveBeenCalledWith([a, b])
    expect(h.onClose).toHaveBeenCalledWith([a, b])
    expect(h.onSetAlwaysOn).toHaveBeenCalledWith([a, b], true)
    expect(browserMenuItems(t, [], h)).toEqual([])
  })
})

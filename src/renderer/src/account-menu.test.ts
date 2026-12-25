import { describe, expect, it, vi } from 'vitest'
import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import { accountMenuItems } from './account-menu'
import type { MenuEntry } from './components/MenuList'

const t = ((key: string) => key) as unknown as TFunction
const account = { id: 7, alwaysOn: false, proxyId: null } as Account
const handlers = {
  onOpen: vi.fn(),
  onTurnOn: vi.fn(),
  onEdit: vi.fn(),
  onCloseTab: vi.fn(),
  onSetAlwaysOn: vi.fn(),
  onDelete: vi.fn(),
}

/** Mục ngoài và mục trong "Hiện thêm lựa chọn". */
const flat = (items: MenuEntry[]): MenuEntry[] => items.flatMap((i) => i.children ?? [i])
const inside = (items: MenuEntry[]): string[] =>
  items.find((i) => i.label === 'accounts.menu.more')?.children?.map((i) => i.label) ?? []

describe('accountMenuItems (menu chuột phải ở bảng)', () => {
  it('groups everything a Muse account can do, the rare things one level down', () => {
    const items = accountMenuItems(t, [{ ...account, proxyId: 4 }], () => false, {
      ...handlers,
      onSetMcp: vi.fn(),
      onReadMuse: vi.fn(),
      onReadMuseChats: vi.fn(),
      isMuse: () => true,
      onOpenProxy: vi.fn(),
      onHistory: vi.fn(),
      onExport: vi.fn(),
    })
    expect(items.map((i) => (i.separator ? `| ${i.label}` : i.label))).toEqual([
      'accounts.turnOn',
      'accounts.goTo',
      '| common.edit',
      '| accounts.menu.readChats',
      'accounts.menu.readMuse',
      '| accounts.menu.more',
      '| common.delete',
    ])
    expect(inside(items)).toEqual([
      'accounts.alwaysOnOn',
      'accounts.mcpOn',
      'accounts.menu.openProxy',
      'accounts.menu.history',
      'accounts.menu.export',
    ])
  })

  it('leaves out "more" when it would be empty', () => {
    const items = accountMenuItems(t, [account], () => false, {
      onOpen: vi.fn(),
      onEdit: vi.fn(),
      onDelete: vi.fn(),
    })
    expect(items.map((i) => (i.separator ? `| ${i.label}` : i.label))).toEqual([
      'accounts.goTo',
      '| common.edit',
      '| common.delete',
    ])
  })

  it('offers Turn on but not Close tab for a closed account', () => {
    const labels = accountMenuItems(t, [account], () => false, handlers).map((i) => i.label)
    expect(labels).toEqual([
      'accounts.turnOn',
      'accounts.goTo',
      'common.edit',
      'accounts.menu.more',
      'common.delete',
    ])
  })

  it('offers Close tab but not Turn on for an open always-on account', () => {
    const items = accountMenuItems(t, [{ ...account, alwaysOn: true }], () => true, handlers)
    expect(items.map((i) => i.label)).toEqual([
      'accounts.goTo',
      'sidebar.closeTab',
      'common.edit',
      'accounts.menu.more',
      'common.delete',
    ])
    expect(inside(items)).toEqual(['accounts.alwaysOnOff'])
    expect(items.at(-1)?.danger).toBe(true)
    items[1]?.onSelect()
    expect(handlers.onCloseTab).toHaveBeenCalledWith([{ ...account, alwaysOn: true }])
  })

  it('applies to every selected account, each action only to the ones it fits', () => {
    const list = [account, { ...account, id: 8, alwaysOn: true }, { ...account, id: 9 }]
    const items = accountMenuItems(t, list, (id) => id === 9, {
      ...handlers,
      onOpenProxy: vi.fn(),
    })
    expect(items.map((i) => i.label)).toEqual([
      'accounts.menu.turnOn',
      'accounts.menu.closeTab',
      'accounts.menu.edit',
      'accounts.menu.more',
      'accounts.menu.delete',
    ])
    for (const item of flat(items)) item.onSelect()
    expect(handlers.onTurnOn).toHaveBeenLastCalledWith([list[0], list[1]])
    expect(handlers.onCloseTab).toHaveBeenLastCalledWith([list[2]])
    expect(handlers.onSetAlwaysOn).toHaveBeenLastCalledWith(list, true)
    expect(handlers.onDelete).toHaveBeenLastCalledWith(list)
  })

  it('lets AI see the picked accounts, or hides them when AI already sees all of them', () => {
    const onSetMcp = vi.fn()
    const pick = (list: Account[]) =>
      flat(accountMenuItems(t, list, () => false, { ...handlers, onSetMcp }))
    const seen = { ...account, mcpEnabled: true }
    const hidden = { ...account, id: 8, mcpEnabled: false }
    const labels = pick([seen]).map((i) => i.label)
    expect(labels.indexOf('accounts.mcpOff')).toBe(labels.indexOf('accounts.alwaysOnOn') + 1)
    pick([seen])
      .find((i) => i.label === 'accounts.mcpOff')
      ?.onSelect()
    expect(onSetMcp).toHaveBeenLastCalledWith([seen], false)
    pick([seen, hidden])
      .find((i) => i.label === 'accounts.mcpOn')
      ?.onSelect()
    expect(onSetMcp).toHaveBeenLastCalledWith([seen, hidden], true)
  })

  it('offers "Mở proxy" for one account that has a proxy', () => {
    const onOpenProxy = vi.fn()
    const items = accountMenuItems(t, [{ ...account, proxyId: 4 }], () => false, {
      ...handlers,
      onOpenProxy,
    })
    flat(items)
      .find((i) => i.label === 'accounts.menu.openProxy')
      ?.onSelect()
    expect(onOpenProxy).toHaveBeenCalledWith(4)
  })

  it('reads the limit or the chats again, for the Muse accounts only', () => {
    const read = { onReadMuse: vi.fn(), onReadMuseChats: vi.fn() }
    const muse = { ...handlers, ...read, isMuse: (a: Account) => a.id !== 7 }
    const eight = { ...account, id: 8 }
    const nine = { ...account, id: 9 }
    const one = accountMenuItems(t, [account, eight], () => false, muse)
    one.find((i) => i.label === 'accounts.menu.readMuse')?.onSelect()
    expect(read.onReadMuse).toHaveBeenCalledWith([eight])
    expect(read.onReadMuseChats).not.toHaveBeenCalled()
    one.find((i) => i.label === 'accounts.menu.readChats')?.onSelect()
    expect(read.onReadMuseChats).toHaveBeenCalledWith([eight])
    const many = accountMenuItems(t, [account, eight, nine], () => false, muse)
    many.find((i) => i.label === 'accounts.menu.readChatsMany')?.onSelect()
    expect(read.onReadMuseChats).toHaveBeenLastCalledWith([eight, nine])
    expect(many.some((i) => i.label === 'accounts.menu.readMuseMany')).toBe(true)
    const none = accountMenuItems(t, [account], () => false, muse)
    expect(none.some((i) => /read/.test(i.label))).toBe(false)
  })

  it('offers the history of one account only', () => {
    const onHistory = vi.fn()
    const menu = (list: Account[]) =>
      flat(accountMenuItems(t, list, () => false, { ...handlers, onHistory }))
    menu([account])
      .find((i) => i.label === 'accounts.menu.history')
      ?.onSelect()
    expect(onHistory).toHaveBeenCalledWith(account)
    expect(menu([account, account]).some((i) => i.label === 'accounts.menu.history')).toBe(false)
  })
})

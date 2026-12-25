import { describe, expect, it, vi } from 'vitest'
import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import { accountMenuItems } from './account-menu'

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

describe('accountMenuItems (menu chung thanh bên + bảng)', () => {
  it('offers Turn on but not Close tab for a closed account', () => {
    const labels = accountMenuItems(t, [account], () => false, handlers).map((i) => i.label)
    expect(labels).toEqual([
      'accounts.turnOn',
      'accounts.goTo',
      'common.edit',
      'accounts.alwaysOnOn',
      'common.delete',
    ])
  })

  it('offers Close tab but not Turn on for an open always-on account', () => {
    const items = accountMenuItems(t, [{ ...account, alwaysOn: true }], () => true, handlers)
    expect(items.map((i) => i.label)).toEqual([
      'accounts.goTo',
      'common.edit',
      'sidebar.closeTab',
      'accounts.alwaysOnOff',
      'common.delete',
    ])
    expect(items.at(-1)?.danger).toBe(true)
    items[2]?.onSelect()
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
      'accounts.menu.edit',
      'accounts.menu.closeTab',
      'accounts.alwaysOnOn',
      'accounts.menu.delete',
    ])
    for (const item of items) item.onSelect()
    expect(handlers.onTurnOn).toHaveBeenLastCalledWith([list[0], list[1]])
    expect(handlers.onCloseTab).toHaveBeenLastCalledWith([list[2]])
    expect(handlers.onSetAlwaysOn).toHaveBeenLastCalledWith(list, true)
    expect(handlers.onDelete).toHaveBeenLastCalledWith(list)
  })

  it('lets AI see the picked accounts, or hides them when AI already sees all of them', () => {
    const onSetMcp = vi.fn()
    const pick = (list: Account[]) =>
      accountMenuItems(t, list, () => false, { ...handlers, onSetMcp })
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
    items.find((i) => i.label === 'accounts.menu.openProxy')?.onSelect()
    expect(onOpenProxy).toHaveBeenCalledWith(4)
  })

  it('offers to read the usage again for the Muse accounts only', () => {
    const onReadMuse = vi.fn()
    const isMuse = (a: Account) => a.id === 8
    const list = [account, { ...account, id: 8 }]
    const items = accountMenuItems(t, list, () => false, { ...handlers, onReadMuse, isMuse })
    items.find((i) => i.label === 'accounts.menu.readMuse')?.onSelect()
    expect(onReadMuse).toHaveBeenCalledWith([list[1]])
    const other = accountMenuItems(t, [account], () => false, { ...handlers, onReadMuse, isMuse })
    expect(other.some((i) => i.label.includes('readMuse'))).toBe(false)
  })

  it('offers the history of one account, right above Delete', () => {
    const onHistory = vi.fn()
    const items = accountMenuItems(t, [account], () => false, { ...handlers, onHistory })
    expect(items.at(-2)?.label).toBe('accounts.menu.history')
    items.at(-2)?.onSelect()
    expect(onHistory).toHaveBeenCalledWith(account)
    const many = accountMenuItems(t, [account, account], () => false, { ...handlers, onHistory })
    expect(many.some((i) => i.label === 'accounts.menu.history')).toBe(false)
  })
})

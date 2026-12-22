import { describe, expect, it, vi } from 'vitest'
import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import { accountMenuItems } from './account-menu'

const t = ((key: string) => key) as unknown as TFunction
const account = { id: 7, alwaysOn: false } as Account
const handlers = {
  onOpen: vi.fn(),
  onTurnOn: vi.fn(),
  onEdit: vi.fn(),
  onCloseTab: vi.fn(),
  onToggleAlwaysOn: vi.fn(),
  onDelete: vi.fn(),
}

describe('accountMenuItems (menu chung thanh bên + bảng)', () => {
  it('offers Turn on but not Close tab for a closed account', () => {
    const labels = accountMenuItems(t, account, false, handlers).map((i) => i.label)
    expect(labels).toEqual([
      'accounts.turnOn',
      'accounts.goTo',
      'common.edit',
      'accounts.alwaysOnOn',
      'common.delete',
    ])
  })

  it('offers Close tab but not Turn on for an open always-on account', () => {
    const items = accountMenuItems(t, { ...account, alwaysOn: true }, true, handlers)
    expect(items.map((i) => i.label)).toEqual([
      'accounts.goTo',
      'common.edit',
      'sidebar.closeTab',
      'accounts.alwaysOnOff',
      'common.delete',
    ])
    expect(items.at(-1)?.danger).toBe(true)
    items[2]?.onSelect()
    expect(handlers.onCloseTab).toHaveBeenCalledWith({ ...account, alwaysOn: true })
  })
})

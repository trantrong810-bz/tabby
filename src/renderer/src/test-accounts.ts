import type { Account } from '../../shared/types'

/** Tài khoản mẫu cho test. */
export function makeAccount(id: number, patch: Partial<Account> = {}): Account {
  return {
    id,
    typeId: 1,
    uid: `u${id}`,
    label: `Acc ${id}`,
    username: `user${id}`,
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    sortOrder: id,
    mcpEnabled: true,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...patch,
  }
}

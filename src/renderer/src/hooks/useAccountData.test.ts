import { act, renderHook, waitFor } from '@testing-library/react'
import { createMockApi } from '../test-api'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, AccountType } from '../../../shared/types'
import { useAccountData } from './useAccountData'

function makeType(overrides: Partial<AccountType> = {}): AccountType {
  return {
    id: 1,
    name: 'Facebook',
    homeUrl: 'https://facebook.com',
    color: '#1877f2',
    icon: null,
    autoIcon: null,
    iconBg: null,
    sortOrder: 0,
    mcpEnabled: false,
    mcpPageControl: false,
    aiNotes: '',
    identityCookie: '',
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  }
}

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 10,
    typeId: 1,
    uid: 'acc-10',
    nickname: 'acc1',
    username: 'user1',
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    createdAt: null,
    sortOrder: 0,
    mcpEnabled: false,
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  }
}

describe('useAccountData', () => {
  beforeEach(() => {
    window.api = createMockApi({
      listAccountTypes: vi.fn(),
      listAccounts: vi.fn(),
      searchAccounts: vi.fn(),
    })
  })

  it('loads both lists on mount', async () => {
    const type = makeType()
    const account = makeAccount()
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])

    const { result } = renderHook(() => useAccountData())

    expect(result.current.loading).toBe(true)

    await waitFor(() => {
      expect(result.current.types).toEqual([type])
      expect(result.current.accounts).toEqual([account])
      expect(result.current.loading).toBe(false)
      expect(result.current.error).toBeNull()
    })
  })

  it('reload refetches and updates the data', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])

    const { result } = renderHook(() => useAccountData())
    await waitFor(() => expect(result.current.loading).toBe(false))

    const newAccount = makeAccount({ id: 20, nickname: 'acc2' })
    vi.mocked(window.api.listAccounts).mockResolvedValue([newAccount])

    await act(async () => {
      await result.current.reload()
    })

    expect(result.current.accounts).toEqual([newAccount])
  })

  it('sets error when a call rejects', async () => {
    vi.mocked(window.api.listAccountTypes).mockRejectedValue(new Error('boom'))
    vi.mocked(window.api.listAccounts).mockResolvedValue([])

    const { result } = renderHook(() => useAccountData())

    await waitFor(() => {
      expect(result.current.error).toBe('boom')
      expect(result.current.loading).toBe(false)
    })
  })
})

describe('useAccountData + MCP', () => {
  it('reloads when main reports data changed by an agent, and unsubscribes on unmount', async () => {
    let fire: () => void = () => undefined
    const unsubscribe = vi.fn()
    window.api = createMockApi({
      onDataChanged: vi.fn((listener: () => void) => {
        fire = listener
        return unsubscribe
      }),
    })
    const { unmount } = renderHook(() => useAccountData())
    await waitFor(() => expect(window.api.listAccounts).toHaveBeenCalledTimes(1))
    act(() => fire())
    await waitFor(() => expect(window.api.listAccounts).toHaveBeenCalledTimes(2))
    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })
})

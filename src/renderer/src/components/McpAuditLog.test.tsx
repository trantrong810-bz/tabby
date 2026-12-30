import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { McpAuditEntry } from '../../../shared/types'
import { initI18n } from '../i18n'
import { McpAuditLog } from './McpAuditLog'

const entries: McpAuditEntry[] = [
  {
    id: 2,
    at: '2026-12-18T10:00:05.000Z',
    client: null,
    tool: 'delete_account',
    args: '{"account_id":3}',
    result: 'denied',
  },
  {
    id: 1,
    at: '2026-12-18T10:00:00.000Z',
    client: 'claude-code/2.0',
    tool: 'list_accounts',
    args: '{}',
    result: 'ok',
  },
]

async function setup(list = entries) {
  const i18n = await initI18n()
  const onRefresh = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <McpAuditLog entries={list} onRefresh={onRefresh} />
    </I18nextProvider>,
  )
  return { onRefresh, user: userEvent.setup() }
}

describe('McpAuditLog', () => {
  beforeEach(() => localStorage.clear())

  it('shows an empty message', async () => {
    await setup([])
    expect(screen.getByRole('heading', { name: 'Nhật ký' })).toBeTruthy()
    expect(screen.getByText('Chưa có lệnh nào.')).toBeTruthy()
    expect(screen.getByText('Chỉ giữ 90 ngày gần nhất, cũ hơn tự xóa.')).toBeTruthy()
  })

  it('lists entries newest first with tool, client, args and result', async () => {
    await setup()
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    expect(within(rows[0]!).getByText('delete_account')).toBeTruthy()
    expect(within(rows[0]!).getByText('—')).toBeTruthy()
    expect(within(rows[0]!).getByText('denied')).toBeTruthy()
    expect(rows[0]!.className).toContain('mcp-audit-bad')
    expect(within(rows[1]!).getByText('claude-code/2.0')).toBeTruthy()
    expect(within(rows[1]!).getByText('{}').tagName).toBe('CODE')
    expect(rows[1]!.className).not.toContain('mcp-audit-bad')
    expect(screen.getByRole('columnheader', { name: 'Lệnh' })).toBeTruthy()
  })

  it('refreshes on request', async () => {
    const { user, onRefresh } = await setup()
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    expect(onRefresh).toHaveBeenCalled()
  })

  it('sorts by a column when its header is clicked, then reverses, then resets', async () => {
    const { user } = await setup()
    const tools = (): string[] =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((r) => r.querySelectorAll('td')[2]!.textContent ?? '')
    const header = (): HTMLElement => screen.getByRole('columnheader', { name: /Lệnh/ })
    await user.click(within(header()).getByRole('button'))
    expect(tools()).toEqual(['delete_account', 'list_accounts'])
    expect(header().getAttribute('aria-sort')).toBe('ascending')
    await user.click(within(header()).getByRole('button'))
    expect(tools()).toEqual(['list_accounts', 'delete_account'])
    expect(header().getAttribute('aria-sort')).toBe('descending')
    await user.click(screen.getByRole('button', { name: /Thời điểm|Thời gian/ }))
    await user.click(screen.getByRole('button', { name: /Thời điểm|Thời gian/ }))
    await user.click(screen.getByRole('button', { name: /Thời điểm|Thời gian/ }))
    expect(tools()).toEqual(['delete_account', 'list_accounts'])
  })

  it('sorts from anywhere in the header cell, once', async () => {
    const { user } = await setup()
    const header = screen.getByRole('columnheader', { name: /Lệnh/ })
    await user.click(header)
    expect(header.getAttribute('aria-sort')).toBe('ascending')
    await user.click(within(header).getByRole('button'))
    expect(header.getAttribute('aria-sort')).toBe('descending')
  })

  it('resizes a column by its edge without sorting, and resets on double click', async () => {
    await setup()
    const header = screen.getByRole('columnheader', { name: /Lệnh/ })
    const handle = screen.getByRole('separator', { name: 'Đổi độ rộng cột Lệnh' })
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: 260, pointerId: 1 })
    fireEvent.click(handle)
    expect(header.style.width).toBe('160px')
    expect(screen.getByText('delete_account').closest('td')!.style.maxWidth).toBe('160px')
    expect(localStorage.getItem('tabby.auditColumnWidths.v1')).toBe('{"tool":160}')
    fireEvent.doubleClick(handle)
    expect(header.style.width).toBe('')
    expect(header.getAttribute('aria-sort')).toBe('none')
  })
})

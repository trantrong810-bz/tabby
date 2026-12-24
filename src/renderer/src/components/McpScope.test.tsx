import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { Account, AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { McpScope } from './McpScope'

const type = (
  id: number,
  name: string,
  mcpEnabled: boolean,
  mcpPageControl = false,
): AccountType => ({
  id,
  name,
  homeUrl: 'https://x/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled,
  mcpPageControl,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
})
const account = (id: number, typeId: number, label: string, mcpEnabled = true): Account => ({
  id,
  typeId,
  uid: `u${id}`,
  nickname: label,
  username: null,
  notes: '',
  tags: [],
  hasPassword: false,
  hasTotp: false,
  alwaysOn: false,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  proxyId: null,
  sortOrder: id,
  mcpEnabled,
  updatedAt: '',
})

async function setup(types = [type(1, 'Facebook', true), type(2, 'muse', false)]) {
  const i18n = await initI18n()
  const props = {
    types,
    accounts: [account(10, 1, 'FB 1'), account(11, 1, 'FB 2', false), account(20, 2, 'Muse 1')],
    onSetTypeMcp: vi.fn(),
    onSetTypePageControl: vi.fn(),
    onSetTypeAiNotes: vi.fn(),
    onSetAccountMcp: vi.fn(),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <McpScope {...props} />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

describe('McpScope', () => {
  it('switches MCP per type and per account; accounts of an off type are locked', async () => {
    const { user, onSetTypeMcp, onSetAccountMcp } = await setup()
    const fb = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Facebook' })
    const muse = screen.getByRole<HTMLInputElement>('checkbox', { name: 'muse' })
    expect([fb.checked, muse.checked]).toEqual([true, false])
    await user.click(muse)
    expect(onSetTypeMcp).toHaveBeenCalledWith(2, true)
    const fb2 = screen.getByRole<HTMLInputElement>('checkbox', { name: '#11 (FB 2)' })
    expect(fb2.checked).toBe(false)
    await user.click(fb2)
    expect(onSetAccountMcp).toHaveBeenCalledWith(11, true)
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: '#20 (Muse 1)' }).disabled).toBe(
      true,
    )
  })

  it('lets AI act on pages per type, off by default and locked while the type is off', async () => {
    const { user, onSetTypePageControl } = await setup()
    const fb = screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Cho AI thao tác trên trang: Facebook',
    })
    const muse = screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Cho AI thao tác trên trang: muse',
    })
    expect([fb.checked, fb.disabled]).toEqual([false, false])
    expect(muse.disabled).toBe(true)
    await user.click(fb)
    expect(onSetTypePageControl).toHaveBeenCalledWith(1, true)
    expect(screen.getAllByText('AI được bấm, gõ, cuộn và tải file lên trang.').length).toBe(2)
  })

  it('keeps notes for AI per type, saved when leaving the box', async () => {
    const { user, onSetTypeAiNotes } = await setup()
    expect(screen.queryByRole('textbox', { name: 'Ghi chú cho AI: muse' })).toBeNull()
    const box = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Ghi chú cho AI: Facebook',
    })
    await user.click(box)
    await user.tab()
    expect(onSetTypeAiNotes).not.toHaveBeenCalled()
    await user.type(box, 'Bấm Messenger để đọc tin.')
    await user.tab()
    expect(onSetTypeAiNotes).toHaveBeenCalledWith(1, 'Bấm Messenger để đọc tin.')
    expect(
      screen.getAllByText(
        'AI đọc ghi chú này khi mở tab: cách làm việc với trang, dấu hiệu đã xong.',
      ).length,
    ).toBe(1)
  })

  it('shows page control as on when the type allows it', async () => {
    await setup([type(2, 'muse', true, true)])
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Cho AI thao tác trên trang: muse' })
        .checked,
    ).toBe(true)
  })

  it('says when there are no types and shows the safety note', async () => {
    await setup([])
    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
    expect(screen.getByText(/không đọc được cookie, tên đăng nhập, mật khẩu/)).toBeTruthy()
  })
})

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { Account, AccountType, McpStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import { McpSettings } from './McpSettings'

const status: McpStatus = {
  enabled: true,
  running: true,
  port: 47821,
  url: 'http://127.0.0.1:47821/mcp',
  token: 'SECRET-TOKEN',
  error: null,
  bridge: { command: 'C:\\Tabby\\Tabby.exe', args: ['--mcp-stdio'] },
}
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
  sortOrder: id,
  mcpEnabled,
  mcpPageControl,
  aiNotes: '',
  updatedAt: '',
})
const account = (id: number, typeId: number, label: string, mcpEnabled = true): Account => ({
  id,
  typeId,
  uid: `u${id}`,
  label,
  username: null,
  notes: '',
  tags: [],
  hasPassword: false,
  hasTotp: false,
  alwaysOn: false,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  sortOrder: id,
  mcpEnabled,
  updatedAt: '',
})

async function setup(s: Partial<McpStatus> = {}) {
  const i18n = await initI18n()
  const props = {
    status: { ...status, ...s },
    types: [type(1, 'Facebook', true), type(2, 'muse', false)],
    accounts: [account(10, 1, 'FB 1'), account(11, 1, 'FB 2', false), account(20, 2, 'Muse 1')],
    onSetEnabled: vi.fn(),
    onSetPort: vi.fn(),
    onRegenerateToken: vi.fn(),
    onSetTypeMcp: vi.fn(),
    onSetTypePageControl: vi.fn(),
    onSetTypeAiNotes: vi.fn(),
    onSetAccountMcp: vi.fn(),
    onCopy: vi.fn(),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <McpSettings {...props} />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

describe('McpSettings', () => {
  it('shows the switch and the running state', async () => {
    const { user, onSetEnabled } = await setup()
    expect(screen.getByRole('heading', { name: 'MCP cho Claude và AI agent' })).toBeTruthy()
    expect(screen.getByText('Đang chạy ở http://127.0.0.1:47821/mcp')).toBeTruthy()
    const toggle = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Bật MCP server' })
    expect(toggle.checked).toBe(true)
    await user.click(toggle)
    expect(onSetEnabled).toHaveBeenCalledWith(false)
  })

  it('shows off and error states', async () => {
    await setup({ enabled: false, running: false })
    expect(screen.getByText('Đang tắt')).toBeTruthy()
  })

  it('shows why the server could not start', async () => {
    await setup({ running: false, error: 'port 47821 is in use' })
    expect(screen.getByText('Không chạy được: port 47821 is in use')).toBeTruthy()
  })

  it('changes the port only to a valid new port', async () => {
    const { user, onSetPort } = await setup()
    const input = screen.getByLabelText('Cổng')
    const save = screen.getByRole<HTMLButtonElement>('button', { name: 'Đổi cổng' })
    expect(save.disabled).toBe(true)
    await user.clear(input)
    await user.type(input, '80')
    expect(save.disabled).toBe(true)
    await user.clear(input)
    await user.type(input, '50000')
    await user.click(save)
    expect(onSetPort).toHaveBeenCalledWith(50000)
  })

  it('hides the token until asked, everywhere, but copies the real one', async () => {
    const { user, onCopy, onRegenerateToken } = await setup()
    expect(document.body.textContent).not.toContain('SECRET-TOKEN')
    await user.click(
      screen.getByRole('button', { name: 'Sao chép: Claude Code (chạy trong terminal)' }),
    )
    expect(onCopy).toHaveBeenCalledWith(
      'claude mcp add --transport http tabby http://127.0.0.1:47821/mcp --header "Authorization: Bearer SECRET-TOKEN"',
    )
    await user.click(
      screen.getByRole('button', {
        name: 'Sao chép: Claude Desktop (thêm vào claude_desktop_config.json)',
      }),
    )
    // Claude Desktop chạy cầu nối có sẵn; cầu nối tự đọc token nên đoạn cấu hình không chứa token.
    expect(String(onCopy.mock.calls[1]![0])).toContain('--mcp-stdio')
    expect(String(onCopy.mock.calls[1]![0])).not.toContain('SECRET-TOKEN')
    await user.click(screen.getByRole('button', { name: 'Hiện mã' }))
    expect(document.body.textContent).toContain('SECRET-TOKEN')
    expect(screen.getByRole('button', { name: 'Ẩn mã' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tạo mã mới' }))
    expect(onRegenerateToken).toHaveBeenCalled()
  })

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
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <McpSettings
          status={status}
          types={[type(2, 'muse', true, true)]}
          accounts={[]}
          onSetEnabled={vi.fn()}
          onSetPort={vi.fn()}
          onRegenerateToken={vi.fn()}
          onSetTypeMcp={vi.fn()}
          onSetTypePageControl={vi.fn()}
          onSetTypeAiNotes={vi.fn()}
          onSetAccountMcp={vi.fn()}
          onCopy={vi.fn()}
        />
      </I18nextProvider>,
    )
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Cho AI thao tác trên trang: muse' })
        .checked,
    ).toBe(true)
  })

  it('says when there are no types and shows the safety note', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <McpSettings
          status={status}
          types={[]}
          accounts={[]}
          onSetEnabled={vi.fn()}
          onSetPort={vi.fn()}
          onRegenerateToken={vi.fn()}
          onSetTypeMcp={vi.fn()}
          onSetTypePageControl={vi.fn()}
          onSetTypeAiNotes={vi.fn()}
          onSetAccountMcp={vi.fn()}
          onCopy={vi.fn()}
        />
      </I18nextProvider>,
    )
    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
    expect(screen.getByText(/không đọc được cookie hay mật khẩu/)).toBeTruthy()
    expect(within(document.body).getByRole('heading', { name: 'Kết nối từ Claude' })).toBeTruthy()
  })
})

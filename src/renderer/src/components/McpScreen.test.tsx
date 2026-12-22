import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountType, McpStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { McpScreen } from './McpScreen'

const on: McpStatus = {
  enabled: true,
  running: true,
  port: 47821,
  url: 'http://127.0.0.1:47821/mcp',
  token: 't2',
  error: null,
  bridge: { command: 'C:\\Tabby\\Tabby.exe', args: ['--mcp-stdio'] },
}
const fb: AccountType = {
  id: 1,
  name: 'Facebook',
  homeUrl: 'https://x/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: 0,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
}

async function setup(types: AccountType[] = [fb]) {
  const i18n = await initI18n()
  const onDataChanged = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <McpScreen types={types} accounts={[]} onDataChanged={onDataChanged} />
    </I18nextProvider>,
  )
  const user = userEvent.setup()
  // user-event cài clipboard giả của nó trong setup(); thay bằng bản theo dõi được.
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  return { onDataChanged, user }
}

const writeText = vi.fn()

describe('McpScreen', () => {
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined)
    window.api = createMockApi({
      setMcpEnabled: vi.fn().mockResolvedValue(on),
      setAccountTypeMcp: vi.fn().mockResolvedValue({ ...fb, mcpEnabled: true }),
      setAccountTypePageControl: vi.fn().mockResolvedValue({ ...fb, mcpPageControl: true }),
      listMcpAudit: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValue([
          {
            id: 1,
            at: '2026-12-18T10:00:00.000Z',
            client: 'x',
            tool: 'list_tabs',
            args: '{}',
            result: 'ok',
          },
        ]),
    })
  })

  it('opens on the settings tab and turns the server on', async () => {
    const { user } = await setup()
    expect(screen.getByText('Đang tải…')).toBeTruthy()
    await screen.findByText('Đang tắt')
    expect(
      screen
        .getByRole('tab', { name: 'Cài đặt MCP cho Claude và AI agent' })
        .getAttribute('aria-selected'),
    ).toBe('true')
    expect(screen.queryByText('Chưa có lệnh nào.')).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: 'Bật MCP server' }))
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(window.api.setMcpEnabled).toHaveBeenCalledWith(true)
    await screen.findByText('Đang chạy ở http://127.0.0.1:47821/mcp')
  })

  it('switches a type and asks App to reload', async () => {
    const { user, onDataChanged } = await setup()
    await screen.findByText('Đang tắt')
    await user.click(screen.getByRole('tab', { name: 'Tài khoản agent được thấy' }))
    await user.click(screen.getByRole('checkbox', { name: 'Facebook' }))
    expect(window.api.setAccountTypeMcp).toHaveBeenCalledWith(1, true)
    await waitFor(() => expect(onDataChanged).toHaveBeenCalled())
  })

  it('lets AI act on pages of a type and asks App to reload', async () => {
    const { user, onDataChanged } = await setup([{ ...fb, mcpEnabled: true }])
    await screen.findByText('Đang tắt')
    await user.click(screen.getByRole('tab', { name: 'Tài khoản agent được thấy' }))
    await user.click(screen.getByRole('checkbox', { name: 'Cho AI thao tác trên trang: Facebook' }))
    expect(window.api.setAccountTypePageControl).toHaveBeenCalledWith(1, true)
    await waitFor(() => expect(onDataChanged).toHaveBeenCalled())
  })

  it('copies the connect command for the chosen agent, inside its block', async () => {
    const { user } = await setup()
    await screen.findByText('Đang tắt')
    await user.click(screen.getByRole('tab', { name: 'GPT (Codex)' }))
    await user.click(screen.getByRole('button', { name: 'Sao chép: GPT (Codex)' }))
    expect(writeText).toHaveBeenCalledWith(
      'codex mcp add tabby -- "C:\\Tabby\\Tabby.exe" --mcp-stdio',
    )
    expect(await screen.findByRole('button', { name: 'Đã sao chép: GPT (Codex)' })).toBeTruthy()
  })

  it('shows and refreshes the log on its own tab', async () => {
    const { user } = await setup()
    await screen.findByText('Đang tắt')
    await user.click(screen.getByRole('tab', { name: 'Nhật ký' }))
    expect(screen.getByRole('tabpanel', { name: 'Nhật ký' })).toBeTruthy()
    await screen.findByText('Chưa có lệnh nào.')
    await user.click(screen.getByRole('button', { name: 'Làm mới' }))
    await screen.findByText('list_tabs')
  })
})

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { McpStatus } from '../../../shared/types'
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
async function setup(s: Partial<McpStatus> = {}) {
  const i18n = await initI18n()
  const props = {
    status: { ...status, ...s },
    onSetEnabled: vi.fn(),
    onSetPort: vi.fn(),
    onRegenerateToken: vi.fn(),
    onCopy: vi.fn<(text: string) => Promise<void>>(() => Promise.resolve()),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <McpSettings {...props} />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

describe('McpSettings', () => {
  it('shows the switch and the running state, and saves the switch at once', async () => {
    const { user, onSetEnabled, onSetPort } = await setup()
    expect(screen.getByText('Đang chạy ở http://127.0.0.1:47821/mcp')).toBeTruthy()
    const toggle = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Bật MCP server' })
    expect(toggle.checked).toBe(true)
    await user.click(toggle)
    expect(onSetEnabled).toHaveBeenCalledWith(false)
    expect(onSetPort).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Lưu' })).toBeNull()
  })

  it('shows off and error states', async () => {
    await setup({ enabled: false, running: false })
    expect(screen.getByText('Đang tắt')).toBeTruthy()
  })

  it('shows why the server could not start', async () => {
    await setup({ running: false, error: 'port 47821 is in use' })
    expect(screen.getByText('Không chạy được: port 47821 is in use')).toBeTruthy()
  })

  it('changes the port only to a valid new port, when leaving the field', async () => {
    const { user, onSetPort } = await setup()
    expect(screen.queryByRole('button', { name: 'Đổi cổng' })).toBeNull()
    const input = screen.getByLabelText('Cổng')
    await user.clear(input)
    await user.type(input, '80')
    await user.tab()
    expect(screen.getByRole('alert').textContent).toBe('Cổng là số từ 1024 đến 65535.')
    expect(onSetPort).not.toHaveBeenCalled()
    await user.clear(input)
    await user.type(input, '50000{Enter}')
    expect(onSetPort).toHaveBeenCalledWith(50000)
    expect(screen.queryByRole('alert')).toBeNull()
    await user.click(input)
    await user.tab()
    expect(onSetPort).toHaveBeenCalledTimes(1)
  })

  it('keeps the token in a collapsed "Nâng cao" section', async () => {
    const { user } = await setup()
    const advanced = screen.getByText('Nâng cao').closest('details')!
    expect(advanced.open).toBe(false)
    expect(advanced.contains(screen.getByText('Mã truy cập'))).toBe(true)
    await user.click(screen.getByText('Nâng cao'))
    expect(advanced.open).toBe(true)
  })

  it('hides the token until asked but copies the real one from its block', async () => {
    const { user, onCopy, onRegenerateToken } = await setup()
    expect(document.body.textContent).not.toContain('SECRET-TOKEN')
    await user.click(screen.getByText('Nâng cao'))
    await user.click(screen.getByRole('button', { name: 'Sao chép: Mã truy cập' }))
    expect(onCopy).toHaveBeenCalledWith('SECRET-TOKEN')
    await user.click(screen.getByRole('button', { name: 'Hiện mã' }))
    expect(document.body.textContent).toContain('SECRET-TOKEN')
    expect(screen.getByRole('button', { name: 'Ẩn mã' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tạo mã mới' }))
    expect(onRegenerateToken).toHaveBeenCalled()
  })

  it('offers only agents with MCP support; every command uses the bridge without the token', async () => {
    const { user, onCopy } = await setup()
    const agents = screen.getByRole('tablist', { name: 'Kết nối từ AI agent' })
    expect(
      within(agents)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Claude Code', 'Claude Desktop', 'GPT (Codex)', 'Grok'])
    await user.click(screen.getByRole('button', { name: 'Sao chép: Claude Code' }))
    expect(onCopy).toHaveBeenLastCalledWith(
      'claude mcp add --scope user tabby -- "C:\\Tabby\\Tabby.exe" --mcp-stdio',
    )
    await user.click(within(agents).getByRole('tab', { name: 'Claude Desktop' }))
    await user.click(screen.getByRole('button', { name: 'Sao chép: Claude Desktop' }))
    expect(String(onCopy.mock.lastCall![0])).toContain('--mcp-stdio')
    await user.click(within(agents).getByRole('tab', { name: 'Grok' }))
    expect(screen.getByRole('figure', { name: 'Grok' }).textContent).toContain('grok mcp add tabby')
    for (const call of onCopy.mock.calls) expect(String(call[0])).not.toContain('SECRET-TOKEN')
    expect(screen.getByText(/bản web không nối được/)).toBeTruthy()
  })

  it('Escape puts the saved port back', async () => {
    const { user, onSetPort } = await setup()
    const input = screen.getByLabelText<HTMLInputElement>('Cổng')
    await user.clear(input)
    await user.type(input, '80{Enter}')
    expect(screen.getByRole('alert')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(input.value).toBe('47821')
    expect(screen.queryByRole('alert')).toBeNull()
    await user.tab()
    expect(onSetPort).not.toHaveBeenCalled()
  })
})

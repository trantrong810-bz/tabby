import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { makeProxy } from '../test-accounts'
import { ProxyDot } from './ProxyDot'
import { ProxyFilterSearch } from './ProxyFilterSearch'
import { ProxyImportDialog } from './ProxyImportDialog'

const PROXIES = [
  makeProxy(1, { name: 'VN-01', status: 'ok' }),
  makeProxy(2, { name: 'US-03', status: 'bad' }),
]

async function show(node: ReactNode) {
  const i18n = await initI18n()
  const view = render(<I18nextProvider i18n={i18n}>{node}</I18nextProvider>)
  return { ...view, user: userEvent.setup() }
}

describe('ProxyDot', () => {
  it.each([
    ['ok', 'Hoạt động'],
    ['bad', 'Không kết nối được'],
    ['unknown', 'Chưa kiểm tra'],
  ] as const)('says the %s status in words too', async (status, words) => {
    await show(<ProxyDot status={status} />)
    const dot = screen.getByRole('img', { name: words })
    expect(dot.className).toBe(`proxy-dot ${status}`)
    expect(dot.title).toBe(words)
  })

  it('is hidden from screen readers where the status is already written', async () => {
    const { container } = await show(<ProxyDot status="bad" decorative />)
    expect(screen.queryByRole('img')).toBeNull()
    const dot = container.querySelector('.proxy-dot.bad')!
    expect(dot.getAttribute('aria-hidden')).toBe('true')
    expect(dot.hasAttribute('title')).toBe(false)
  })

  it('comes right before the name on the picked filter chips', async () => {
    await show(<ProxyFilterSearch proxies={PROXIES} selected={new Set([2])} onToggle={vi.fn()} />)
    const chip = screen.getByText('US-03', { selector: 'li' })
    expect(chip.firstElementChild).toBe(within(chip).getByRole('img'))
    expect(chip.firstElementChild!.className).toBe('proxy-dot bad')
    expect(chip.firstElementChild!.nextSibling!.textContent).toBe('US-03')
  })

  it('comes before the existing proxy on the duplicate question', async () => {
    window.api = createMockApi({
      previewProxyImport: vi.fn().mockResolvedValue({
        token: '00000000-0000-0000-0000-000000000000',
        rows: [
          { line: 1, text: 'a', status: 'duplicate', existing: { id: 2, name: 'US-03' } },
          { line: 2, text: 'b', status: 'duplicate', existing: { id: null, name: 'US-03' } },
        ],
      }),
    })
    const { user } = await show(
      <ProxyImportDialog proxies={PROXIES} mode="paste" onClose={vi.fn()} />,
    )
    await user.type(screen.getByRole('textbox'), 'a')
    await user.click(screen.getByRole('button', { name: 'Nhập' }))
    const name = await screen.findByText('US-03', { selector: 'dd' })
    expect(name.firstElementChild!.className).toBe('proxy-dot bad')
    await user.click(screen.getByRole('button', { name: 'Bỏ qua' }))
    const earlier = await screen.findByText(/dòng trước/, { selector: 'dd' })
    expect(earlier.querySelector('.proxy-dot')).toBeNull()
  })
})

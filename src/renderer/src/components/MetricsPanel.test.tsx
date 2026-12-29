import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { MetricsSample } from '../../../shared/types'
import { initI18n } from '../i18n'
import { MetricsPanel } from './MetricsPanel'

const sample: MetricsSample = {
  time: '2026-12-18T10:00:00.000Z',
  tabCount: 2,
  tabs: [
    { accountId: 1, label: 'Nhỏ', pid: 5, memoryKB: 102_400 },
    { accountId: 2, label: 'Lớn', pid: 6, memoryKB: 153_600 },
  ],
  appMemoryKB: 512_000,
  freeSystemKB: 1_048_576,
  totalSystemKB: 8_388_608,
  ramCapKB: 4_194_304,
  rotating: false,
}

async function setup(s: MetricsSample | null = sample) {
  const i18n = await initI18n()
  const onOpenTestTabs = vi.fn().mockResolvedValue(3)
  const onExport = vi.fn().mockResolvedValue('C:\\Users\\x\\ram.csv')
  render(
    <I18nextProvider i18n={i18n}>
      <MetricsPanel sample={s} onOpenTestTabs={onOpenTestTabs} onExport={onExport} />
    </I18nextProvider>,
  )
  return { onOpenTestTabs, onExport, user: userEvent.setup() }
}

const valueOf = (label: string) => screen.getByText(label).nextElementSibling?.textContent

describe('MetricsPanel', () => {
  it('shows a waiting message before the first sample', async () => {
    await setup(null)
    expect(screen.getByRole('heading', { name: 'Đo RAM' })).toBeTruthy()
    expect(screen.getByText('Đang đo…')).toBeTruthy()
  })

  it('shows totals and a per-tab table sorted by RAM', async () => {
    await setup()
    expect(valueOf('RAM của app')).toBe('500 MB')
    expect(valueOf('RAM trống của máy')).toBe('1.024 MB')
    expect(valueOf('Số tab đang mở')).toBe('2')
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual(['Lớn150 MB', 'Nhỏ100 MB'])
  })

  it('says when no tab is open', async () => {
    await setup({ ...sample, tabCount: 0, tabs: [] })
    expect(screen.getByText('Chưa có tab nào đang mở.')).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('opens N test tabs and reports how many were opened', async () => {
    const { onOpenTestTabs, user } = await setup()
    const input = screen.getByLabelText<HTMLInputElement>('Số tab thử (1–60)')
    expect(input.value).toBe('10')
    await user.clear(input)
    await user.type(input, '15')
    await user.click(screen.getByRole('button', { name: 'Mở 15 tab thử' }))
    expect(onOpenTestTabs).toHaveBeenCalledWith(15)
    expect(await screen.findByText('Đã mở thêm 3 tab.')).toBeTruthy()
  })

  it('disables the button for counts outside 1..60', async () => {
    const { user } = await setup()
    const input = screen.getByLabelText('Số tab thử (1–60)')
    await user.clear(input)
    await user.type(input, '61')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /tab thử/ }).disabled).toBe(true)
  })

  it('exports CSV and shows where it was saved', async () => {
    const { onExport, user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Xuất CSV' }))
    expect(onExport).toHaveBeenCalled()
    expect(await screen.findByText('Đã lưu: C:\\Users\\x\\ram.csv')).toBeTruthy()
  })

  it('shows the RAM limit, tabs by state and when rotation is on', async () => {
    const i18n = await initI18n()
    const tab = (id: number, status: 'active' | 'running' | 'sleeping' | 'unloaded') => ({
      id,
      status,
      url: '',
      title: '',
      loading: false,
      canGoBack: false,
      canGoForward: false,
      pages: [],
      activePageId: 0,
      slot: 1,
      blank: null,
      pageSaves: {},
      zoom: 1,
    })
    render(
      <I18nextProvider i18n={i18n}>
        <MetricsPanel
          sample={{ ...sample, rotating: true }}
          tabs={[tab(1, 'active'), tab(2, 'running'), tab(3, 'sleeping'), tab(4, 'unloaded')]}
          onOpenTestTabs={vi.fn()}
          onExport={vi.fn()}
        />
      </I18nextProvider>,
    )
    expect(valueOf('Trần RAM')).toMatch(/4[.,]?096/)
    expect(valueOf('Đang chạy')).toBe('2')
    expect(valueOf('Đang ngủ')).toBe('1')
    expect(valueOf('Đã đóng, giữ đăng nhập')).toBe('1')
    expect(screen.getByRole('status').textContent).toMatch(/Đang luân phiên/)
  })
})

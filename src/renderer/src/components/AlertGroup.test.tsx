import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AlertItem, AlertsPage } from '../../../shared/alerts'
import { alertSentence } from '../alert-text'
import { useAlerts } from '../hooks/useAlerts'
import { initI18n } from '../i18n'
import { AlertGroup } from './AlertGroup'

const now = new Date(2026, 11, 25, 9, 0)
const item = (patch: Partial<AlertItem> = {}): AlertItem => ({
  kind: 'proxyDown',
  targetId: 2,
  name: 'HN-02',
  typeName: null,
  since: new Date(now.getTime() - 5 * 60_000).toISOString(),
  accounts: 4,
  expiresOn: null,
  ...patch,
})
const out = (id: number, name = ''): AlertItem =>
  item({ kind: 'signedOut', targetId: id, name, typeName: 'Facebook', accounts: 0 })

async function setup(items: AlertItem[], lang: 'vi' | 'en' = 'vi') {
  const i18n = await initI18n()
  await i18n.changeLanguage(lang)
  const props = { onOpen: vi.fn(), onDismiss: vi.fn(), onMenuClosed: vi.fn() }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <AlertGroup items={items} now={now} {...props} />
    </I18nextProvider>,
  )
  return { ...props, view, user: userEvent.setup() }
}
const text = async (patch: Partial<AlertItem>, lang: 'vi' | 'en' = 'vi') => {
  const i18n = await initI18n()
  await i18n.changeLanguage(lang)
  return alertSentence(i18n.t, item(patch), now)
}
const plain = async (patch: Partial<AlertItem>, lang: 'vi' | 'en' = 'vi') =>
  (await text(patch, lang)).map((p) => p.text).join('')

afterEach(async () => {
  await (await initI18n()).changeLanguage('vi')
})

describe('alertSentence', () => {
  it('puts the name in bold, exactly as typed', async () => {
    expect(await text({ name: '{{x}} $t(a) <b>' })).toEqual([
      { text: 'Proxy ', bold: false },
      { text: '{{x}} $t(a) <b>', bold: true },
      { text: ' bị lỗi, 4 tài khoản đang bị chặn', bold: false },
    ])
  })
  it('keeps the type name apart from the account, so that it gets its icon', async () => {
    const parts = await text({ kind: 'signedOut', targetId: 5, name: 'An', typeName: 'Facebook' })
    expect(parts.filter((p) => p.bold)).toEqual([
      { text: 'Facebook', bold: true, type: true },
      { text: ' #5 (An)', bold: true },
    ])
  })
  it('covers every kind in both languages', async () => {
    expect(await plain({ accounts: 0 })).toBe('Proxy HN-02 bị lỗi')
    expect(await plain({ accounts: 1 }, 'en')).toBe('Proxy HN-02 is down, 1 account is blocked')
    const e = { kind: 'proxyExpiry' as const }
    expect(await plain({ ...e, expiresOn: '2026-12-28' })).toBe('Proxy HN-02 còn 3 ngày hết hạn')
    expect(await plain({ ...e, expiresOn: '2026-12-26' })).toBe('Proxy HN-02 hết hạn ngày mai')
    expect(await plain({ ...e, expiresOn: '2026-12-25' })).toBe('Proxy HN-02 hết hạn hôm nay')
    expect(await plain({ ...e, expiresOn: '2026-12-20' })).toBe('Proxy HN-02 đã hết hạn')
    expect(await plain({ ...e, expiresOn: '2026-12-20' }, 'en')).toBe('Proxy HN-02 has expired')
    const o = { kind: 'signedOut' as const, targetId: 12, accounts: 0 }
    expect(await plain({ ...o, name: 'Shop giày', typeName: 'Facebook' })).toBe(
      'Facebook #12 (Shop giày) đã bị đăng xuất',
    )
    expect(await plain({ ...o, name: '', typeName: null }, 'en')).toBe('#12 was signed out')
  })
})

describe('AlertGroup', () => {
  it('is a group named "Cần xử lý" whose rows open the target', async () => {
    const { onOpen, user } = await setup([item(), out(12, 'Shop giày')])
    const group = screen.getByRole('group', { name: 'Cần xử lý' })
    const rows = within(group).getAllByRole('button')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.className).toBe('noti-row noti-alert')
    expect(rows[0]!.textContent).toContain('5 phút trước')
    expect(rows[0]!.querySelector('strong')?.textContent).toBe('HN-02')
    expect(rows[0]!.querySelector('.noti-icon svg')).not.toBeNull()
    await user.click(rows[1]!)
    expect(onOpen).toHaveBeenCalledWith(out(12, 'Shop giày'))
  })

  it('marks a proxy that has not expired yet as a warning, not an error', async () => {
    await setup([
      item({ kind: 'proxyExpiry', targetId: 3, expiresOn: '2026-12-27' }),
      item({ kind: 'proxyExpiry', targetId: 4, expiresOn: '2026-12-24' }),
    ])
    const rows = screen.getAllByRole('button')
    expect(rows[0]!.className).toBe('noti-row noti-alert noti-alert-warning')
    expect(rows[1]!.className).toBe('noti-row noti-alert')
  })

  it('renders nothing without alerts', async () => {
    const { view } = await setup([])
    expect(view.container.innerHTML).toBe('')
  })

  it('shows five, then the rest on request', async () => {
    const { user } = await setup([1, 2, 3, 4, 5, 6, 7].map((id) => out(id)))
    expect(document.querySelectorAll('.noti-alert')).toHaveLength(5)
    await user.click(screen.getByRole('button', { name: 'Hiện thêm 2 cảnh báo' }))
    expect(document.querySelectorAll('.noti-alert')).toHaveLength(7)
    expect(screen.queryByRole('button', { name: /Hiện thêm/ })).toBeNull()
  })

  it('right click offers to remove the alert', async () => {
    const { onDismiss, onMenuClosed, user } = await setup([item()])
    fireEvent.contextMenu(screen.getByRole('button'), { clientX: 10, clientY: 10 })
    await user.click(screen.getByRole('menuitem', { name: 'Gỡ cảnh báo này' }))
    expect(onDismiss).toHaveBeenCalledWith(item())
    expect(onMenuClosed).toHaveBeenCalled()
  })
})

describe('useAlerts', () => {
  it('loads, then loads again when main says so', async () => {
    const pages: AlertsPage[] = [
      { items: [], unseen: 0 },
      { items: [item()], unseen: 1 },
    ]
    let changed: () => void = () => undefined
    const unsubscribe = vi.fn()
    window.api = {
      getAlerts: vi.fn(() => Promise.resolve(pages.shift()!)),
      onAlertsChanged: (listener: () => void) => {
        changed = listener
        return unsubscribe
      },
    } as unknown as typeof window.api
    function Probe() {
      const page = useAlerts()
      return <p>{page === null ? 'loading' : `${page.items.length}/${page.unseen}`}</p>
    }
    const view = render(<Probe />)
    expect(screen.getByText('loading')).toBeTruthy()
    expect(await screen.findByText('0/0')).toBeTruthy()
    act(() => changed())
    expect(await screen.findByText('1/1')).toBeTruthy()
    view.unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })
})

it('shows the icon of the type before its name', async () => {
  const { view } = await setup([out(5, 'An')])
  expect(view.container.querySelector('.noti-text .type-text .type-icon')).toBeTruthy()
})

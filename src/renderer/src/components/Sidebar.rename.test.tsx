import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TabState } from '../../../shared/types'
import { openBrowsers } from '../browser-list'
import { initI18n } from '../i18n'
import { makeAccount, makeTab } from '../test-accounts'
import { Sidebar } from './Sidebar'

afterEach(() => {
  document.body.innerHTML = ''
})

const accounts = [
  makeAccount(1, { nickname: 'Shop A', username: null }),
  makeAccount(2, { nickname: 'Shop B', username: null }),
]
const type = {
  ...{ id: accounts[0]!.typeId, name: 'Facebook', homeUrl: 'https://fb.vn/', color: null },
  ...{ icon: null, autoIcon: null, iconBg: null, sortOrder: 0, mcpEnabled: true },
  ...{ mcpPageControl: true, aiNotes: '', identityCookie: '', updatedAt: '' },
}
const blank: TabState = { ...makeTab(-1), slot: 3, blank: { typeId: null, proxyId: null } }

async function setup(slots: [number, number], browserNames: Record<number, string> = {}) {
  const i18n = await initI18n()
  const tabs = [{ ...makeTab(1), slot: slots[0] }, { ...makeTab(2), slot: slots[1] }, blank]
  const onRenameBrowser = vi.fn().mockResolvedValue(undefined)
  const ui = (filter = '') => (
    <I18nextProvider i18n={i18n}>
      <Sidebar
        types={[type]}
        accounts={accounts}
        selectedAccountId={null}
        slotFor={(id) => tabs.find((tab) => tab.id === id)?.slot ?? null}
        onCloseBrowsers={vi.fn()}
        onSetAlwaysOn={vi.fn()}
        onManageAccounts={vi.fn()}
        onSelectAccount={vi.fn()}
        onOpenBlank={vi.fn()}
        blanks={[blank]}
        browsers={openBrowsers({
          tabs,
          activeId: null,
          pageOrder: tabs.flatMap((tab) => tab.pages.map((p) => p.id)),
          browserNames,
        })}
        filter={filter}
        onFilterChange={vi.fn()}
        onRenameBrowser={onRenameBrowser}
      />
    </I18nextProvider>
  )
  const view = render(ui())
  return { onRenameBrowser, refilter: (text: string) => view.rerender(ui(text)) }
}
const labels = () =>
  [...document.querySelectorAll('.account-label')].map((el) => el.firstChild!.textContent)
const rename = async (index: number) => {
  fireEvent.contextMenu(document.querySelectorAll('.account-item')[index]!)
  await userEvent.click(screen.getByRole('menuitem', { name: 'Đặt tên trình duyệt' }))
}

describe('Sidebar browser names', () => {
  it('shows the given name, or the account when there is none', async () => {
    await setup([1, 2], { 2: 'Bán hàng', 3: 'Nháp' })
    expect(labels()).toEqual(['#1 (Shop A)', 'Bán hàng', 'Nháp'])
    expect(screen.getByRole('button', { name: /Bán hàng\s*\(#2 \(Shop B\)\)/ }).title).toBe(
      'Bán hàng · Facebook: #2 (Shop B)',
    )
  })

  it('renames in place: Enter saves, Escape gives up, empty goes back to the default', async () => {
    const { onRenameBrowser } = await setup([1, 2], { 2: 'Bán hàng' })
    await rename(0)
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Tên trình duyệt số 1' })
    expect([input.value, input.placeholder]).toEqual(['', '#1 (Shop A)'])
    await userEvent.type(input, '  Chăm  khách {Enter}')
    expect(onRenameBrowser).toHaveBeenLastCalledWith(1, 'Chăm khách')
    expect(document.activeElement?.className).toContain('nav-row')

    await rename(1)
    await userEvent.keyboard('khác{Escape}')
    expect(screen.queryByRole('textbox', { name: /Tên trình duyệt/ })).toBeNull()
    expect(onRenameBrowser).toHaveBeenCalledTimes(1)

    await userEvent.keyboard('{F2}')
    await userEvent.clear(screen.getByRole('textbox', { name: 'Tên trình duyệt số 2' }))
    await userEvent.keyboard('{Enter}')
    expect(onRenameBrowser).toHaveBeenLastCalledWith(2, '')
  })

  it('names a shared browser on its own row, not on the accounts inside', async () => {
    const { onRenameBrowser } = await setup([1, 1], { 1: 'Bán hàng' })
    expect(labels()).toEqual(['Bán hàng', '#1 (Shop A)', '#2 (Shop B)', 'Trống'])
    fireEvent.contextMenu(document.querySelectorAll('.account-item')[1]!)
    expect(screen.queryByRole('menuitem', { name: 'Đặt tên trình duyệt' })).toBeNull()
    await rename(0)
    await userEvent.keyboard('Mới{Enter}')
    expect(onRenameBrowser).toHaveBeenLastCalledWith(1, 'Mới')
  })

  it('names a blank browser, and finds browsers by name', async () => {
    const { onRenameBrowser, refilter } = await setup([1, 2], { 2: 'Bán hàng', 3: 'Bán lẻ' })
    refilter('ban')
    expect(labels()).toEqual(['Bán hàng', 'Bán lẻ'])
    await rename(1)
    await userEvent.keyboard('Nháp{Enter}')
    expect(onRenameBrowser).toHaveBeenLastCalledWith(-1, 'Nháp')
  })
})

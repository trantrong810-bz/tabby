import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeType } from '../test-accounts'
import { McpScope } from './McpScope'

const FB = makeType(1, { name: 'Facebook', mcpEnabled: true })
const MUSE = makeType(2, { name: 'muse', aiNotes: 'Chờ thẻ video.' })

async function setup(types: AccountType[] = [FB, MUSE]) {
  const i18n = await initI18n()
  const props = {
    types,
    onSetTypeMcp: vi.fn(),
    onSetTypePageControl: vi.fn(),
    onSetTypeAiNotes: vi.fn(),
  }
  const ui = (list: AccountType[]) => (
    <I18nextProvider i18n={i18n}>
      <McpScope {...props} types={list} />
    </I18nextProvider>
  )
  const { rerender } = render(ui(types))
  return {
    ...props,
    user: userEvent.setup(),
    reload: (list: AccountType[]) => rerender(ui(list)),
  }
}
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })

describe('McpScope', () => {
  it('lists one row per type, numbered, without single accounts', async () => {
    await setup()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'STT',
      'Loại tài khoản',
      'Agent được thấy',
      'Thao tác trên trang',
      'Ghi chú cho AI',
    ])
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows.length).toBe(2)
    expect(within(rows[0]!).getAllByRole('cell')[0]!.textContent).toBe('1')
    expect(within(rows[1]!).getAllByRole('cell')[0]!.textContent).toBe('2')
    expect(within(rows[1]!).getByText('muse')).toBeTruthy()
    expect(screen.getAllByRole('checkbox').length).toBe(4)
  })

  it('switches what agents see per type', async () => {
    const { user, onSetTypeMcp } = await setup()
    expect([
      box('Agent được thấy: Facebook').checked,
      box('Agent được thấy: muse').checked,
    ]).toEqual([true, false])
    await user.click(box('Agent được thấy: muse'))
    expect(onSetTypeMcp).toHaveBeenCalledWith(2, true)
  })

  it('lets AI act on pages per type, locked while the type is off', async () => {
    const { user, onSetTypePageControl } = await setup()
    expect(box('Thao tác trên trang: muse').disabled).toBe(true)
    expect(box('Thao tác trên trang: Facebook').checked).toBe(false)
    await user.click(box('Thao tác trên trang: Facebook'))
    expect(onSetTypePageControl).toHaveBeenCalledWith(1, true)
  })

  it('opens the notes of one type under its row and saves when leaving the box', async () => {
    const { user, onSetTypeAiNotes } = await setup([FB, { ...MUSE, mcpEnabled: true }])
    expect(screen.queryByRole('textbox')).toBeNull()
    const fb = screen.getByRole('button', { name: 'Ghi chú cho AI: Facebook' })
    const muse = screen.getByRole('button', { name: 'Ghi chú cho AI: muse' })
    expect([fb.textContent, muse.textContent]).toEqual(['Thêm ghi chú', 'Chờ thẻ video.'])
    expect(fb.getAttribute('aria-expanded')).toBe('false')
    await user.click(fb)
    expect(fb.getAttribute('aria-expanded')).toBe('true')
    const text = screen.getByRole('textbox', { name: 'Ghi chú cho AI: Facebook' })
    expect(document.activeElement).toBe(text)
    await user.tab()
    expect(onSetTypeAiNotes).not.toHaveBeenCalled()
    await user.type(text, 'Bấm Messenger.')
    await user.click(muse)
    expect(onSetTypeAiNotes).toHaveBeenCalledWith(1, 'Bấm Messenger.')
    expect(screen.getAllByRole('textbox').length).toBe(1)
    expect(screen.getByRole('textbox', { name: 'Ghi chú cho AI: muse' })).toBeTruthy()
    await user.click(muse)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('Escape puts the saved notes back', async () => {
    const { user, onSetTypeAiNotes } = await setup([{ ...MUSE, mcpEnabled: true }])
    await user.click(screen.getByRole('button', { name: 'Ghi chú cho AI: muse' }))
    const text = screen.getByRole<HTMLTextAreaElement>('textbox')
    await user.type(text, ' Thêm{Escape}')
    expect(text.value).toBe('Chờ thẻ video.')
    await user.tab()
    expect(onSetTypeAiNotes).not.toHaveBeenCalled()
  })

  it('does not pull the cursor back after the saved notes come back from the app', async () => {
    const { user, reload } = await setup([FB])
    await user.click(screen.getByRole('button', { name: 'Ghi chú cho AI: Facebook' }))
    await user.type(screen.getByRole('textbox'), 'Mới')
    await user.click(box('Agent được thấy: Facebook'))
    reload([{ ...FB, aiNotes: 'Mới' }])
    expect(document.activeElement).toBe(box('Agent được thấy: Facebook'))
  })

  it('locks the notes while the type is off', async () => {
    await setup()
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Ghi chú cho AI: muse' }).disabled,
    ).toBe(true)
  })

  it('says when there are no types and shows the safety note', async () => {
    await setup([])
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
    expect(screen.getByText(/không đọc được cookie, tên đăng nhập, mật khẩu/)).toBeTruthy()
  })
})

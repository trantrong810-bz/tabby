import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { IconPicker, type IconPickerProps } from './IconPicker'

async function renderPicker(props: Partial<IconPickerProps> = {}) {
  const i18n = await initI18n()
  const all: IconPickerProps = {
    name: 'Shop',
    value: null,
    autoIcon: null,
    onPickLucide: vi.fn(),
    onUpload: vi.fn(),
    onReset: vi.fn(),
    ...props,
  }
  render(
    <I18nextProvider i18n={i18n}>
      <IconPicker {...all} />
    </I18nextProvider>,
  )
  return all
}

describe('IconPicker', () => {
  it('shows a group labelled "Icon", a search box with a hint, and upload help', async () => {
    await renderPicker()
    expect(screen.getByRole('group', { name: 'Icon' })).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: 'Tìm icon' })).toBeTruthy()
    expect(screen.getByText(/thư viện Lucide/)).toBeTruthy()
    expect(screen.getByText('PNG, JPG hoặc ICO, tối đa 512 KB.')).toBeTruthy()
    expect(screen.getByText(/Đang dùng icon tự động/)).toBeTruthy()
  })

  it('searches Lucide by name and picks an icon', async () => {
    const user = userEvent.setup()
    const all = await renderPicker()
    await user.type(screen.getByRole('searchbox', { name: 'Tìm icon' }), 'shopping cart')
    const pick = await screen.findByRole('button', { name: 'shopping-cart' })
    await user.click(pick)
    expect(all.onPickLucide).toHaveBeenCalledWith('lucide:shopping-cart')
  })

  it('shows at most 60 results and says when nothing matches', async () => {
    const user = userEvent.setup()
    await renderPicker()
    const box = screen.getByRole('searchbox', { name: 'Tìm icon' })
    await user.type(box, 'a')
    await screen.findAllByRole('button', { pressed: false })
    const results = screen.getAllByRole('button', { pressed: false })
    expect(results.length).toBeLessThanOrEqual(60)
    await user.clear(box)
    await user.type(box, 'zzqqxx')
    expect(await screen.findByText('Không tìm thấy icon nào.')).toBeTruthy()
  })

  it('marks the current Lucide icon as pressed', async () => {
    const user = userEvent.setup()
    await renderPicker({ value: 'lucide:mail' })
    await user.type(screen.getByRole('searchbox', { name: 'Tìm icon' }), 'mail')
    const current = await screen.findByRole('button', { name: 'mail' })
    expect(current.getAttribute('aria-pressed')).toBe('true')
  })

  it('uploads an image and resets to the automatic icon', async () => {
    const user = userEvent.setup()
    const all = await renderPicker({ value: 'lucide:mail' })
    await user.click(screen.getByRole('button', { name: 'Tải ảnh lên…' }))
    expect(all.onUpload).toHaveBeenCalledOnce()
    await user.click(screen.getByRole('button', { name: 'Dùng icon tự động' }))
    expect(all.onReset).toHaveBeenCalledOnce()
  })

  it('cannot reset when already automatic, and disables actions while busy', async () => {
    await renderPicker({ value: null, busy: true })
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Dùng icon tự động' }).disabled,
    ).toBe(true)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Tải ảnh lên…' }).disabled).toBe(
      true,
    )
  })
})

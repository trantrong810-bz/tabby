import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountColumnKey } from '../../../shared/types'
import { initI18n } from '../i18n'
import { ColumnPicker } from './ColumnPicker'

async function setup(columns: AccountColumnKey[]) {
  const i18n = await initI18n()
  const onChange = vi.fn()
  const onReset = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <ColumnPicker columns={columns} onChange={onChange} onReset={onReset} />
    </I18nextProvider>,
  )
  return { onChange, onReset, user: userEvent.setup() }
}

describe('ColumnPicker', () => {
  it('hides a column', async () => {
    const { user, onChange } = await setup(['id', 'tags', 'label'])
    await user.click(screen.getByRole('checkbox', { name: 'Nhãn' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'label'])
  })
  it('shows a hidden column at the end', async () => {
    const { user, onChange } = await setup(['id'])
    await user.click(screen.getByRole('checkbox', { name: 'RAM' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'memory'])
  })
  it('keeps the last shown column', async () => {
    await setup(['id'])
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'ID' }).disabled).toBe(true)
  })
  it('moves a column up and resets', async () => {
    const { user, onChange, onReset } = await setup(['id', 'label'])
    await user.click(screen.getByRole('button', { name: 'Đưa Tên lên' }))
    expect(onChange).toHaveBeenCalledWith(['label', 'id'])
    await user.click(screen.getByRole('button', { name: 'Mặc định' }))
    expect(onReset).toHaveBeenCalled()
  })
})

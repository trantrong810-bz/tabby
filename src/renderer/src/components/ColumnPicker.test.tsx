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
    const { user, onChange } = await setup(['id', 'tags', 'nickname'])
    await user.click(screen.getByRole('checkbox', { name: 'Nhãn' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'nickname'])
  })
  it('shows a hidden column at the end', async () => {
    const { user, onChange } = await setup(['id'])
    await user.click(screen.getByRole('checkbox', { name: 'RAM' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'memory'])
  })
  it('keeps the ID column shown, first and fixed', async () => {
    await setup(['id', 'nickname', 'type'])
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'ID' }).disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Đưa ID lên' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Đưa ID xuống' })).toBeNull()
    // Cột đầu sau ID không lên được nữa: ID luôn đứng đầu.
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Đưa Tên gợi nhớ lên' }).disabled,
    ).toBe(true)
  })
  it('moves a column up below the ID column and resets', async () => {
    const { user, onChange, onReset } = await setup(['id', 'nickname', 'type'])
    await user.click(screen.getByRole('button', { name: 'Đưa Loại lên' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'type', 'nickname'])
    await user.click(screen.getByRole('button', { name: 'Mặc định' }))
    expect(onReset).toHaveBeenCalled()
  })
  it('puts the ID column back first when an old saved order lacks it', async () => {
    const { user, onChange } = await setup(['nickname', 'type'])
    await user.click(screen.getByRole('checkbox', { name: 'Nhãn' }))
    expect(onChange).toHaveBeenCalledWith(['id', 'nickname', 'type', 'tags'])
  })
})

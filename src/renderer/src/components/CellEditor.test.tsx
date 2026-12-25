import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CellEditor } from './CellEditor'

describe('CellEditor with icons', () => {
  it('saves the picked option of an icon list', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    const onEnd = vi.fn()
    render(
      <CellEditor
        kind="select"
        label="Proxy: #1"
        value=""
        options={[
          { value: '', label: 'Không', icon: <i /> },
          { value: '3', label: 'VN-01', icon: <i className="proxy-dot ok" /> },
        ]}
        onSave={onSave}
        errorText={() => 'lỗi'}
        onEnd={onEnd}
      />,
    )
    const select = screen.getByRole('combobox', { name: 'Proxy: #1' })
    expect(select.className).toBe('input icon-select')
    expect(document.activeElement).toBe(select)
    const option = within(select).getByRole('option', { name: 'VN-01' })
    expect(option.querySelector('.proxy-dot.ok')).not.toBeNull()
    // Mở danh sách: con trỏ chuyển vào lựa chọn, ô vẫn mở.
    fireEvent.blur(select, { relatedTarget: option })
    expect(onEnd).not.toHaveBeenCalled()
    await userEvent.selectOptions(select, option)
    expect(onSave).toHaveBeenCalledWith('3')
    expect(onEnd).toHaveBeenCalledWith(0, true)
  })

  it('keeps the plain select without icons', () => {
    render(
      <CellEditor
        kind="select"
        label="Giao thức"
        value="http"
        options={[{ value: 'http', label: 'HTTP' }]}
        onSave={vi.fn()}
        errorText={() => 'lỗi'}
        onEnd={vi.fn()}
      />,
    )
    expect(screen.getByRole('combobox').className).toBe('input')
  })
})

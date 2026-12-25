import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { ProxyServer } from '../../../shared/types'
import { initI18n } from '../i18n'
import {
  proxyCellError,
  proxyCellText,
  proxyInputWith,
  isEditableProxyColumn,
} from '../proxy-cells'
import { CellEditor } from './CellEditor'
import { ProxyDialog } from './ProxyDialog'

const proxy: ProxyServer = {
  id: 3,
  name: 'HN-02',
  protocol: 'http',
  host: 'proxy.vn',
  port: 8080,
  username: '',
  hasPassword: false,
  notes: '',
  status: 'ok',
  exitIp: null,
  latencyMs: null,
  checkedAt: null,
  expiresOn: '2027-01-31',
  accountCount: 0,
  updatedAt: '2026-12-25T00:00:00.000Z',
}

async function setup(edit?: ProxyServer) {
  const i18n = await initI18n()
  const api = {
    createProxy: vi.fn(() => Promise.resolve(proxy)),
    updateProxy: vi.fn(() => Promise.resolve(proxy)),
  }
  window.api = api as unknown as typeof window.api
  const onSaved = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <ProxyDialog {...(edit ? { proxy: edit } : {})} onClose={vi.fn()} onSaved={onSaved} />
    </I18nextProvider>,
  )
  const date = screen.getByLabelText<HTMLInputElement>(/Ngày hết hạn/)
  return { ...api, onSaved, date, user: userEvent.setup() }
}

describe('ProxyDialog expiry date', () => {
  it('sends the chosen date with a new proxy', async () => {
    const { createProxy, onSaved, date, user } = await setup()
    expect(date.type).toBe('date')
    expect(date.getAttribute('aria-describedby')).toBe(
      screen.getByText(/Tabby báo trước 3 ngày/).getAttribute('id'),
    )
    await user.type(screen.getByLabelText('Host'), 'proxy.vn')
    await user.type(screen.getByLabelText('Cổng'), '8080')
    fireEvent.change(date, { target: { value: '2027-02-28' } })
    await user.click(screen.getByRole('button', { name: 'Thêm' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(createProxy).toHaveBeenCalledWith(expect.objectContaining({ expiresOn: '2027-02-28' }))
  })

  it('shows the saved date and clears it', async () => {
    const { updateProxy, onSaved, date, user } = await setup(proxy)
    expect(date.value).toBe('2027-01-31')
    fireEvent.change(date, { target: { value: '' } })
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(updateProxy).toHaveBeenCalledWith(3, expect.objectContaining({ expiresOn: null }))
  })

  it('says so under the field when the year is out of range', async () => {
    const { updateProxy, date, user } = await setup(proxy)
    fireEvent.change(date, { target: { value: '0027-02-01' } })
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    const error = await screen.findByText('Chọn một ngày có thật, năm 2000 đến 2100.')
    expect(date.getAttribute('aria-invalid')).toBe('true')
    expect(date.getAttribute('aria-describedby')).toBe(error.getAttribute('id'))
    expect(updateProxy).not.toHaveBeenCalled()
  })
})

describe('expiry cell', () => {
  it('is editable, keeps the other fields and can be emptied', () => {
    expect(isEditableProxyColumn('expiresOn')).toBe(true)
    expect(proxyCellText(proxy, 'expiresOn')).toBe('2027-01-31')
    expect(proxyCellText({ ...proxy, expiresOn: null }, 'expiresOn')).toBe('')
    expect(proxyInputWith(proxy, 'expiresOn', '')).toMatchObject({ expiresOn: null, name: 'HN-02' })
    expect(proxyInputWith(proxy, 'expiresOn', '2027-03-01').expiresOn).toBe('2027-03-01')
    expect(proxyInputWith(proxy, 'name', 'X').expiresOn).toBeUndefined()
    expect(proxyCellError(proxy, 'expiresOn', '0027-02-01')).toBe('proxies.form.errors.expiresOn')
    expect(proxyCellError(proxy, 'expiresOn', '')).toBeNull()
  })

  it('CellEditor kind "date" edits with a date field and saves on Enter', async () => {
    const onSave = vi.fn(() => Promise.resolve())
    render(
      <CellEditor
        kind="date"
        label="Hết hạn: HN-02"
        value="2027-01-31"
        onSave={onSave}
        errorText={() => 'x'}
        onEnd={vi.fn()}
      />,
    )
    const field = screen.getByLabelText<HTMLInputElement>('Hết hạn: HN-02')
    expect(field.type).toBe('date')
    fireEvent.change(field, { target: { value: '2027-02-28' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    await waitFor(() => expect(onSave).toHaveBeenCalledWith('2027-02-28'))
  })
})

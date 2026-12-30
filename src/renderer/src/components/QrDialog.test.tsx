import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../../shared/ipc-contract'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { QrDialog } from './QrDialog'

const QR = { url: 'https://a.vn/tin?x=1', image: 'data:image/png;base64,AAAA' }

async function setup(api: Partial<AppApi> = {}) {
  window.api = createMockApi({
    copyQrCode: vi.fn().mockResolvedValue(undefined),
    saveQrCode: vi.fn().mockResolvedValue(undefined),
    ...api,
  })
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={await initI18n()}>
      <QrDialog qr={QR} onClose={onClose} />
    </I18nextProvider>,
  )
  return { onClose, user: userEvent.setup() }
}

describe('QrDialog', () => {
  it('shows the code and the address it holds', async () => {
    await setup()
    expect(screen.getByRole('dialog', { name: 'Mã QR của trang' })).toBeTruthy()
    expect(screen.getByRole<HTMLImageElement>('img', { name: 'Mã QR' }).src).toBe(QR.image)
    expect(screen.getByText(QR.url)).toBeTruthy()
  })

  it('copies and saves the image, and says so', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Chép ảnh' }))
    expect(window.api.copyQrCode).toHaveBeenCalledTimes(1)
    expect((await screen.findByRole('status')).textContent).toBe('Đã chép ảnh mã QR.')
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh' }))
    expect(window.api.saveQrCode).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('Đã lưu vào thư mục Downloads\\Tabby.')).toBeTruthy()
  })

  it('reports a failure', async () => {
    const { user } = await setup({ saveQrCode: vi.fn().mockRejectedValue(new Error('disk')) })
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Chưa lưu được ảnh. Hãy thử lại.')
  })
})

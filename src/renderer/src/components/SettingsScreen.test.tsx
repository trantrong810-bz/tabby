import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { Dialog } from './Dialog'
import { SettingsScreen, type SettingsSection } from './SettingsScreen'
import { TabSettings } from './TabSettings'

const SLEEP_LABEL = 'Tab ngủ sau (phút không dùng)'

function Harness({ onClose, inner }: { onClose: () => void; inner?: () => void }) {
  const [section, setSection] = useState<SettingsSection>('tabs')
  return (
    <SettingsScreen
      section={section}
      onClose={onClose}
      onSection={setSection}
      tabs={<TabSettings totalSystemKB={null} />}
      security={
        inner ? (
          <Dialog title="Bật mã PIN" onClose={inner}>
            <input />
          </Dialog>
        ) : (
          <p>mục bảo mật</p>
        )
      }
      mcp={<p>mục mcp</p>}
      metrics={<p>mục đo ram</p>}
      updates={<p>mục cập nhật</p>}
    />
  )
}

async function setup() {
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <Harness onClose={onClose} />
    </I18nextProvider>,
  )
  const sleep = await screen.findByLabelText<HTMLInputElement>(SLEEP_LABEL)
  return { user: userEvent.setup(), onClose, sleep }
}

describe('Cài đặt: sửa là lưu luôn', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('không mục nào có nút Lưu', async () => {
    const { user } = await setup()
    for (const name of ['Tab và RAM', 'Chung']) {
      await user.click(screen.getByRole('button', { name }))
      expect(screen.queryByRole('button', { name: 'Lưu' })).toBeNull()
    }
  })

  it('bấm sang mục khác khi đang gõ thì lưu rồi chuyển, không hỏi', async () => {
    const { user, sleep } = await setup()
    await user.clear(sleep)
    await user.type(sleep, '10')
    await user.click(screen.getByRole('button', { name: 'Bảo mật' }))
    expect(window.api.setTabLifecycle).toHaveBeenCalledWith(
      expect.objectContaining({ sleepAfterMinutes: 10 }),
    )
    expect(screen.getByText('mục bảo mật')).toBeTruthy()
  })

  it('bấm X khi đang gõ thì lưu rồi đóng, không hỏi', async () => {
    const { user, sleep, onClose } = await setup()
    await user.clear(sleep)
    await user.type(sleep, '10')
    await user.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
    expect(window.api.setTabLifecycle).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('bấm ra ngoài hộp không đóng, Esc thì đóng', async () => {
    const { user, onClose } = await setup()
    const dialog = screen.getByRole('dialog')
    await user.click(dialog)
    expect(onClose).not.toHaveBeenCalled()
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('Esc ở hộp thoại nằm trong Cài đặt chỉ đóng hộp đó', async () => {
    const i18n = await initI18n()
    const onClose = vi.fn()
    const inner = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <Harness onClose={onClose} inner={inner} />
      </I18nextProvider>,
    )
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Bảo mật' }))
    const dialog = screen.getByRole('dialog', { name: 'Bật mã PIN' })
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(inner).toHaveBeenCalledOnce()
    expect(onClose).not.toHaveBeenCalled()
  })
})

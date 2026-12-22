import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { SettingsScreen, type SettingsSection } from './SettingsScreen'
import { TabSettings } from './TabSettings'
import type { TabLifecycleSettings } from '../../../shared/types'

const LIFECYCLE: TabLifecycleSettings = {
  sleepAfterMinutes: 20,
  closeAfterMinutes: 60,
  ramCapPercent: 50,
  rotationMinutes: 5,
}

const SLEEP_LABEL = 'Tab ngủ sau (phút không dùng)'
const RAM_LABEL = 'Trần RAM (% RAM của máy)'
const UNSAVED_TITLE = 'Có thay đổi chưa lưu'

type User = ReturnType<typeof userEvent.setup>

function Harness({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<SettingsSection>('tabs')
  return (
    <SettingsScreen
      section={section}
      onClose={onClose}
      onSection={setSection}
      tabs={<TabSettings totalSystemKB={null} />}
      security={<p>mục bảo mật</p>}
      mcp={<p>mục mcp</p>}
      metrics={<p>mục đo ram</p>}
      updates={<p>mục cập nhật</p>}
    />
  )
}

async function setup(onClose: () => void = vi.fn()) {
  const i18n = await initI18n()
  const user = userEvent.setup()
  render(
    <I18nextProvider i18n={i18n}>
      <Harness onClose={onClose} />
    </I18nextProvider>,
  )
  await screen.findByLabelText(SLEEP_LABEL)
  return { user, onClose, i18n }
}

function button(name: string): HTMLElement {
  return screen.getByRole('button', { name, hidden: true })
}

function unsavedDialog(): HTMLElement | null {
  return screen.queryByRole('dialog', { name: UNSAVED_TITLE, hidden: true })
}

async function editSleep(user: User, value: string): Promise<void> {
  const sleep = screen.getByLabelText<HTMLInputElement>(SLEEP_LABEL)
  await user.clear(sleep)
  await user.type(sleep, value)
}

describe('Cài đặt: thay đổi chưa lưu', () => {
  beforeEach(() => {
    window.api = createMockApi()
    window.api.getTabLifecycle = vi.fn(() => Promise.resolve(LIFECYCLE))
    window.api.setTabLifecycle = vi.fn((settings: TabLifecycleSettings) =>
      Promise.resolve(settings),
    )
  })

  it('chưa sửa gì thì đổi mục ngay, không hỏi', async () => {
    const { user } = await setup()
    await user.click(button('Bảo mật'))
    expect(unsavedDialog()).toBeNull()
    expect(screen.getByText('mục bảo mật')).toBeTruthy()
  })

  it('sửa rồi đổi mục thì hỏi, chọn "Ở lại" thì ở lại và giữ giá trị', async () => {
    const { user } = await setup()
    await editSleep(user, '10')
    await user.click(button('Bảo mật'))
    expect(unsavedDialog()).toBeTruthy()
    await user.click(button('Ở lại'))
    expect(unsavedDialog()).toBeNull()
    expect(screen.getByLabelText<HTMLInputElement>(SLEEP_LABEL).value).toBe('10')
  })

  it('chọn "Bỏ thay đổi" thì sang mục Bảo mật', async () => {
    const { user } = await setup()
    await editSleep(user, '10')
    await user.click(button('Bảo mật'))
    await user.click(button('Bỏ thay đổi'))
    expect(unsavedDialog()).toBeNull()
    expect(screen.getByText('mục bảo mật')).toBeTruthy()
  })

  it('đóng Cài đặt khi còn thay đổi thì hỏi trước khi gọi onClose', async () => {
    const { user, onClose, i18n } = await setup()
    await editSleep(user, '10')
    await user.click(button(i18n.t('settings.close')))
    expect(onClose).not.toHaveBeenCalled()
    expect(unsavedDialog()).toBeTruthy()
    await user.click(button('Bỏ thay đổi'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('lưu rồi thì báo "Đã lưu" ở footer và đổi mục không hỏi nữa', async () => {
    const { user } = await setup()
    await editSleep(user, '10')
    await user.click(button('Lưu'))
    const footer = document.querySelector<HTMLElement>('.settings-footer')!
    expect(await within(footer).findByText('Đã lưu')).toBeTruthy()
    await user.click(button('Bảo mật'))
    expect(unsavedDialog()).toBeNull()
    expect(screen.getByText('mục bảo mật')).toBeTruthy()
  })

  it('hai ô cùng sai thì báo cả hai, không lưu và đưa con trỏ về ô đầu', async () => {
    const { user } = await setup()
    await editSleep(user, '0')
    const cap = screen.getByLabelText<HTMLInputElement>(RAM_LABEL)
    await user.clear(cap)
    await user.type(cap, '95')
    await user.click(button('Lưu'))
    expect(screen.getAllByRole('alert', { hidden: true })).toHaveLength(2)
    const sleep = screen.getByLabelText<HTMLInputElement>(SLEEP_LABEL)
    await waitFor(() => expect(document.activeElement).toBe(sleep))
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
  })
})

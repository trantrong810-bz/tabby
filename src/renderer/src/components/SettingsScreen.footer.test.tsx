import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { SettingsScreen, type SettingsSection } from './SettingsScreen'
import { TabSettings } from './TabSettings'

async function renderSettings(section: SettingsSection) {
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <SettingsScreen
        section={section}
        onClose={() => undefined}
        onSection={() => undefined}
        tabs={<TabSettings totalSystemKB={16 * 1024 * 1024} />}
        security={<p>bảo mật</p>}
        mcp={<p>mcp</p>}
        metrics={<p>ram</p>}
        updates={<p>cập nhật</p>}
      />
    </I18nextProvider>,
  )
}

describe('Cài đặt: footer cố định dưới phần nội dung', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('mục Tab: nút Lưu nằm ở footer, ngoài phần nội dung cuộn, và vẫn lưu được', async () => {
    await renderSettings('tabs')
    await screen.findByLabelText('Tab ngủ sau (phút không dùng)')
    const save = screen.getByRole('button', { name: 'Lưu', hidden: true })
    const footer = document.querySelector('.settings-footer')
    const content = document.querySelector('.settings-content')
    expect(footer?.contains(save)).toBe(true)
    expect(content?.contains(save)).toBe(false)
    await userEvent.click(save)
    expect(window.api.setTabLifecycle).toHaveBeenCalledOnce()
  })

  it('mục Chung cũng lưu bằng một nút Lưu ở footer', async () => {
    await renderSettings('general')
    const footer = document.querySelector<HTMLElement>('.settings-footer')!
    expect(within(footer).getByRole('button', { name: 'Lưu' })).toBeTruthy()
  })

  it('mục Đo RAM (không có nút lưu) thì footer trống', async () => {
    await renderSettings('metrics')
    expect(document.querySelector('.settings-footer')?.childElementCount).toBe(0)
  })
})

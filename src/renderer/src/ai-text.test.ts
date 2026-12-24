import { describe, expect, it } from 'vitest'
import { aiActionText, aiName, aiState } from './ai-text'
import { initI18n } from './i18n'
import { aiTab } from './test-ai'

describe('AI text', () => {
  it('names the state and the tab', async () => {
    const { t } = await initI18n()
    expect(aiState(aiTab())).toBe('control')
    expect(aiState(aiTab({ kind: 'view' }))).toBe('view')
    expect(aiState(aiTab({ stopped: true }))).toBe('stopped')
    expect(aiName(t, aiTab())).toBe('#1 (Video 1)')
    expect(aiName(t, aiTab({ name: '' }))).toBe('Trống')
  })

  it('says what the AI is doing, with the target only when long', async () => {
    const { t } = await initI18n()
    expect(aiActionText(t, aiTab(), false)).toBe('Đang gõ')
    expect(aiActionText(t, aiTab(), true)).toBe('Đang gõ vào ô “Mô tả video”')
    expect(aiActionText(t, aiTab({ target: null }), true)).toBe('Đang gõ')
    expect(aiActionText(t, aiTab({ action: 'click', target: 'Tạo' }), true)).toBe('Đang bấm “Tạo”')
    expect(aiActionText(t, aiTab({ action: 'wait', target: 'Xong' }), true)).toBe('Đang chờ “Xong”')
    expect(aiActionText(t, aiTab({ action: 'waitVideo', target: null }), true)).toBe(
      'Đang chờ video xong',
    )
    expect(aiActionText(t, aiTab({ action: 'read', target: 'x' }), true)).toBe(
      'Đang đọc nội dung trang',
    )
    expect(aiActionText(t, aiTab({ stopped: true }), true)).toBe('Đã dừng')
  })
})

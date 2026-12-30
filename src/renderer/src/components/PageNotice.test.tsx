import { act, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PageNoticeKind } from '../../../shared/page-tools'
import { initI18n } from '../i18n'
import { PAGE_NOTICE_MS, PageNotice } from './PageNotice'

async function setup(notice: PageNoticeKind) {
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <PageNotice notice={notice} onClose={onClose} />
    </I18nextProvider>,
  )
  return onClose
}

describe('PageNotice', () => {
  beforeEach(() => void vi.useFakeTimers({ shouldAdvanceTime: true }))
  afterEach(() => void vi.useRealTimers())

  it.each([
    ['geminiPage', 'Đã chép địa chỉ trang. Bấm vào ô hỏi của Gemini rồi nhấn Ctrl+V để dán.'],
    ['geminiText', 'Đã chép đoạn chữ. Bấm vào ô hỏi của Gemini rồi nhấn Ctrl+V để dán.'],
    [
      'lensPaste',
      'Google không tự xem được ảnh này nên Tabby đã chép ảnh. Nhấn Ctrl+V để dán và tìm.',
    ],
    ['notArticle', 'Không tìm thấy bài viết trong trang này nên không mở được chế độ đọc.'],
  ] as const)('says %s', async (notice, text) => {
    await setup(notice)
    expect(screen.getByRole('status').textContent).toBe(text)
  })

  it('goes away by itself or when closed', async () => {
    const onClose = await setup('notArticle')
    act(() => void vi.advanceTimersByTime(PAGE_NOTICE_MS - 1000))
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    act(() => void vi.advanceTimersByTime(1001))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

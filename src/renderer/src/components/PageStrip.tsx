import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { AiTabActivity, TabState } from '../../../shared/types'
import { aiState } from '../ai-text'
import { AiMark } from './AiMark'
import { CloseIcon, PlusIcon } from './icons'

export interface PageStripProps {
  /** Tài khoản đang xem; vẽ `tab.pages`, trang đang xem là `tab.activePageId`. */
  tab: TabState
  /** AI đang dùng trình duyệt này: khoanh đúng trang nó dùng, kể cả khi đang xem trang khác. */
  ai?: AiTabActivity | null
  onActivate: (pageId: number) => void
  /** Không gọi cho trang chủ (trang chủ không có nút đóng). */
  onClose: (pageId: number) => void
  /** Nút +: mở trang chủ của tài khoản thành trang mới. */
  onNewPage: () => void
}

/**
 * Dải tab ngang các trang trong tài khoản đang xem (ui-dot-4), đặt trên thanh địa chỉ.
 * `<div className="page-strip">` chứa `role="tablist"` nhãn t('pages.label'),
 * `aria-orientation="horizontal"`, class `page-tabs`. Mỗi trang: `<div className="page-tab">`
 * (+ `active` khi là trang đang xem, + `loading` khi đang tải) chứa nút `role="tab"` class
 * `page-tab-button`, `aria-selected`, `title` = tên trang, chữ = tên trang (tiêu đề; trống thì
 * t('pages.home') với trang chủ, t('pages.untitled') với trang khác), bấm → onActivate(id).
 * Trang không phải trang chủ có nút đóng `btn btn-icon btn-sm page-tab-close` nhãn
 * t('pages.close', { title }) với CloseIcon, bấm → onClose(id). Sau danh sách: nút
 * `btn btn-icon btn-sm page-new` nhãn t('pages.new') với PlusIcon → onNewPage.
 * Bấm chuột giữa vào trang phụ → onClose(id) (trang chủ không đóng). Lăn chuột (có hoặc không Shift)
 * trên dải → cuộn ngang; Ctrl + lăn chuột để nguyên. Trang đang xem tự cuộn vào tầm nhìn.
 * Hợp đồng: PageStrip.test.tsx.
 */
export function PageStrip({ tab, ai, onActivate, onClose, onNewPage }: PageStripProps) {
  const { t } = useTranslation()
  const listRef = useRef<HTMLDivElement>(null)

  // Lăn chuột dọc thành cuộn ngang dải trang (cần listener không passive để chặn cuộn dọc).
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const onWheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey) return
      const delta = event.deltaX !== 0 ? event.deltaX : event.deltaY
      if (delta === 0) return
      event.preventDefault()
      list.scrollLeft += delta
    }
    list.addEventListener('wheel', onWheel, { passive: false })
    return () => list.removeEventListener('wheel', onWheel)
  }, [])

  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('.page-tab.active')
    active?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [tab.activePageId, tab.pages.length])

  return (
    <div className="page-strip">
      <div
        role="tablist"
        aria-label={t('pages.label')}
        aria-orientation="horizontal"
        className="page-tabs"
        ref={listRef}
      >
        {tab.pages.map((page) => {
          const active = page.id === tab.activePageId
          const aiHere = ai && !ai.stopped && ai.pageId === page.id ? ai : null
          const aiMark = aiHere ? aiState(aiHere) : null
          const trimmed = page.title.trim()
          const name =
            trimmed.length > 0 ? trimmed : page.home ? t('pages.home') : t('pages.untitled')
          const className =
            `page-tab${active ? ' active' : ''}${page.loading ? ' loading' : ''}` +
            (aiMark ? ` ai-${aiMark}` : '')
          return (
            <div
              key={page.id}
              className={className}
              onMouseDown={(event) => {
                // Chuột giữa: không bật chế độ tự cuộn của Chromium.
                if (event.button === 1) event.preventDefault()
              }}
              onAuxClick={(event) => {
                if (event.button !== 1 || page.home) return
                event.preventDefault()
                onClose(page.id)
              }}
            >
              {aiMark && <AiMark state={aiMark} />}
              <button
                type="button"
                role="tab"
                className="page-tab-button"
                aria-selected={active}
                title={name}
                onClick={() => onActivate(page.id)}
              >
                {name}
              </button>
              {!page.home && (
                <button
                  type="button"
                  className="btn btn-icon btn-sm page-tab-close"
                  aria-label={t('pages.close', { title: name })}
                  title={t('pages.close', { title: name }) + (active ? ' (Ctrl+W)' : '')}
                  onClick={() => onClose(page.id)}
                >
                  <CloseIcon />
                </button>
              )}
            </div>
          )
        })}
      </div>
      <button
        type="button"
        className="btn btn-icon btn-sm page-new"
        aria-label={t('pages.new')}
        title={`${t('pages.new')} (Ctrl+T)`}
        onClick={onNewPage}
      >
        <PlusIcon />
      </button>
    </div>
  )
}

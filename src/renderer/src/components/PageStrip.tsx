import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { accountDisplayName } from '../../../shared/account-name'
import type { Account, AccountType, AiTabActivity, TabState } from '../../../shared/types'
import { aiState } from '../ai-text'
import type { StripTab } from '../browser-list'
import { AiMark } from './AiMark'
import { BlankIcon, CloseIcon, PlusIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface PageStripProps {
  /** Tài khoản đang xem; trang đang xem là `tab.activePageId`. */
  tab: TabState
  /** Mọi tab của trình duyệt đang xem; từ hai tài khoản thì mỗi tab có icon loại và ID tài khoản. */
  strip: readonly StripTab[]
  types: readonly AccountType[]
  accounts: readonly Account[]
  /** AI đang dùng tài khoản này: khoanh đúng trang nó dùng, kể cả khi đang xem trang khác. */
  aiFor?: (tabId: number) => AiTabActivity | null
  onActivate: (tabId: number, pageId: number) => void
  /** Chỉ gọi cho tab đóng được (có nút đóng). */
  onClose: (tabId: number, pageId: number) => void
  /** Nút +: thêm tab "Trống" ở Google vào trình duyệt đang xem. */
  onNewPage: () => void
}

/**
 * Dải tab ngang của trình duyệt đang xem (ui-dot-4), đặt trên thanh địa chỉ.
 * `<div className="page-strip">` chứa `role="tablist"` nhãn t('pages.label'),
 * `aria-orientation="horizontal"`, class `page-tabs`. Mỗi trang: `<div className="page-tab">`
 * (+ `active` khi là trang đang xem, + `loading` khi đang tải) chứa nút `role="tab"` class
 * `page-tab-button`, `aria-selected`, `title` = tên trang, chữ = tên trang (tiêu đề; trống thì
 * t('pages.home') với trang chủ, t('pages.untitled') với trang khác), bấm → onActivate(id).
 * Trang không phải trang chủ, hoặc tab duy nhất của tài khoản khi còn tài khoản khác, có nút đóng `btn btn-icon btn-sm page-tab-close` nhãn
 * t('pages.close', { title }) với CloseIcon, bấm → onClose(id). Sau danh sách: nút
 * `btn btn-icon btn-sm page-new` nhãn t('pages.new') với PlusIcon → onNewPage.
 * Bấm chuột giữa vào trang phụ → onClose(id) (trang chủ không đóng). Lăn chuột (có hoặc không Shift)
 * trên dải → cuộn ngang; Ctrl + lăn chuột để nguyên. Trang đang xem tự cuộn vào tầm nhìn.
 * Hợp đồng: PageStrip.test.tsx.
 */
export function PageStrip({
  tab: viewed,
  strip,
  types,
  accounts,
  aiFor,
  onActivate,
  onClose,
  onNewPage,
}: PageStripProps) {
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
  }, [viewed.activePageId, strip.length])

  const shared = strip.some(({ tab }) => tab.id !== viewed.id)
  /** Tài khoản của trang: trang đã lưu thành tài khoản khác thì là tài khoản đó. */
  const ownerOf = ({ tab, page }: StripTab) => {
    const save = tab.pageSaves[page.id]
    const id = save?.kind === 'account' ? save.accountId : tab.id
    const account = accounts.find((a) => a.id === id)
    const typeId = account?.typeId ?? tab.blank?.typeId
    return { account, type: types.find((type) => type.id === typeId) }
  }

  return (
    <div className="page-strip">
      <div
        role="tablist"
        aria-label={t('pages.label')}
        aria-orientation="horizontal"
        className="page-tabs"
        ref={listRef}
      >
        {strip.map((item) => {
          const { tab, page } = item
          const active = tab.id === viewed.id && page.id === tab.activePageId
          const closable = !page.home || (shared && tab.pages.length === 1)
          const { account, type } = ownerOf(item)
          const ai = aiFor?.(tab.id)
          const aiHere = ai && !ai.stopped && ai.pageId === page.id ? ai : null
          const aiMark = aiHere ? aiState(aiHere) : null
          const trimmed = page.title.trim()
          const name =
            trimmed.length > 0 ? trimmed : page.home ? t('pages.home') : t('pages.untitled')
          const owner = account ? accountDisplayName(account) : t('sidebar.blank')
          const title = shared ? `${name} · ${owner}` : name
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
                if (event.button !== 1 || !closable) return
                event.preventDefault()
                onClose(tab.id, page.id)
              }}
            >
              {aiMark && <AiMark state={aiMark} />}
              {shared && (type ? <TypeIcon type={type} /> : !account && <BlankIcon />)}
              {shared && account && (
                <span className="page-tab-owner" aria-hidden="true">
                  #{account.id}
                </span>
              )}
              <button
                type="button"
                role="tab"
                className="page-tab-button"
                aria-selected={active}
                title={title}
                onClick={() => onActivate(tab.id, page.id)}
              >
                {name}
                {shared && <span className="sr-only"> · {owner}</span>}
              </button>
              {closable && (
                <button
                  type="button"
                  className="btn btn-icon btn-sm page-tab-close"
                  aria-label={t('pages.close', { title: name })}
                  title={t('pages.close', { title: name }) + (active ? ' (Ctrl+W)' : '')}
                  onClick={() => onClose(tab.id, page.id)}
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

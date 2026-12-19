import { useTranslation } from 'react-i18next'
import type { AccountType, TabsSnapshot } from '../../../shared/types'
import { CloseIcon, PinIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface TabBarProps {
  snapshot: TabsSnapshot
  /** Tên hiển thị của tài khoản theo id tab (= accountId). */
  labelFor: (accountId: number) => string
  /** Loại của tài khoản (để vẽ icon loại); null nếu không rõ. */
  typeFor?: (accountId: number) => Pick<AccountType, 'name' | 'icon' | 'autoIcon'> | null
  /** Tài khoản được ghim "luôn chạy". */
  alwaysOnFor?: (accountId: number) => boolean
  onActivate: (accountId: number) => void
  onClose: (accountId: number) => void
}

/**
 * Tab đang mở, xếp dọc trong thanh bên (design system "Than chì", DESIGN.md).
 * `role="tablist"` dọc có nhãn t('tabs.label'); mỗi tab là nút `role="tab"` (tên = labelFor(id),
 * `aria-selected` khi là activeId, `title` = tiêu đề trang) kèm nút đóng nhãn t('tabs.close', { name }).
 * Bấm tab → onActivate; bấm đóng → onClose (không kích hoạt tab). Tab đang tải có class `loading`.
 * Tab ngủ/đã đóng để trả RAM có class `sleeping` và chữ trạng thái (“ngủ”, “đã đóng”, “chờ lượt” với
 * tài khoản luôn chạy đang chờ luân phiên); tài khoản luôn chạy có icon ghim (nhãn t('tabs.alwaysOn')).
 */
export function TabBar({
  snapshot,
  labelFor,
  typeFor,
  alwaysOnFor,
  onActivate,
  onClose,
}: TabBarProps) {
  const { t } = useTranslation()

  return (
    <section className="open-tabs" aria-labelledby="open-tabs-heading">
      <h2 className="nav-heading" id="open-tabs-heading">
        {t('tabs.heading', { count: snapshot.tabs.length })}
      </h2>
      <div
        role="tablist"
        aria-label={t('tabs.label')}
        aria-orientation="vertical"
        className="tabbar"
      >
        {snapshot.tabs.map((tab) => {
          const active = tab.id === snapshot.activeId
          const label = labelFor(tab.id)
          const type = typeFor?.(tab.id) ?? null
          const pinned = alwaysOnFor?.(tab.id) ?? false
          const resting = tab.status === 'sleeping' || tab.status === 'unloaded'
          const statusText =
            tab.status === 'sleeping'
              ? t('tabs.sleeping')
              : tab.status === 'unloaded'
                ? pinned
                  ? t('tabs.waiting')
                  : t('tabs.unloaded')
                : null
          const classes = ['tab', active && 'active', tab.loading && 'loading']
            .filter(Boolean)
            .join(' ')

          return (
            <div key={tab.id} className={classes}>
              <button
                type="button"
                role="tab"
                aria-selected={active}
                title={tab.title}
                className={resting ? 'nav-row tab-button sleeping' : 'nav-row tab-button'}
                onClick={() => onActivate(tab.id)}
              >
                {type !== null && <TypeIcon type={type} />}
                <span className="nav-row-label">{label}</span>
                {pinned && (
                  <span
                    className="tab-pin"
                    role="img"
                    aria-label={t('tabs.alwaysOn')}
                    title={t('tabs.alwaysOn')}
                  >
                    <PinIcon />
                  </span>
                )}
                {statusText !== null && <span className="nav-row-meta">{statusText}</span>}
                {tab.loading && <span className="spinner spinner-sm" aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="btn btn-icon btn-sm tab-close"
                aria-label={t('tabs.close', { name: label })}
                title={t('tabs.close', { name: label })}
                onClick={() => onClose(tab.id)}
              >
                <CloseIcon />
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useCoversPage } from '../hooks/usePageCovers'
import { UTILITIES, type UtilityId } from '../utilities'

export interface UtilityMenuProps {
  /** Tiện ích đang xem. */
  active: UtilityId | null
  onOpen: (id: UtilityId) => void
  /** `refocus`: đóng bằng bàn phím, con trỏ phải về nút Tiện ích. */
  onClose: (refocus: boolean) => void
}

/** Bảng tiện ích thả từ cột trái: ba cột, mỗi tiện ích một icon, nhiều thì cuộn. */
export function UtilityMenu({ active, onOpen, onClose }: UtilityMenuProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)
  useCoversPage(true)

  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
  }, [])

  useEffect(() => {
    const close = (event: MouseEvent): void => {
      // Nút Tiện ích tự bật tắt bảng.
      const target = event.target as Element
      if (!ref.current?.contains(target) && !target.closest('[data-feature="utilities"]'))
        onClose(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [onClose])

  return (
    <div
      ref={ref}
      className="utility-menu"
      role="dialog"
      aria-label={t('utilities.title')}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.stopPropagation()
        onClose(true)
      }}
    >
      <h2>{t('utilities.title')}</h2>
      <div className="utility-grid">
        {UTILITIES.map(({ id, Icon }) => (
          <button
            key={id}
            type="button"
            className="utility-app"
            aria-current={id === active ? 'true' : undefined}
            onClick={() => onOpen(id)}
          >
            <span className="utility-icon">
              <Icon />
            </span>
            {t(`utilities.name.${id}`)}
          </button>
        ))}
      </div>
    </div>
  )
}

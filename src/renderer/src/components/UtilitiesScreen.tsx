import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { UTILITIES, type UtilityId } from '../utilities'
import { CloseIcon } from './icons'

export interface UtilitiesScreenProps {
  tabs: readonly UtilityId[]
  active: UtilityId
  onSelect: (id: UtilityId) => void
  onClose: (id: UtilityId) => void
  /** Màn của tiện ích đang xem. */
  children: ReactNode
}

/** Màn Tiện ích: hàng tab là các tiện ích đang mở, dưới là tiện ích đang xem. */
export function UtilitiesScreen({
  tabs,
  active,
  onSelect,
  onClose,
  children,
}: UtilitiesScreenProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ inline: 'nearest' })
  }, [active])

  const onKeyDown = (event: KeyboardEvent, index: number): void => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    const next = tabs[(index + step + tabs.length) % tabs.length]
    if (step === 0 || next === undefined) return
    event.preventDefault()
    onSelect(next)
    document.getElementById(`utility-tab-${next}`)?.focus()
  }

  return (
    <section className="accounts-screen utilities-screen" aria-label={t('utilities.title')}>
      <header className="accounts-header">
        <h1 className="accounts-title">{t('utilities.title')}</h1>
      </header>
      <div
        ref={ref}
        className="tabs tabs-underline utility-tabs"
        role="tablist"
        aria-label={t('utilities.open')}
      >
        {tabs.map((id, index) => {
          const utility = UTILITIES.find((u) => u.id === id)
          const name = t(`utilities.name.${id}`)
          const close = t('utilities.close', { name })
          return (
            <div
              key={id}
              className={`utility-tab${id === active ? ' on' : ''}`}
              role="presentation"
            >
              <button
                type="button"
                role="tab"
                id={`utility-tab-${id}`}
                aria-controls="utility-panel"
                aria-selected={id === active}
                tabIndex={id === active ? 0 : -1}
                className="tabs-item"
                onClick={() => onSelect(id)}
                onKeyDown={(event) => onKeyDown(event, index)}
              >
                <span className="utility-icon utility-icon-sm">{utility && <utility.Icon />}</span>
                {name}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-icon btn-sm"
                aria-label={close}
                title={close}
                onClick={() => onClose(id)}
              >
                <CloseIcon />
              </button>
            </div>
          )
        })}
      </div>
      <div
        className="utility-panel"
        role="tabpanel"
        id="utility-panel"
        aria-labelledby={`utility-tab-${active}`}
      >
        {children}
      </div>
    </section>
  )
}

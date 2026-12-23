import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { ProxyServer } from '../../../shared/types'
import { proxyAddress } from '../../../shared/proxies'
import { normalizeText } from '../../../shared/text'
import { ChevronDownIcon, GlobeIcon } from './icons'

export interface ProxyPickerProps {
  proxies: ProxyServer[]
  /** Proxy của trình duyệt đang xem; null = không dùng. */
  current: number | null
  /** Chọn mục khác mục đang dùng; null = không dùng proxy. */
  onPick: (proxyId: number | null) => void
  /** Mở màn Quản lý proxy. */
  onManage: () => void
  /** Danh sách mở hay đóng (App ẩn trang web để không che). */
  onPopupChange?: (open: boolean) => void
}

/**
 * Nút chọn proxy ở thanh công cụ: nút ghi proxy của trình duyệt đang xem, bấm thì hiện danh sách
 * phẳng kèm ô tìm và nút mở Quản lý proxy. Dùng được chỉ bằng phím: ↑ ↓ chọn, Enter đổi, Esc đóng.
 */
export function ProxyPicker({
  proxies,
  current,
  onPick,
  onManage,
  onPopupChange,
}: ProxyPickerProps) {
  const { t } = useTranslation()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  /** Mục đang được chỉ tới: undefined = chưa chỉ (theo mặc định), null = "không dùng proxy". */
  const [pointed, setPointed] = useState<number | null | undefined>(undefined)

  const currentProxy = proxies.find((proxy) => proxy.id === current) ?? null
  const currentId = currentProxy === null ? null : currentProxy.id

  const search = normalizeText(query.trim())
  const items = useMemo<(ProxyServer | null)[]>(() => {
    if (!open) return []
    if (search === '') return [null, ...proxies]
    return proxies.filter((proxy) =>
      normalizeText(`#${proxy.id} ${proxy.name} ${proxyAddress(proxy)}`).includes(search),
    )
  }, [open, search, proxies])

  const valueOf = (item: ProxyServer | null): number | null => (item === null ? null : item.id)
  const wanted = pointed !== undefined ? pointed : search === '' ? currentId : undefined
  const active = items.find((item) => valueOf(item) === wanted) ?? items[0]
  const activeValue = active === undefined ? undefined : valueOf(active)
  const optionId = (value: number | null): string =>
    value === null ? `${listId}-none` : `${listId}-${value}`
  const activeId = activeValue === undefined ? undefined : optionId(activeValue)

  const popupChange = useRef(onPopupChange)
  useEffect(() => {
    popupChange.current = onPopupChange
  })
  useEffect(() => {
    if (!open) return
    popupChange.current?.(true)
    inputRef.current?.focus()
    const onPointer = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      popupChange.current?.(false)
    }
  }, [open])
  useEffect(() => {
    if (activeId === undefined) return
    const option = document.getElementById(activeId)
    // jsdom không có scrollIntoView.
    option?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])

  const toggle = (): void => {
    setQuery('')
    setPointed(undefined)
    setOpen((prev) => !prev)
  }
  const closeToButton = (): void => {
    setOpen(false)
    buttonRef.current?.focus()
  }
  const pick = (proxyId: number | null): void => {
    closeToButton()
    if (proxyId !== currentId) onPick(proxyId)
  }

  // Esc xử lý ở khung nổi để có tác dụng ở cả ô tìm lẫn nút Quản lý proxy.
  const onPopupKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
      closeToButton()
    }
  }
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (active !== undefined) pick(valueOf(active))
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && active !== undefined) {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const index = (items.indexOf(active) + step + items.length) % items.length
      setPointed(valueOf(items[index]!))
    }
  }

  const buttonLabel = t('proxyPicker.button', {
    name: currentProxy
      ? currentProxy.status === 'bad'
        ? `${currentProxy.name} (${t('proxyPicker.bad')})`
        : currentProxy.name
      : t('proxyPicker.none'),
  })
  const metaFor = (proxy: ProxyServer): string | null => {
    if (proxy.id === currentId) return t('proxyPicker.current')
    if (proxy.status === 'bad') return t('proxyPicker.bad')
    if (proxy.latencyMs != null) return t('proxies.ms', { ms: proxy.latencyMs })
    return null
  }

  return (
    <div className="picker proxy-picker" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-sm picker-button"
        aria-label={buttonLabel}
        title={buttonLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggle}
      >
        <GlobeIcon />
        {currentProxy && <span className={`proxy-dot ${currentProxy.status}`} aria-hidden="true" />}
        <span className="picker-name">
          {currentProxy ? currentProxy.name : t('proxyPicker.none')}
        </span>
        <ChevronDownIcon />
      </button>
      {open && (
        <div className="picker-popup menu-list" onKeyDown={onPopupKeyDown}>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            className="input"
            aria-label={t('proxyPicker.search')}
            placeholder={t('proxyPicker.searchPlaceholder')}
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPointed(undefined)
            }}
            onKeyDown={onInputKeyDown}
          />
          <div
            id={listId}
            className="picker-list"
            role="listbox"
            aria-label={t('proxyPicker.label')}
          >
            {items.map((item) => {
              const value = valueOf(item)
              const meta = item === null ? null : metaFor(item)
              return (
                <div
                  key={value === null ? 'none' : value}
                  id={optionId(value)}
                  role="option"
                  aria-selected={value === activeValue}
                  className="picker-option"
                  title={item === null ? undefined : `${item.name} ${proxyAddress(item)}`}
                  onMouseMove={(event) => {
                    // Danh sách cuộn dưới con trỏ đứng yên cũng nổ mousemove.
                    if (event.movementX === 0 && event.movementY === 0) return
                    setPointed(value)
                  }}
                  onClick={() => pick(value)}
                >
                  {item === null ? (
                    <>
                      <span className="proxy-dot-gap" aria-hidden="true" />
                      <span className="picker-name">{t('proxies.none')}</span>
                    </>
                  ) : (
                    <>
                      <span className={`proxy-dot ${item.status}`} aria-hidden="true" />
                      <span className="picker-id">#{item.id}</span>
                      <span className="picker-name">{item.name}</span>
                      {meta !== null && <span className="picker-meta">{meta}</span>}
                    </>
                  )}
                </div>
              )
            })}
          </div>
          {items.length === 0 && (
            <p className="picker-empty" role="status">
              {t('proxies.noMatch')}
            </p>
          )}
          <button
            type="button"
            className="proxy-picker-manage"
            onClick={() => {
              closeToButton()
              onManage()
            }}
          >
            {t('proxyPicker.manage')}
          </button>
        </div>
      )}
    </div>
  )
}

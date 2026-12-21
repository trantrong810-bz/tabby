import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType, AddressSuggestions, TabState } from '../../../shared/types'
import { BackIcon, ForwardIcon, LockIcon, ReloadIcon, SearchIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface AddressBarProps {
  tab: TabState
  onBack: () => void
  onForward: () => void
  onReload: () => void
  /** Chuỗi người dùng gõ (đã trim, không rỗng); main mở địa chỉ hoặc tìm trên Google. */
  onNavigate: (url: string) => void
  /** Tên đầy đủ của tài khoản của tab (hiện khi rê chuột vào ô tài khoản). */
  accountLabel?: string
  /** Mã tài khoản: ô tài khoản chỉ hiện `#id` cho gọn. */
  accountId?: number
  /** Loại của tài khoản đang xem (để vẽ icon loại). */
  accountType?: Pick<AccountType, 'name' | 'icon' | 'autoIcon'> | null
  /**
   * Trang chủ của tài khoản (ui-dot-4): ô địa chỉ chỉ đọc (`readOnly`, vẫn chọn/copy được,
   * `title` = t('address.readOnly')), Enter không gọi onNavigate. Lùi/Tiến/Tải lại vẫn dùng được.
   * Không có gợi ý, Alt+Enter hay "Dán và đi tới".
   */
  readOnly?: boolean
  /** Gợi ý khi gõ (lịch sử trang của tài khoản + gợi ý tìm kiếm Google). */
  suggest?: (text: string) => Promise<AddressSuggestions>
  /** Alt+Enter: mở chữ đang gõ thành trang mới của tài khoản. */
  onOpenInNewPage?: (text: string) => void
  /** "Dán và đi tới" (main đọc clipboard). */
  onPasteAndGo?: () => void
  /** Nút "110%" (chỉ hiện khi trang không ở 100%): bấm để về 100%. */
  onResetZoom?: () => void
  /** Đổi giá trị (Ctrl+L, F6, Alt+D) thì nhảy vào ô và chọn hết. */
  focusSignal?: number
  /** Danh sách gợi ý hoặc menu chuột phải đang mở (App ẩn trang web để không che). */
  onPopupChange?: (open: boolean) => void
}

type Item =
  | { kind: 'typed'; text: string }
  | { kind: 'history'; url: string; title: string }
  | { kind: 'search'; text: string }

const SUGGEST_DELAY_MS = 120

const itemValue = (item: Item): string => (item.kind === 'history' ? item.url : item.text)

/** Tách địa chỉ để làm nổi tên miền (C4). null nếu không phải http(s). */
function splitUrl(url: string): { scheme: string; host: string; rest: string } | null {
  const m = /^(https?:\/\/)([^/?#]+)(.*)$/i.exec(url)
  return m ? { scheme: m[1]!, host: m[2]!, rest: m[3]! } : null
}

/**
 * Thanh địa chỉ kiểu Chrome (chủ dự án 2026-12-20): nút Lùi/Tiến/Tải lại, ổ khóa https hoặc
 * "Không an toàn", ô địa chỉ (bấm vào chọn hết, Esc trả lại, gõ có gợi ý, Enter đi tới,
 * Alt+Enter mở trang mới, chuột phải có "Dán và đi tới"). Không phải địa chỉ thì main tìm Google.
 */
export function AddressBar({
  tab,
  onBack,
  onForward,
  onReload,
  onNavigate,
  accountLabel,
  accountId,
  accountType,
  readOnly,
  suggest,
  onOpenInNewPage,
  onPasteAndGo,
  focusSignal,
  onPopupChange,
  onResetZoom,
}: AddressBarProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(tab.url)
  const [prevUrl, setPrevUrl] = useState(tab.url)
  const [focused, setFocused] = useState(false)
  const [typed, setTyped] = useState<string | null>(null)
  const [items, setItems] = useState<Item[]>([])
  const [highlight, setHighlight] = useState(0)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const justFocused = useRef(false)
  // App truyền hàm mới mỗi lần vẽ; giữ trong ref để hẹn giờ gợi ý không bị đặt lại liên tục.
  const suggestRef = useRef(suggest)
  useEffect(() => {
    suggestRef.current = suggest
  })
  const lastSignal = useRef(focusSignal)

  if (prevUrl !== tab.url) {
    setPrevUrl(tab.url)
    setValue(tab.url)
    setTyped(null)
    setItems([])
  }

  const listOpen = focused && items.length > 1
  const popupOpen = listOpen || menu !== null

  useEffect(() => {
    onPopupChange?.(popupOpen)
  }, [popupOpen, onPopupChange])

  // Ctrl+L / F6 / Alt+D (App đổi focusSignal).
  useEffect(() => {
    if (focusSignal === lastSignal.current) return
    lastSignal.current = focusSignal
    const input = inputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [focusSignal])

  // Gợi ý (C2, C3), chờ một chút sau phím cuối; bỏ kết quả cũ nếu đã gõ tiếp.
  useEffect(() => {
    if (readOnly || typed === null || typed.trim() === '') return
    let stale = false
    const timer = setTimeout(() => {
      const fn = suggestRef.current
      if (!fn) return
      fn(typed.trim())
        .then((s) => {
          if (stale) return
          setItems([
            { kind: 'typed', text: typed },
            ...s.history.map((h) => ({ kind: 'history' as const, ...h })),
            ...s.search
              .filter((q) => q !== typed.trim())
              .map((q) => ({ kind: 'search' as const, text: q })),
          ])
          setHighlight(0)
        })
        .catch(() => undefined)
    }, SUGGEST_DELAY_MS)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [typed, readOnly])

  const closeList = () => {
    setItems([])
    setHighlight(0)
  }

  const go = (text: string, newPage = false) => {
    const next = text.trim()
    if (readOnly || next.length === 0) return
    closeList()
    setTyped(null)
    if (newPage && onOpenInNewPage) onOpenInNewPage(next)
    else onNavigate(next)
    inputRef.current?.blur()
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    go(value)
  }

  const moveHighlight = (delta: number) => {
    if (!listOpen) return
    const next = (highlight + delta + items.length) % items.length
    setHighlight(next)
    setValue(itemValue(items[next]!))
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (listOpen) {
        closeList()
        if (typed !== null) setValue(typed)
        return
      }
      setValue(tab.url)
      setTyped(null)
      requestAnimationFrame(() => inputRef.current?.select())
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveHighlight(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveHighlight(-1)
    } else if (event.key === 'Enter' && event.altKey) {
      // C5: Alt+Enter mở trang mới của tài khoản.
      event.preventDefault()
      go(value, true)
    }
  }

  const onContextMenu = (event: MouseEvent<HTMLInputElement>) => {
    event.preventDefault()
    closeList()
    setMenu({ x: event.clientX, y: event.clientY })
  }

  const copyText = () => {
    const input = inputRef.current
    const selected =
      input && input.selectionStart !== null && input.selectionEnd !== null
        ? input.value.slice(input.selectionStart, input.selectionEnd)
        : ''
    void navigator.clipboard?.writeText(selected || value).catch(() => undefined)
  }

  const parts = splitUrl(tab.url)
  const secure = parts?.scheme.toLowerCase() === 'https://'
  const showDisplay = !focused && parts !== null && value === tab.url

  return (
    <form onSubmit={handleSubmit} className="address-bar" noValidate>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('address.back')}
        title={t('address.back')}
        disabled={!tab.canGoBack}
        onClick={onBack}
      >
        <BackIcon />
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('address.forward')}
        title={t('address.forward')}
        disabled={!tab.canGoForward}
        onClick={onForward}
      >
        <ForwardIcon />
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('address.reload')}
        title={t('address.reload')}
        onClick={onReload}
      >
        <ReloadIcon />
      </button>
      {accountLabel && (
        <span className="address-account" title={accountLabel}>
          {accountType && <TypeIcon type={accountType} />}
          <span className="address-account-label">
            {accountId !== undefined ? `#${accountId}` : accountLabel}
          </span>
        </span>
      )}
      <div className="address-field">
        {parts &&
          (secure ? (
            <span
              className="address-security"
              role="img"
              aria-label={t('address.secure')}
              title={t('address.secure')}
            >
              <LockIcon />
            </span>
          ) : (
            <span className="address-security address-insecure">{t('address.insecure')}</span>
          ))}
        <div className="address-input-wrap">
          {/* noValidate ở form: ô kiểu url, không có thì trình duyệt chặn "google.com". */}
          <input
            ref={inputRef}
            type="url"
            className={showDisplay ? 'input address-input is-display' : 'input address-input'}
            aria-label={t('address.label')}
            role="combobox"
            aria-expanded={listOpen}
            aria-controls="address-suggestions"
            aria-autocomplete="list"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setTyped(event.target.value)
              if (event.target.value.trim() === '') closeList()
            }}
            onFocus={(event) => {
              setFocused(true)
              justFocused.current = true
              event.currentTarget.select()
            }}
            onMouseUp={(event) => {
              // Lần bấm đầu: giữ chọn hết như Chrome (không để con trỏ bỏ chọn).
              if (justFocused.current) event.preventDefault()
              justFocused.current = false
            }}
            onBlur={() => {
              setFocused(false)
              justFocused.current = false
              closeList()
            }}
            onKeyDown={onKeyDown}
            onContextMenu={onContextMenu}
            readOnly={readOnly}
            title={readOnly ? t('address.readOnly') : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          {showDisplay && parts && (
            <span className="address-display" aria-hidden="true">
              <span className="address-dim">{parts.scheme}</span>
              <span className="address-host">{parts.host}</span>
              <span className="address-dim">{parts.rest}</span>
            </span>
          )}
          {listOpen && (
            <ul id="address-suggestions" className="address-suggestions" role="listbox">
              {items.map((item, i) => (
                <li
                  key={`${item.kind}:${itemValue(item)}`}
                  role="option"
                  aria-selected={i === highlight}
                  className="address-suggestion"
                  onMouseDown={(event) => {
                    // Không để ô mất focus trước khi bấm xong.
                    event.preventDefault()
                    go(itemValue(item))
                  }}
                  onMouseEnter={() => setHighlight(i)}
                >
                  {item.kind === 'history' ? (
                    <>
                      <span className="address-suggestion-title">{item.title || item.url}</span>
                      <span className="address-suggestion-url">{item.url}</span>
                    </>
                  ) : (
                    <>
                      <SearchIcon />
                      <span className="address-suggestion-title">{item.text}</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
        {Math.abs(tab.zoom - 1) > 0.001 && (
          <button
            type="button"
            className="address-zoom"
            title={t('address.zoomReset', { percent: Math.round(tab.zoom * 100) })}
            aria-label={t('address.zoomReset', { percent: Math.round(tab.zoom * 100) })}
            onClick={onResetZoom}
          >
            {Math.round(tab.zoom * 100)}%
          </button>
        )}
      </div>
      {menu && (
        <div
          className="address-menu-backdrop"
          onMouseDown={() => setMenu(null)}
          onContextMenu={(event) => {
            event.preventDefault()
            setMenu(null)
          }}
        >
          <div
            className="menu-list address-menu"
            role="menu"
            style={{ left: menu.x, top: menu.y }}
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setMenu(null)
            }}
          >
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                copyText()
                setMenu(null)
              }}
            >
              {t('address.copy')}
            </button>
            {!readOnly && onPasteAndGo && (
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(null)
                  setTyped(null)
                  onPasteAndGo()
                }}
              >
                {t('address.pasteAndGo')}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setMenu(null)
                inputRef.current?.focus()
                inputRef.current?.select()
              }}
            >
              {t('address.selectAll')}
            </button>
          </div>
        </div>
      )}
    </form>
  )
}

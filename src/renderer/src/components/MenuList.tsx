import {
  Fragment,
  useEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useFloating, type Point } from '../floating'

export interface MenuEntry {
  /** Khi hai mục có thể trùng chữ (ví dụ tên loại); mặc định là `label`. */
  key?: string
  label: string
  /** Icon trước chữ. */
  icon?: ReactNode
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
  /** Kẻ ngang phía trên mục này. */
  separator?: boolean
  /** Phím tắt hiện bên phải, ví dụ `Delete`. */
  shortcut?: string
}

interface MenuListProps {
  items: MenuEntry[]
  onClose: () => void
  className?: string
  style?: CSSProperties
  /** Đưa focus vào mục đầu khi mở (mặc định có): dùng được bằng phím ngay. */
  autoFocus?: boolean
  /** Nổi trên vùng cuộn, neo vào phần tử cha, tự lật lên trên khi sát đáy. */
  floating?: boolean
  /** Mở tại điểm bấm chuột phải (cũng nổi); bấm ra ngoài hoặc cuộn thì đóng. */
  at?: Point | null
}

/**
 * Menu dùng chung (rà soát giao diện đợt 3): mở là focus mục đầu, ↑/↓/Home/End chọn mục, Enter chọn,
 * Esc hoặc Tab đóng. Esc không lan ra ngoài (không đóng luôn màn đang mở). Mọi menu mới dùng
 * component này, không tự viết lại.
 */
export function MenuList({
  items,
  onClose,
  className,
  style,
  autoFocus = true,
  floating = false,
  at = null,
}: MenuListProps) {
  const ref = useRef<HTMLDivElement>(null)
  useFloating(ref, floating || at !== null, { at, onClose })

  useEffect(() => {
    if (autoFocus)
      ref.current
        ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
        ?.focus({ preventScroll: true })
  }, [autoFocus])

  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  const atPoint = at !== null
  useEffect(() => {
    if (!atPoint) return
    const close = (event: Event): void => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current()
    }
    document.addEventListener('mousedown', close, true)
    return () => document.removeEventListener('mousedown', close, true)
  }, [atPoint])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const buttons = [
      ...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
    ]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const move = (i: number): void => {
      event.preventDefault()
      buttons[(i + buttons.length) % buttons.length]?.focus()
    }
    if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at < 0 ? buttons.length - 1 : at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(buttons.length - 1)
    else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
      onClose()
    } else if (event.key === 'Tab') onClose()
  }

  return (
    <div
      ref={ref}
      className={`menu-list${className ? ` ${className}` : ''}`}
      role="menu"
      style={style}
      onKeyDown={onKeyDown}
      onMouseDown={(event) => event.stopPropagation()}
    >
      {items.map((item) => (
        <Fragment key={item.key ?? item.label}>
          {item.separator && <div className="menu-separator" role="separator" />}
          <button
            type="button"
            role="menuitem"
            aria-keyshortcuts={item.shortcut}
            className={`menu-item${item.danger ? ' menu-item-danger' : ''}`}
            disabled={item.disabled}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
          >
            {item.icon}
            {item.label}
            {item.shortcut && (
              <span className="menu-item-shortcut" aria-hidden="true">
                {item.shortcut}
              </span>
            )}
          </button>
        </Fragment>
      ))}
    </div>
  )
}

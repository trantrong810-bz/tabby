import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { MoreIcon } from './icons'

export interface MenuEntry {
  label: string
  onSelect: () => void
  danger?: boolean
  disabled?: boolean
}

interface MenuListProps {
  items: MenuEntry[]
  onClose: () => void
  className?: string
  style?: CSSProperties
  /** Đưa focus vào mục đầu khi mở (mặc định có): dùng được bằng phím ngay. */
  autoFocus?: boolean
}

/**
 * Menu dùng chung (rà soát giao diện đợt 3): mở là focus mục đầu, ↑/↓/Home/End chọn mục, Enter chọn,
 * Esc hoặc Tab đóng. Esc không lan ra ngoài (không đóng luôn màn đang mở). Mọi menu mới dùng
 * component này, không tự viết lại.
 */
export function MenuList({ items, onClose, className, style, autoFocus = true }: MenuListProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (autoFocus) ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [autoFocus])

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
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={`menu-item${item.danger ? ' menu-item-danger' : ''}`}
          disabled={item.disabled}
          onClick={() => {
            onClose()
            item.onSelect()
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}

interface RowActionsMenuProps {
  /** Nhãn đọc màn hình của nút ⋯, ví dụ "Thao tác với #3 (Thư)". */
  label: string
  title: string
  items: MenuEntry[]
}

/**
 * Nút ⋯ cuối hàng của mọi bảng quản lý (tài khoản, proxy): cột Thao tác không ghim, chỉ có nút
 * này, mọi thao tác nằm trong menu (chủ dự án, rà soát giao diện đợt 2 và 3).
 */
export function RowActionsMenu({ label, title, items }: RowActionsMenuProps) {
  const [open, setOpen] = useState(false)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.row-menu')) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const close = (): void => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    <div className="row-menu">
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={label}
        title={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <MoreIcon />
      </button>
      {open && <MenuList className="menu" items={items} onClose={close} />}
    </div>
  )
}

import { useRef, type MouseEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AiTabActivity, TabStatus } from '../../../shared/types'
import { aiState } from '../ai-text'
import type { Point } from '../floating'
import { AiMark } from './AiMark'
import { MenuList, type MenuEntry } from './MenuList'

/** Chấm trạng thái cuối hàng: đang chạy, hoặc mờ khi ngủ hay đã đóng để trả RAM. */
export function StatusDot({ status }: { status: TabStatus | null }) {
  const { t } = useTranslation()
  if (status === null) return null
  if (status === 'active' || status === 'running')
    return <span className="status-dot" role="img" aria-label={t('palette.tabOpen')} />
  const label = status === 'sleeping' ? t('tabs.sleeping') : t('tabs.unloaded')
  return <span className="status-dot resting" role="img" aria-label={label} title={label} />
}

export function AiRowMark({ ai }: { ai: AiTabActivity | null }) {
  return ai && <AiMark state={aiState(ai)} />
}

/** Số thứ tự ở đầu hàng; hàng thụt vào thì số đã có ở dòng trình duyệt phía trên. */
export function RowSlot({ slot, child = false }: { slot: number; child?: boolean }) {
  const { t } = useTranslation()
  const label = <span className="sr-only">{t('sidebar.slot', { slot })}</span>
  if (child) return label
  return (
    <span className="row-slot">
      {label}
      <span aria-hidden="true">{slot}</span>
    </span>
  )
}

export interface SidebarRowProps {
  /** `BrowserRow.key`, để tìm hàng khi đưa bàn phím tới. */
  rowKey: string
  className: string
  title: string
  /** Trình duyệt đang xem. */
  current?: boolean
  /** Hàng vừa bấm (chỉ tô sáng). */
  focused: boolean
  onClick: (event: MouseEvent) => void
  /** Bấm đúp hoặc Enter. */
  onOpen: () => void
  /** Bấm đúp kèm Ctrl, Shift là đang chọn nhiều, không mở. */
  multiSelect?: boolean
  /** Bấm chuột phải (cả phím Menu, Shift+F10): nơi gọi mở menu tại điểm bấm. */
  onContextMenu: (at: Point) => void
  menuItems: MenuEntry[]
  menuOpen: boolean
  menuAt: Point | null
  onCloseMenu: () => void
  children: ReactNode
}

/** Một hàng ở thanh bên: nút chọn, mở và menu chuột phải. */
export function SidebarRow({
  rowKey,
  className,
  title,
  current = false,
  focused,
  onClick,
  onOpen,
  multiSelect = false,
  onContextMenu,
  menuItems,
  menuOpen,
  menuAt,
  onCloseMenu,
  children,
}: SidebarRowProps) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const itemRef = useRef<HTMLLIElement>(null)
  return (
    <li
      ref={itemRef}
      data-row-key={rowKey}
      className={className}
      onContextMenu={(event) => {
        event.preventDefault()
        onContextMenu({ x: event.clientX, y: event.clientY })
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="nav-row account-row"
        title={title}
        aria-current={current ? 'true' : undefined}
        aria-pressed={focused || undefined}
        onClick={onClick}
        onDoubleClick={(event) => {
          if (multiSelect && (event.ctrlKey || event.metaKey || event.shiftKey)) return
          onOpen()
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.altKey) return
          event.preventDefault()
          onOpen()
        }}
      >
        {children}
      </button>
      {menuOpen && (
        <div className="row-menu" data-open-menu="">
          <MenuList
            className="menu"
            floating
            at={menuAt}
            items={menuItems}
            onClose={() => {
              // Trả bàn phím về hàng nếu nó đang ở menu.
              if (itemRef.current?.contains(document.activeElement))
                buttonRef.current?.focus({ preventScroll: true })
              onCloseMenu()
            }}
          />
        </div>
      )}
    </li>
  )
}

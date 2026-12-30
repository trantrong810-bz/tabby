import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useFloating, type Point } from '../floating'
import { ChevronRightIcon } from './icons'
import { InfoTip } from './InfoTip'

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
  /** Mục con, hiện ở bảng con bên cạnh; khi đó `onSelect` không được gọi. */
  children?: MenuEntry[]
  /** Chữ (i) cuối dòng: rê chuột hoặc bấm thì hiện `text`, không chạy mục đó. */
  info?: { label: string; text: string }
}

/** Rê chuột vào mục có bảng con: chờ chừng này rồi mới mở; rê sang mục khác: chờ rồi mới đóng. */
export const SUBMENU_OPEN_MS = 150
export const SUBMENU_CLOSE_MS = 300

const SUBMENU_GAP = 2
const EDGE = 4

/** Chỗ của bảng con: bên phải mục cha, thiếu chỗ thì bên trái, luôn nằm trong cửa sổ. */
export function placeSubmenu(
  item: { left: number; top: number; right: number },
  size: { width: number; height: number },
  view: { width: number; height: number },
): { left: number; top: number } {
  const right = item.right + SUBMENU_GAP
  const left = item.left - SUBMENU_GAP - size.width
  const fitsRight = right + size.width <= view.width - EDGE
  return {
    left: fitsRight ? right : Math.max(EDGE, left),
    // Mục đầu của bảng con thẳng hàng với mục cha (bảng có 4 px đệm).
    top: Math.max(EDGE, Math.min(item.top - 4, view.height - EDGE - size.height)),
  }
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
 * Esc hoặc Tab đóng. Mục có `children` mở bảng con bên cạnh (rê chuột, bấm, →; ← hoặc Esc quay lại); mục có
 * `info` thì → tới chữ (i), ← quay lại. Esc không lan ra ngoài (không đóng luôn màn đang mở). Mọi menu mới dùng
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

  /** Bảng con đang mở: mục cha nào, và có đưa focus vào không (mở bằng rê chuột thì không). */
  const [sub, setSub] = useState<{ key: string; focus: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const later = (ms: number, run: () => void): void => {
    clearTimeout(timer.current)
    timer.current = setTimeout(run, ms)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const openSub = (key: string, focus: boolean): void => {
    clearTimeout(timer.current)
    setSub({ key, focus })
  }
  const enter = (item: MenuEntry): void => {
    const key = keyOf(item)
    if (sub?.key === key) clearTimeout(timer.current)
    else if (item.children) later(SUBMENU_OPEN_MS, () => setSub({ key, focus: false }))
    else if (sub) later(SUBMENU_CLOSE_MS, () => setSub(null))
    else clearTimeout(timer.current)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const buttons = [
      ...(ref.current?.querySelectorAll<HTMLButtonElement>('.menu-item:not(:disabled)') ?? []),
    ].filter((button) => button.closest('.menu-list') === ref.current)
    // Đang ở chữ (i) thì tính như đang ở mục của nó.
    const info = document.activeElement?.closest('.info-tip') ?? null
    const at = buttons.indexOf(
      (info?.previousElementSibling ?? document.activeElement) as HTMLButtonElement,
    )
    const move = (i: number): void => {
      event.preventDefault()
      buttons[(i + buttons.length) % buttons.length]?.focus()
    }
    if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at < 0 ? buttons.length - 1 : at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(buttons.length - 1)
    else if (event.key === 'ArrowLeft' && info) move(at)
    else if (event.key === 'ArrowRight') {
      const tip = buttons[at]?.parentElement?.querySelector<HTMLButtonElement>(
        ':scope.menu-row > .info-tip > button',
      )
      if (tip) {
        event.preventDefault()
        tip.focus()
        return
      }
      const parent = items.find((item) => item.children && keyOf(item) === buttons[at]?.dataset.key)
      if (!parent) return
      event.preventDefault()
      openSub(keyOf(parent), true)
    } else if (event.key === 'Escape') {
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
      {items.map((item) => {
        const key = keyOf(item)
        const expanded = item.children !== undefined && sub?.key === key
        const button = (
          <button
            type="button"
            role="menuitem"
            data-key={key}
            aria-keyshortcuts={item.shortcut}
            aria-description={item.info?.text}
            aria-haspopup={item.children ? 'menu' : undefined}
            aria-expanded={item.children ? expanded : undefined}
            className={`menu-item${item.danger ? ' menu-item-danger' : ''}`}
            disabled={item.disabled}
            onMouseEnter={() => enter(item)}
            onMouseLeave={() => {
              // Chỉ rê ngang qua: đừng mở. Bảng con đang mở thì giữ (chuột đang trên đường sang đó).
              if (!sub) clearTimeout(timer.current)
            }}
            onClick={() => {
              if (item.children) {
                openSub(key, true)
                return
              }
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
            {item.children && (
              <span className="menu-item-more" aria-hidden="true">
                <ChevronRightIcon />
              </span>
            )}
          </button>
        )
        return (
          <Fragment key={key}>
            {item.separator && <div className="menu-separator" role="separator" />}
            {item.info ? (
              <div className="menu-row" role="none">
                {button}
                <InfoTip label={item.info.label} text={item.info.text} tabStop={false} />
              </div>
            ) : (
              button
            )}
            {expanded && item.children && (
              <Submenu
                label={item.label}
                items={item.children}
                focus={sub.focus}
                onEnter={() => clearTimeout(timer.current)}
                onBack={() => setSub(null)}
                onClose={onClose}
              />
            )}
          </Fragment>
        )
      })}
    </div>
  )
}

const keyOf = (item: MenuEntry): string => item.key ?? item.label

interface SubmenuProps {
  label: string
  items: MenuEntry[]
  focus: boolean
  onEnter: () => void
  /** Đóng riêng bảng con. */
  onBack: () => void
  /** Đóng cả menu. */
  onClose: () => void
}

/** Bảng con, nằm trong phần tử của menu lớn, ngay sau mục cha. */
function Submenu({ label, items, focus, onEnter, onBack, onClose }: SubmenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  const parent = (): HTMLElement | null =>
    (ref.current?.previousElementSibling as HTMLElement | null) ?? null

  useLayoutEffect(() => {
    const el = ref.current
    const item = el?.previousElementSibling
    if (!el || !item) return
    const place = (): void => {
      const pos = placeSubmenu(
        item.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      )
      el.style.left = `${pos.left}px`
      el.style.top = `${pos.top}px`
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [])

  useEffect(() => {
    if (focus)
      ref.current
        ?.querySelector<HTMLButtonElement>('button:not(:disabled)')
        ?.focus({ preventScroll: true })
  }, [focus])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const buttons = [
      ...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
    ]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    // Phím trong bảng con không tới menu lớn; phím lạ thì cứ đi tiếp như thường.
    const take = (): void => {
      event.preventDefault()
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
    }
    const move = (i: number): void => {
      take()
      buttons[(i + buttons.length) % buttons.length]?.focus()
    }
    if (event.key === 'ArrowDown') move(at + 1)
    else if (event.key === 'ArrowUp') move(at < 0 ? buttons.length - 1 : at - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(buttons.length - 1)
    else if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      take()
      parent()?.focus()
      onBack()
    } else if (event.key === 'ArrowRight') take()
  }

  return (
    <div
      ref={ref}
      className="menu-list submenu"
      role="menu"
      aria-label={label}
      onKeyDown={onKeyDown}
      onMouseEnter={onEnter}
    >
      {items.map((item) => (
        <Fragment key={keyOf(item)}>
          {item.separator && <div className="menu-separator" role="separator" />}
          <button
            type="button"
            role="menuitem"
            className={`menu-item${item.danger ? ' menu-item-danger' : ''}`}
            disabled={item.disabled}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
          >
            {item.icon}
            {item.label}
          </button>
        </Fragment>
      ))}
    </div>
  )
}

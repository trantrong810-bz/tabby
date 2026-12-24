import type { PageShortcut } from '../shared/ipc-contract'

/** Phím tắt app bắt từ trang web của tab (before-input-event), xem src/main/index.ts. */
export interface ShortcutInput {
  type: string
  key: string
  control: boolean
  meta: boolean
  alt: boolean
  shift: boolean
}

/** Ctrl+K (Cmd+K trên macOS) lúc nhấn xuống, không kèm Alt/Shift. */
export function isPaletteShortcut(input: ShortcutInput): boolean {
  return (
    input.type === 'keyDown' &&
    input.key.toLowerCase() === 'k' &&
    (input.control || input.meta) &&
    !input.alt &&
    !input.shift
  )
}

/** Ctrl+L (Cmd+L), F6 hoặc Alt+D lúc nhấn xuống: nhảy vào ô địa chỉ như Chrome. */
export function isAddressBarShortcut(input: ShortcutInput): boolean {
  if (input.type !== 'keyDown') return false
  const key = input.key.toLowerCase()
  if (key === 'f6') return !input.control && !input.meta && !input.alt && !input.shift
  if (key === 'l') return (input.control || input.meta) && !input.alt && !input.shift
  if (key === 'd') return input.alt && !input.control && !input.meta && !input.shift
  return false
}

/** Phím tắt tab trang như Chrome: Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+Shift+T. */
export function pageShortcut(input: ShortcutInput): PageShortcut | null {
  if (input.type !== 'keyDown' || input.alt) return null
  const key = input.key.toLowerCase()
  if (input.control || input.meta) {
    if (key === 't') return input.shift ? 'reopenPage' : 'newPage'
    if (key === 'w' && !input.shift) return 'closePage'
  }
  if (input.control && !input.meta && key === 'tab') {
    return input.shift ? 'previousPage' : 'nextPage'
  }
  return null
}

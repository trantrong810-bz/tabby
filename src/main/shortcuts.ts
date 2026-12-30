import type { PageShortcut } from '../shared/ipc-contract'

/** Phím tắt app bắt từ trang web của tab (before-input-event), xem src/main/shortcuts-setup.ts. */
export interface ShortcutInput {
  type: string
  key: string
  /** Phím vật lý, vd `Digit1`; bàn phím Việt, Pháp gõ hàng số ra chữ khác. */
  code?: string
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

/** Chữ số 1–9 của hàng số: lấy từ `key`, không được thì từ `code` (`Digit1`…`Digit9`, bỏ `Numpad…`). */
function digitOf(input: ShortcutInput): string | null {
  if (/^[1-9]$/.test(input.key)) return input.key
  return /^Digit([1-9])$/.exec(input.code ?? '')?.[1] ?? null
}

/** Chữ số 1–8 chọn tab tương ứng, số 9 chọn tab cuối. */
const PAGE_BY_DIGIT: Readonly<Record<string, PageShortcut>> = {
  '1': 'page1',
  '2': 'page2',
  '3': 'page3',
  '4': 'page4',
  '5': 'page5',
  '6': 'page6',
  '7': 'page7',
  '8': 'page8',
  '9': 'lastPage',
}

/**
 * Phím tắt trang như Chrome: Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+Shift+T,
 * Ctrl+R/Ctrl+Shift+R, F5/Shift+F5/Ctrl+F5, Ctrl+1…8, Ctrl+9,
 * Alt+←/→/Home (quay lại, tiến tới, về trang chủ).
 */
export function pageShortcut(input: ShortcutInput): PageShortcut | null {
  if (input.type !== 'keyDown') return null
  const key = input.key.toLowerCase()

  // Alt, không kèm Ctrl/Cmd/Shift: quay lại, tiến tới, về trang chủ.
  if (input.alt) {
    if (input.control || input.meta || input.shift) return null
    if (key === 'arrowleft') return 'goBack'
    if (key === 'arrowright') return 'goForward'
    if (key === 'home') return 'goHome'
    return null
  }

  // F5: tải lại; kèm Ctrl hoặc Shift: tải lại bỏ qua bộ nhớ đệm.
  if (key === 'f5') return input.control || input.shift ? 'hardReload' : 'reload'

  if (input.control || input.meta) {
    if (key === 'r') return input.shift ? 'hardReload' : 'reload'
    if (key === 't') return input.shift ? 'reopenPage' : 'newPage'
    if (key === 'w' && !input.shift) return 'closePage'
    if (!input.shift) {
      const digit = digitOf(input)
      if (digit) return PAGE_BY_DIGIT[digit] ?? null
    }
  }

  if (input.control && !input.meta && key === 'tab') {
    return input.shift ? 'previousPage' : 'nextPage'
  }

  return null
}

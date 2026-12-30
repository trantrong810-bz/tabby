// Nội dung menu chuột phải trong trang web (docs/plans/menu-chuot-phai-trong-trang.md).
// Không phụ thuộc Electron để test được; page-menu-setup.ts hiện menu và làm việc.

import { isWebUrl } from './partitions'

type Lang = 'vi' | 'en'

/** Phần của `ContextMenuParams` (Electron) mà menu dùng. */
export interface PageMenuParams {
  linkURL: string
  srcURL: string
  mediaType: string
  hasImageContents: boolean
  selectionText: string
  isEditable: boolean
  formControlType: string
  editFlags: {
    canUndo: boolean
    canRedo: boolean
    canCut: boolean
    canCopy: boolean
    canPaste: boolean
    canSelectAll: boolean
  }
}

export interface PageMenuState {
  canGoBack: boolean
  canGoForward: boolean
  /** Trang http/https; trang báo lỗi, cửa sổ mã nguồn thì không lưu, không xem mã nguồn được. */
  isWebPage: boolean
  /** Địa chỉ trang vừa một mã QR. */
  canQr: boolean
}

export type PageMenuAction =
  | 'openLink'
  | 'saveLink'
  | 'copyLink'
  | 'openMedia'
  | 'saveMedia'
  | 'copyImage'
  | 'copyMediaAddress'
  | 'lens'
  | 'undo'
  | 'redo'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'pastePlain'
  | 'selectAll'
  | 'search'
  | 'translateText'
  | 'askGemini'
  | 'back'
  | 'forward'
  | 'reload'
  | 'savePage'
  | 'print'
  | 'qrCode'
  | 'reader'
  | 'viewSource'
  | 'inspect'

export interface PageMenuEntry {
  action: PageMenuAction
  label: string
  enabled: boolean
  /** Phím tắt hiện bên phải, chỉ để nhắc. */
  accelerator?: string
}
export type PageMenuItem = PageMenuEntry | 'separator'

type Translate = (vi: string, en: string) => string

const SEARCH_LIMIT = 500
const TRANSLATE_LIMIT = 1500
const LABEL_LIMIT = 30
const FETCH_LIMIT = 2000

const entry = (
  action: PageMenuAction,
  label: string,
  enabled = true,
  accelerator?: string,
): PageMenuEntry => ({ action, label, enabled, ...(accelerator ? { accelerator } : {}) })

/** Cắt theo ký tự (code point) để không xé đôi emoji. */
const take = (text: string, limit: number): string => Array.from(text).slice(0, limit).join('')

const oneLine = (text: string): string => text.trim().replace(/\s+/g, ' ')

function linkGroup(linkURL: string, t: Translate): PageMenuEntry[] {
  if (!linkURL) return []
  const copy = entry('copyLink', t('Chép địa chỉ link', 'Copy link address'))
  if (!isWebUrl(linkURL)) return [copy]
  return [
    entry('openLink', t('Mở link trong tab mới', 'Open link in new tab')),
    entry('saveLink', t('Lưu link', 'Save link')),
    copy,
  ]
}

function mediaGroup(params: PageMenuParams, t: Translate): PageMenuEntry[] {
  const { mediaType, srcURL } = params
  const names: Record<string, [string, string]> = {
    image: ['ảnh', 'image'],
    video: ['video', 'video'],
    audio: ['âm thanh', 'audio'],
  }
  const name = names[mediaType]
  if (!name || !srcURL) return []
  const [vi, en] = name
  const items: PageMenuEntry[] = []
  // blob: và data: không mở được trong tab.
  if (isWebUrl(srcURL)) {
    items.push(entry('openMedia', t(`Mở ${vi} trong tab mới`, `Open ${en} in new tab`)))
  }
  items.push(entry('saveMedia', t(`Lưu ${vi}`, `Save ${en}`)))
  if (mediaType === 'image') {
    items.push(entry('copyImage', t('Chép ảnh', 'Copy image'), params.hasImageContents))
  }
  items.push(entry('copyMediaAddress', t(`Chép địa chỉ ${vi}`, `Copy ${en} address`)))
  if (mediaType === 'image') {
    // Ảnh hỏng không chép được, nhưng địa chỉ web thì Google tự tải.
    const usable = params.hasImageContents || isWebUrl(srcURL)
    items.push(
      entry('lens', t('Tìm ảnh bằng Google Lens', 'Search image with Google Lens'), usable),
    )
  }
  return items
}

function editGroup(flags: PageMenuParams['editFlags'], t: Translate): PageMenuEntry[][] {
  return [
    [
      entry('undo', t('Hoàn tác', 'Undo'), flags.canUndo, 'Ctrl+Z'),
      entry('redo', t('Làm lại', 'Redo'), flags.canRedo, 'Ctrl+Y'),
    ],
    [
      entry('cut', t('Cắt', 'Cut'), flags.canCut, 'Ctrl+X'),
      entry('copy', t('Chép', 'Copy'), flags.canCopy, 'Ctrl+C'),
      entry('paste', t('Dán', 'Paste'), flags.canPaste, 'Ctrl+V'),
      entry(
        'pastePlain',
        t('Dán không định dạng', 'Paste as plain text'),
        flags.canPaste,
        'Ctrl+Shift+V',
      ),
      entry('selectAll', t('Chọn tất cả', 'Select all'), flags.canSelectAll, 'Ctrl+A'),
    ],
  ]
}

function selectionGroup(text: string, t: Translate): PageMenuEntry[] {
  const chars = Array.from(text)
  const short = chars.length > LABEL_LIMIT ? `${take(text, LABEL_LIMIT)}…` : text
  // Menu Windows coi một dấu & là phím gạch chân.
  const shown = short.replace(/&/g, '&&')
  return [
    entry('search', t(`Tìm “${shown}” trên Google`, `Search Google for “${shown}”`)),
    entry('translateText', t('Dịch bằng Google Dịch', 'Translate with Google Translate')),
    entry('askGemini', t('Hỏi Gemini về đoạn này', 'Ask Gemini about this text')),
  ]
}

function pageGroups(state: PageMenuState, t: Translate): PageMenuEntry[][] {
  return [
    [
      entry('back', t('Quay lại', 'Back'), state.canGoBack, 'Alt+Left'),
      entry('forward', t('Tiến tới', 'Forward'), state.canGoForward, 'Alt+Right'),
      entry('reload', t('Tải lại', 'Reload'), true, 'Ctrl+R'),
    ],
    [
      entry('savePage', t('Lưu trang', 'Save page'), state.isWebPage, 'Ctrl+S'),
      entry('print', t('In…', 'Print…'), true, 'Ctrl+P'),
    ],
    [
      entry('qrCode', t('Tạo mã QR cho trang này', 'Create QR code for this page'), state.canQr),
      entry('reader', t('Mở ở chế độ đọc', 'Open in reading mode'), state.isWebPage),
      entry(
        'askGemini',
        t('Hỏi Gemini về trang này', 'Ask Gemini about this page'),
        state.isWebPage,
      ),
    ],
  ]
}

export function pageMenu(params: PageMenuParams, state: PageMenuState, lang: Lang): PageMenuItem[] {
  const t: Translate = (vi, en) => (lang === 'vi' ? vi : en)
  const link = linkGroup(params.linkURL, t)
  const media = mediaGroup(params, t)
  const selection = oneLine(params.selectionText)
  const onPage = !link.length && !media.length && !selection && !params.isEditable

  const groups = [link, media]
  if (params.isEditable) groups.push(...editGroup(params.editFlags, t))
  else if (selection) groups.push([entry('copy', t('Chép', 'Copy'), true, 'Ctrl+C')])
  // Không đưa chữ trong ô mật khẩu ra ngoài.
  if (selection && params.formControlType !== 'input-password') {
    const found = selectionGroup(selection, t)
    // Ngoài ô nhập, Chép nằm cùng nhóm với tìm và dịch.
    if (params.isEditable) groups.push(found)
    else groups[groups.length - 1]?.push(...found)
  }
  if (onPage) groups.push(...pageGroups(state, t))

  const last = [entry('inspect', t('Kiểm tra', 'Inspect'))]
  if (onPage) {
    const source = t('Xem mã nguồn trang', 'View page source')
    last.unshift(entry('viewSource', source, state.isWebPage, 'Ctrl+U'))
  }
  groups.push(last)

  return groups
    .filter((group) => group.length > 0)
    .flatMap((group, i): PageMenuItem[] => (i ? ['separator', ...group] : group))
}

/** Địa chỉ tìm chữ đang chọn trên Google. */
export function searchUrl(text: string): string {
  const query = take(oneLine(text), SEARCH_LIMIT)
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`
}

/** Địa chỉ Google Dịch cho chữ đang chọn, dịch sang ngôn ngữ của app. */
export function translateUrl(text: string, lang: Lang): string {
  const query = take(text.trim(), TRANSLATE_LIMIT)
  return `https://translate.google.com/?sl=auto&tl=${lang}&op=translate&text=${encodeURIComponent(query)}`
}

/** Trang kết quả Google Lens cho ảnh ở địa chỉ `src`. */
export function lensUrl(src: string): string {
  return `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(src)}`
}

/**
 * Máy chủ Google có thể tải địa chỉ này không: http/https, không quá 2.000 ký tự, tên miền thật (không
 * phải địa chỉ IP, tên máy trong mạng nhà, `.local`, `.localhost`).
 */
export function googleCanFetch(src: string): boolean {
  if (!isWebUrl(src) || src.length > FETCH_LIMIT) return false
  let host: string
  try {
    host = new URL(src).hostname.replace(/\.$/, '')
  } catch {
    return false
  }
  // URL đã chuẩn hóa mọi dạng viết IPv4 về bốn số.
  if (!host.includes('.') || host.startsWith('[') || /^\d+(\.\d+){3}$/.test(host)) return false
  return !/\.(local|localhost|lan|internal)$/.test(host)
}

/** Tên file khi lưu trang hoặc mã QR: tiêu đề, không có thì tên miền. */
export function pageFileName(title: string, url: string, ext = 'mhtml'): string {
  let host = ''
  try {
    host = new URL(url).hostname
  } catch {
    // Địa chỉ hỏng thì dùng tên mặc định.
  }
  const name = title.trim().replace(/[/\\]+/g, '_') || host || 'page'
  return `${name}.${ext}`
}

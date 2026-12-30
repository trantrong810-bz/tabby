import { describe, expect, it } from 'vitest'
import {
  pageFileName,
  pageMenu,
  searchUrl,
  translateUrl,
  type PageMenuEntry,
  type PageMenuItem,
  type PageMenuParams,
} from './page-menu'

const NO_EDIT = {
  canUndo: false,
  canRedo: false,
  canCut: false,
  canCopy: false,
  canPaste: false,
  canSelectAll: true,
}
const params = (patch: Partial<PageMenuParams> = {}): PageMenuParams => ({
  linkURL: '',
  srcURL: '',
  mediaType: 'none',
  hasImageContents: false,
  selectionText: '',
  isEditable: false,
  formControlType: 'none',
  editFlags: NO_EDIT,
  ...patch,
})
const STATE = { canGoBack: true, canGoForward: false, isWebPage: true }
const names = (items: PageMenuItem[]): string[] =>
  items.map((item) => (item === 'separator' ? '-' : item.action))
const find = (items: PageMenuItem[], action: string): PageMenuEntry | undefined =>
  items.find((item): item is PageMenuEntry => item !== 'separator' && item.action === action)
const menu = (patch: Partial<PageMenuParams> = {}, state = STATE, lang: 'vi' | 'en' = 'vi') =>
  pageMenu(params(patch), state, lang)

const IMAGE = { mediaType: 'image', srcURL: 'https://a.vn/x.png', hasImageContents: true }

describe('pageMenu', () => {
  it('offers page actions on an empty spot, with their shortcuts', () => {
    const items = menu()
    expect(names(items)).toEqual([
      'back',
      'forward',
      'reload',
      '-',
      'savePage',
      'print',
      '-',
      'viewSource',
      'inspect',
    ])
    expect(items.filter((item) => item !== 'separator')).toEqual([
      { action: 'back', label: 'Quay lại', enabled: true, accelerator: 'Alt+Left' },
      { action: 'forward', label: 'Tiến tới', enabled: false, accelerator: 'Alt+Right' },
      { action: 'reload', label: 'Tải lại', enabled: true, accelerator: 'Ctrl+R' },
      { action: 'savePage', label: 'Lưu trang', enabled: true, accelerator: 'Ctrl+S' },
      { action: 'print', label: 'In…', enabled: true, accelerator: 'Ctrl+P' },
      { action: 'viewSource', label: 'Xem mã nguồn trang', enabled: true, accelerator: 'Ctrl+U' },
      { action: 'inspect', label: 'Kiểm tra', enabled: true },
    ])
  })

  it('speaks English', () => {
    const labels = menu({}, STATE, 'en').map((item) => (item === 'separator' ? '-' : item.label))
    expect(labels).toEqual([
      'Back',
      'Forward',
      'Reload',
      '-',
      'Save page',
      'Print…',
      '-',
      'View page source',
      'Inspect',
    ])
  })

  it('cannot save or show the source of an error page', () => {
    const items = menu({}, { ...STATE, isWebPage: false })
    expect(find(items, 'savePage')?.enabled).toBe(false)
    expect(find(items, 'viewSource')?.enabled).toBe(false)
    expect(find(items, 'reload')?.enabled).toBe(true)
  })

  it('offers link actions on a link', () => {
    const items = menu({ linkURL: 'https://a.vn/' })
    expect(names(items)).toEqual(['openLink', 'saveLink', 'copyLink', '-', 'inspect'])
    expect(find(items, 'openLink')?.label).toBe('Mở link trong tab mới')
    expect(find(items, 'saveLink')?.label).toBe('Lưu link')
    expect(find(items, 'copyLink')?.label).toBe('Chép địa chỉ link')
  })

  it.each(['mailto:a@b.vn', 'tel:123', 'javascript:void(0)', 'file:///C:/x', 'not a url'])(
    'only copies %s',
    (linkURL) => {
      expect(names(menu({ linkURL }))).toEqual(['copyLink', '-', 'inspect'])
    },
  )

  it('offers image actions, after the link when the image is a link', () => {
    const items = menu({ ...IMAGE, linkURL: 'https://a.vn/' })
    expect(names(items)).toEqual([
      'openLink',
      'saveLink',
      'copyLink',
      '-',
      'openMedia',
      'saveMedia',
      'copyImage',
      'copyMediaAddress',
      '-',
      'inspect',
    ])
    expect(find(items, 'openMedia')?.label).toBe('Mở ảnh trong tab mới')
    expect(find(items, 'saveMedia')?.label).toBe('Lưu ảnh')
    expect(find(items, 'copyImage')).toMatchObject({ label: 'Chép ảnh', enabled: true })
    expect(find(items, 'copyMediaAddress')?.label).toBe('Chép địa chỉ ảnh')
    expect(find(menu({ ...IMAGE, hasImageContents: false }), 'copyImage')?.enabled).toBe(false)
  })

  it.each(['blob:https://a.vn/1', 'data:image/png;base64,AA'])(
    'saves and copies %s but does not open it in a tab',
    (srcURL) => {
      expect(names(menu({ ...IMAGE, srcURL }))).toEqual([
        'saveMedia',
        'copyImage',
        'copyMediaAddress',
        '-',
        'inspect',
      ])
    },
  )

  it('offers video and audio actions, without copying pixels', () => {
    const video = menu({ mediaType: 'video', srcURL: 'https://a.vn/x.mp4' })
    expect(names(video)).toEqual(['openMedia', 'saveMedia', 'copyMediaAddress', '-', 'inspect'])
    expect(find(video, 'saveMedia')?.label).toBe('Lưu video')
    const audio = menu({ mediaType: 'audio', srcURL: 'https://a.vn/x.mp3' })
    expect(find(audio, 'saveMedia')?.label).toBe('Lưu âm thanh')
  })

  it('treats media without an address as the page', () => {
    expect(names(menu({ mediaType: 'video' }))).toContain('reload')
    expect(names(menu({ mediaType: 'canvas' }))).toContain('reload')
  })

  it('offers copy, search and translate on selected text', () => {
    const items = menu({
      selectionText: '  xin   chào\nbạn ',
      editFlags: { ...NO_EDIT, canCopy: true },
    })
    expect(names(items)).toEqual(['copy', 'search', 'translateText', '-', 'inspect'])
    expect(find(items, 'copy')).toEqual({
      action: 'copy',
      label: 'Chép',
      enabled: true,
      accelerator: 'Ctrl+C',
    })
    expect(find(items, 'search')?.label).toBe('Tìm “xin chào bạn” trên Google')
    expect(find(items, 'translateText')?.label).toBe('Dịch bằng Google Dịch')
  })

  it('shortens long selections and keeps ampersands visible in the label', () => {
    const long = find(menu({ selectionText: 'a'.repeat(100) }), 'search')?.label
    expect(long).toBe(`Tìm “${'a'.repeat(30)}…” trên Google`)
    // Trong menu của Windows, một dấu & là phím gạch chân.
    expect(find(menu({ selectionText: 'R&D' }), 'search')?.label).toBe('Tìm “R&&D” trên Google')
  })

  it('ignores a selection of only spaces', () => {
    expect(names(menu({ selectionText: ' \n ' }))).toContain('reload')
  })

  it('offers editing in a text box, by what the page allows', () => {
    const items = menu({
      isEditable: true,
      formControlType: 'input-text',
      editFlags: { ...NO_EDIT, canUndo: true, canPaste: true },
    })
    expect(names(items)).toEqual([
      'undo',
      'redo',
      '-',
      'cut',
      'copy',
      'paste',
      'pastePlain',
      'selectAll',
      '-',
      'inspect',
    ])
    const enabled = items.flatMap((i) => (i !== 'separator' && i.enabled ? [i.action] : []))
    expect(enabled).toEqual(['undo', 'paste', 'pastePlain', 'selectAll', 'inspect'])
    expect(items.flatMap((i) => (i === 'separator' ? [] : [[i.label, i.accelerator]]))).toEqual([
      ['Hoàn tác', 'Ctrl+Z'],
      ['Làm lại', 'Ctrl+Y'],
      ['Cắt', 'Ctrl+X'],
      ['Chép', 'Ctrl+C'],
      ['Dán', 'Ctrl+V'],
      ['Dán không định dạng', 'Ctrl+Shift+V'],
      ['Chọn tất cả', 'Ctrl+A'],
      ['Kiểm tra', undefined],
    ])
  })

  it('searches text selected in a text box, with one Copy, but never in a password box', () => {
    const box = { isEditable: true, selectionText: 'abc' }
    expect(names(menu({ ...box, formControlType: 'text-area' }))).toEqual([
      'undo',
      'redo',
      '-',
      'cut',
      'copy',
      'paste',
      'pastePlain',
      'selectAll',
      '-',
      'search',
      'translateText',
      '-',
      'inspect',
    ])
    expect(names(menu({ ...box, formControlType: 'input-password' }))).not.toContain('search')
    expect(names(menu({ ...box, formControlType: 'input-password' }))).not.toContain(
      'translateText',
    )
  })
})

describe('addresses', () => {
  it('searches and translates the selected text', () => {
    expect(searchUrl(' xin  chào & bạn ')).toBe(
      'https://www.google.com/search?q=xin%20ch%C3%A0o%20%26%20b%E1%BA%A1n',
    )
    expect(translateUrl('xin\nchào', 'en')).toBe(
      'https://translate.google.com/?sl=auto&tl=en&op=translate&text=xin%0Ach%C3%A0o',
    )
  })

  it('cuts very long text without breaking a character', () => {
    // Google từ chối địa chỉ quá dài: tìm 500 ký tự, dịch 1.500 ký tự.
    expect(new URL(searchUrl('😀'.repeat(2000))).searchParams.get('q')).toBe('😀'.repeat(500))
    expect(new URL(translateUrl('😀'.repeat(2000), 'vi')).searchParams.get('text')).toBe(
      '😀'.repeat(1500),
    )
  })
})

describe('pageFileName', () => {
  it('uses the title, keeping text around slashes', () => {
    expect(pageFileName('Tin 1/2 | Báo', 'https://a.vn/x')).toBe('Tin 1_2 | Báo.mhtml')
    expect(pageFileName('C:\\x', 'https://a.vn/x')).toBe('C:_x.mhtml')
  })

  it('falls back to the host', () => {
    expect(pageFileName('  ', 'https://a.vn/x')).toBe('a.vn.mhtml')
    expect(pageFileName('', 'nope')).toBe('page.mhtml')
  })
})

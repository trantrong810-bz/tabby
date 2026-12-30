// Nối type-icons.ts với Electron (ui-dot-3). CHỈ CLAUDE sửa: mạng, hộp chọn file, giải mã ảnh.
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { dialog, nativeImage, session, type BrowserWindow } from 'electron'
import type { Repository } from '../shared/ipc-contract'
import { ValidationError } from '../shared/validation'
import type { TypeIconsController } from './ipc/types'
import {
  faviconFor,
  faviconFromPage,
  isPublicWebUrl,
  MAX_HTML_BYTES,
  MAX_ICON_BYTES,
  pngFromIco,
  type IconFetchDeps,
} from './type-icons'

const FETCH_TIMEOUT_MS = 8000
const MAX_REDIRECTS = 3
const ICON_SIZE = 64

/** File ICO bắt đầu bằng 00 00 01 00. */
function isIco(bytes: Uint8Array): boolean {
  return bytes.length > 6 && bytes[0] === 0 && bytes[1] === 0 && bytes[2] === 1 && bytes[3] === 0
}

/**
 * Giải mã ảnh (PNG, JPEG, ICO) và thu về PNG 64×64 data URL; null nếu không phải ảnh.
 * `createFromBuffer` không đọc được ICO, nên ICO được ghi ra file tạm rồi đọc bằng `createFromPath`.
 */
export async function iconToPng(bytes: Uint8Array): Promise<string | null> {
  let image = nativeImage.createFromBuffer(Buffer.from(bytes))
  if (image.isEmpty() && isIco(bytes)) {
    // ICO chứa PNG (favicon Gmail…): lấy thẳng bản PNG lớn nhất.
    const png = pngFromIco(bytes)
    if (png) image = nativeImage.createFromBuffer(Buffer.from(png))
  }
  if (image.isEmpty() && isIco(bytes)) {
    const dir = await mkdtemp(join(tmpdir(), 'tabby-icon-'))
    try {
      const file = join(dir, 'icon.ico')
      await writeFile(file, bytes)
      image = nativeImage.createFromPath(file)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }
  if (image.isEmpty()) return null
  const png = image.resize({ width: ICON_SIZE, height: ICON_SIZE, quality: 'best' }).toPNG()
  return `data:image/png;base64,${png.toString('base64')}`
}

/** Tải tối đa `maxBytes`, tự đi theo chuyển hướng (kiểm tra từng địa chỉ là công khai), có giới hạn giờ. */
async function limitedFetch(url: string, maxBytes: number): Promise<Uint8Array | null> {
  return (await limitedFetchPage(url, maxBytes))?.bytes ?? null
}

/** Như limitedFetch, kèm địa chỉ cuối cùng sau chuyển hướng. */
async function limitedFetchPage(
  url: string,
  maxBytes: number,
): Promise<{ bytes: Uint8Array; url: string } | null> {
  // Phiên riêng trong bộ nhớ: không có cookie hay đăng nhập của tài khoản nào.
  const ses = session.fromPartition('tabby-favicons')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    let current = url
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isPublicWebUrl(current)) return null
      const res = await ses.fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        credentials: 'omit',
      })
      if (res.status >= 300 && res.status < 400) {
        const next = res.headers.get('location')
        if (!next) return null
        current = new URL(next, current).toString()
        continue
      }
      if (!res.ok || !res.body) return null
      const declared = Number(res.headers.get('content-length') ?? '0')
      if (declared > maxBytes) return null
      const reader = (res.body as ReadableStream<Uint8Array>).getReader()
      const chunks: Uint8Array[] = []
      let total = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > maxBytes) {
          await reader.cancel()
          return null
        }
        chunks.push(value)
      }
      const out = new Uint8Array(total)
      let offset = 0
      for (const c of chunks) {
        out.set(c, offset)
        offset += c.byteLength
      }
      return { bytes: out, url: current }
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const fetchDeps: IconFetchDeps = {
  fetchText: async (url) => {
    const page = await limitedFetchPage(url, MAX_HTML_BYTES)
    return page ? { text: new TextDecoder().decode(page.bytes), url: page.url } : null
  },
  fetchBytes: (url) => limitedFetch(url, MAX_ICON_BYTES),
  toPngDataUrl: iconToPng,
}

export interface TypeIconsSetup extends TypeIconsController {
  /** Trang của tài khoản báo favicon: dùng làm icon tự động nếu loại chưa có. */
  fromPage(accountId: number, urls: string[]): void
  /** Lấy favicon cho mọi loại chưa có (lúc mở app). */
  fillMissing(): void
}

export function setupTypeIcons(
  win: BrowserWindow,
  repo: Repository,
  notifyDataChanged: () => void,
): TypeIconsSetup {
  const pending = new Set<number>()

  const save = (typeId: number, png: string | null): void => {
    if (!png) return
    repo.setAccountTypeAutoIcon(typeId, png)
    notifyDataChanged()
  }

  const refresh = (typeId: number): void => {
    const type = repo.listAccountTypes().find((t) => t.id === typeId)
    if (!type || pending.has(typeId)) return
    pending.add(typeId)
    void faviconFor(type.homeUrl, fetchDeps)
      .then((png) => save(typeId, png))
      .finally(() => pending.delete(typeId))
  }

  return {
    refresh,
    async pickFile() {
      const parent = win.isDestroyed() ? undefined : win
      const options = {
        properties: ['openFile' as const],
        filters: [{ name: 'Ảnh / Images', extensions: ['png', 'jpg', 'jpeg', 'ico'] }],
      }
      const result = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options)
      const path = result.filePaths[0]
      if (result.canceled || !path) return null
      if ((await stat(path)).size > MAX_ICON_BYTES) {
        throw new ValidationError('icon', 'file must be at most 512 KB')
      }
      const png = await iconToPng(await readFile(path))
      if (!png) throw new ValidationError('icon', 'file is not a supported image')
      return png
    },
    fromPage(accountId, urls) {
      const account = repo.listAccounts().find((a) => a.id === accountId)
      if (!account) return
      const type = repo.listAccountTypes().find((t) => t.id === account.typeId)
      if (!type || type.autoIcon !== null || pending.has(type.id)) return
      pending.add(type.id)
      void faviconFromPage(urls, fetchDeps)
        .then((png) => save(type.id, png))
        .finally(() => pending.delete(type.id))
    },
    fillMissing() {
      for (const type of repo.listAccountTypes()) {
        if (type.autoIcon === null) refresh(type.id)
      }
    },
  }
}

// Tải file từ trang web của mọi tài khoản: tự lưu vào Downloads\Tabby\ (không hỏi nơi lưu),
// tên `ID_tên gốc`, một danh sách tải chung, không giới hạn số dòng (chủ dự án, 2027-01-02).
import type { DatabaseSync } from 'node:sqlite'
import { basename, extname, join } from 'node:path'
import { NotFoundError } from '../shared/ipc-contract'
import type { ListChange } from '../shared/list-change'
import type { DownloadEntry, DownloadState } from '../shared/types'

/** Gửi tiến độ cho giao diện tối đa mỗi bấy nhiêu ms. */
export const PUBLISH_THROTTLE_MS = 500
const MAX_NAME = 180

/**
 * Đuôi file chạy được hoặc có thể chạy lệnh trên Windows: mở phải xác nhận.
 * Theo danh sách "dangerous file types" của Chromium, rút gọn cho Windows.
 */
const DANGEROUS_EXT = new Set([
  'exe',
  'msi',
  'msix',
  'msixbundle',
  'appx',
  'appxbundle',
  'msp',
  'com',
  'scr',
  'pif',
  'cpl',
  'bat',
  'cmd',
  'ps1',
  'psm1',
  'psd1',
  'ps1xml',
  'vbs',
  'vbe',
  'js',
  'jse',
  'wsf',
  'wsh',
  'hta',
  'jar',
  'lnk',
  'url',
  'reg',
  'inf',
  'scf',
  'application',
  'gadget',
  'appref-ms',
  'settingcontent-ms',
  'dll',
  'sys',
  'chm',
  'iso',
  'img',
  'vhd',
  'vhdx',
  'xll',
  'mst',
])

export function isDangerousFile(name: string): boolean {
  return DANGEROUS_EXT.has(extname(name).slice(1).toLowerCase())
}

const RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i

/** Tên file hợp lệ trên Windows: bỏ ký tự cấm, dấu chấm/khoảng trắng cuối, tên dành riêng; tối đa 180 ký tự. */
export function sanitizeFileName(name: string): string {
  let s = basename(name.replace(/\\/g, '/'))
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/, '')
    .trim()
  if (s === '' || s === '.' || s === '..') s = 'download'
  const ext = extname(s)
  let stem = ext ? s.slice(0, -ext.length) : s
  if (RESERVED.test(stem)) stem = `_${stem}`
  if (stem.length + ext.length > MAX_NAME) {
    const keepExt = ext.length <= 20 ? ext : ''
    const base = keepExt ? stem : stem + ext
    return base.slice(0, MAX_NAME - keepExt.length) + keepExt
  }
  return stem + ext
}

/** `12_hoadon.pdf`; không biết tài khoản thì giữ tên gốc. */
export function downloadFileName(accountId: number | null, original: string): string {
  const clean = sanitizeFileName(original)
  return accountId === null ? clean : `${accountId}_${clean}`
}

/** Đường dẫn chưa dùng: trùng thì thêm ` (1)`, ` (2)`… trước đuôi file. */
export function uniquePath(dir: string, name: string, taken: (path: string) => boolean): string {
  const ext = extname(name)
  const stem = ext ? name.slice(0, -ext.length) : name
  let candidate = join(dir, name)
  for (let n = 1; taken(candidate); n++) candidate = join(dir, `${stem} (${n})${ext}`)
  return candidate
}

/** Chỉ tên miền (link tải thường chứa token, không lưu). */
export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return ''
  }
}

/** Phần DownloadItem của Electron mà bộ quản lý dùng. */
export interface DownloadItemLike {
  getFilename(): string
  getURL(): string
  getTotalBytes(): number
  getReceivedBytes(): number
  isPaused(): boolean
  canResume(): boolean
  pause(): void
  resume(): void
  cancel(): void
  setSavePath(path: string): void
  /** false: không tạm dừng được (video tải bằng yt-dlp). */
  readonly canPause?: boolean
  on(
    event: 'updated',
    listener: (event: unknown, state: 'progressing' | 'interrupted') => void,
  ): unknown
  once(
    event: 'done',
    listener: (event: unknown, state: 'completed' | 'cancelled' | 'interrupted') => void,
  ): unknown
}

/** Session có sự kiện `will-download` (Electron `Session`). */
export interface DownloadSession {
  on(
    event: 'will-download',
    listener: (event: unknown, item: DownloadItemLike, webContents: unknown) => void,
  ): unknown
}

export interface DownloadManagerDeps {
  db: DatabaseSync
  /** Thư mục lưu (Downloads\Tabby); tạo nếu chưa có. */
  dir(): string
  ensureDir(dir: string): void
  exists(path: string): boolean
  /** Tài khoản của partition (`persist:acc-<uid>`); null nếu không tìm thấy. */
  accountOf(partition: string): { id: number; label: string } | null
  /** Chỉ các dòng vừa đổi: danh sách có thể rất dài. */
  publish(change: ListChange<DownloadEntry>): void
  /** `shell.openPath`: trả chuỗi lỗi, rỗng nếu mở được. */
  openPath(path: string): Promise<string>
  showItemInFolder(path: string): void
  now?(): Date
  setTimer?(fn: () => void, ms: number): unknown
  log?(message: string, error?: unknown): void
}

/** Mở file chạy được mà chưa xác nhận. */
export class ConfirmRequiredError extends Error {
  override name = 'ConfirmRequiredError'
}

interface Row {
  id: number
  account_id: number | null
  account_label: string
  file_name: string
  path: string
  host: string
  state: string
  received_bytes: number
  total_bytes: number
  started_at: string
  ended_at: string | null
  dangerous: number
}

const STATES: ReadonlySet<string> = new Set([
  'progressing',
  'paused',
  'completed',
  'cancelled',
  'interrupted',
])

export class DownloadManager {
  private readonly live = new Map<number, DownloadItemLike>()
  private readonly attached = new WeakSet<object>()
  private publishPending = false

  constructor(private readonly deps: DownloadManagerDeps) {
    // App tắt giữa chừng: lượt tải dở không tiếp tục được nữa.
    deps.db
      .prepare(
        "UPDATE downloads SET state = 'interrupted', ended_at = COALESCE(ended_at, ?) WHERE state IN ('progressing', 'paused')",
      )
      .run(this.stamp())
  }

  /** Bắt mọi lượt tải của session (gọi nhiều lần vẫn chỉ gắn một lần). */
  attach(ses: DownloadSession, partition: string): void {
    if (this.attached.has(ses)) return
    this.attached.add(ses)
    ses.on('will-download', (_event, item) => this.begin(item, partition))
  }

  /** Lượt tải mới: chọn sẵn nơi lưu (không hiện hộp thoại), ghi vào danh sách. */
  begin(item: DownloadItemLike, partition: string): number {
    const account = this.deps.accountOf(partition)
    const dir = this.deps.dir()
    this.deps.ensureDir(dir)
    const reserved = new Set(this.rows(true).map((r) => r.path.toLowerCase()))
    const path = uniquePath(
      dir,
      downloadFileName(account?.id ?? null, item.getFilename()),
      (p) => reserved.has(p.toLowerCase()) || this.deps.exists(p),
    )
    item.setSavePath(path)
    const fileName = basename(path)
    const result = this.deps.db
      .prepare(
        `INSERT INTO downloads (account_id, account_label, file_name, path, host, state, total_bytes, started_at, dangerous)
         VALUES (?, ?, ?, ?, ?, 'progressing', ?, ?, ?)`,
      )
      .run(
        account?.id ?? null,
        account?.label ?? '',
        fileName,
        path,
        hostOf(item.getURL()),
        Math.max(0, item.getTotalBytes()),
        this.stamp(),
        isDangerousFile(fileName) ? 1 : 0,
      )
    const id = Number(result.lastInsertRowid)
    this.live.set(id, item)
    item.on('updated', () => this.schedulePublish())
    item.once('done', (_event, state) => this.finish(id, item, state))
    this.publishRows(id)
    return id
  }

  /** Mới nhất trước; `limit` để không phải dò mọi file trên đĩa. */
  list(limit = -1): DownloadEntry[] {
    return this.rows(false, limit).map((r) => this.toEntry(r))
  }

  pause(id: number): void {
    const item = this.item(id)
    item.pause()
    this.publishRows(id)
  }

  resume(id: number): void {
    const item = this.item(id)
    if (item.canResume()) item.resume()
    this.publishRows(id)
  }

  cancel(id: number): void {
    this.item(id).cancel()
  }

  /** Mở file đã tải. File chạy được phải `confirmed` (giao diện hỏi trước). */
  async open(id: number, confirmed: boolean): Promise<void> {
    const row = this.row(id)
    if (row.state !== 'completed') throw new NotFoundError('download is not completed')
    if (!this.deps.exists(row.path)) {
      this.publishRows(id)
      throw new NotFoundError('file no longer exists')
    }
    if (row.dangerous && !confirmed)
      throw new ConfirmRequiredError('opening this file needs confirmation')
    const error = await this.deps.openPath(row.path)
    if (error) throw new Error(error)
  }

  showInFolder(id: number): void {
    const row = this.row(id)
    this.deps.showItemInFolder(this.deps.exists(row.path) ? row.path : this.deps.dir())
  }

  /** Bỏ khỏi danh sách (file trên đĩa giữ nguyên). Đang tải thì hủy trước. */
  remove(ids: readonly number[]): void {
    for (const id of ids) this.row(id)
    for (const id of ids) {
      const item = this.live.get(id)
      this.live.delete(id)
      item?.cancel()
    }
    this.deps.db
      .prepare('DELETE FROM downloads WHERE id IN (SELECT value FROM json_each(?))')
      .run(JSON.stringify(ids))
    this.publish({ rows: [], gone: [...ids] })
  }

  /** Bỏ mọi dòng đã xong/hủy/lỗi khỏi danh sách (file giữ nguyên). Trả số dòng đã bỏ. */
  clearFinished(): number {
    const ids = [...this.live.keys()]
    const gone = this.deps.db
      .prepare(
        `DELETE FROM downloads WHERE id NOT IN (${ids.map(() => '?').join(',')}) RETURNING id`,
      )
      .all(...ids)
      .map((row) => Number(row.id))
    this.publish({ rows: [], gone })
    return gone.length
  }

  /** Số lượt đang tải (kể cả tạm dừng). */
  activeCount(): number {
    return this.live.size
  }

  private finish(id: number, item: DownloadItemLike, state: DownloadState): void {
    if (!this.live.has(id)) return
    this.live.delete(id)
    this.deps.db
      .prepare(
        'UPDATE downloads SET state = ?, received_bytes = ?, total_bytes = ?, ended_at = ? WHERE id = ?',
      )
      .run(
        state,
        Math.max(0, item.getReceivedBytes()),
        Math.max(0, item.getTotalBytes()),
        this.stamp(),
        id,
      )
    this.publishRows(id)
  }

  private item(id: number): DownloadItemLike {
    const item = this.live.get(id)
    if (!item) throw new NotFoundError('download is not active')
    return item
  }

  private row(id: number): Row {
    const row = this.deps.db.prepare('SELECT * FROM downloads WHERE id = ?').get(id) as
      Row | undefined
    if (!row) throw new NotFoundError('download not found')
    return row
  }

  private rows(activeOnly: boolean, limit = -1): Row[] {
    const sql = activeOnly
      ? "SELECT * FROM downloads WHERE state IN ('progressing', 'paused') ORDER BY id DESC"
      : 'SELECT * FROM downloads ORDER BY id DESC LIMIT ?'
    const stmt = this.deps.db.prepare(sql)
    return (activeOnly ? stmt.all() : stmt.all(limit)) as unknown as Row[]
  }

  private toEntry(r: Row): DownloadEntry {
    const item = this.live.get(r.id)
    let state: DownloadState = STATES.has(r.state) ? (r.state as DownloadState) : 'interrupted'
    let received = r.received_bytes
    let total = r.total_bytes
    let canResume = false
    if (item) {
      received = Math.max(0, item.getReceivedBytes())
      total = Math.max(0, item.getTotalBytes())
      canResume = item.canResume()
      state = item.isPaused() ? 'paused' : 'progressing'
    } else if (state === 'progressing' || state === 'paused') {
      state = 'interrupted'
    }
    return {
      id: r.id,
      accountId: r.account_id,
      accountLabel: r.account_label,
      fileName: r.file_name,
      path: r.path,
      host: r.host,
      state,
      receivedBytes: received,
      totalBytes: total,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      dangerous: r.dangerous === 1,
      canResume,
      missing: state === 'completed' && !this.deps.exists(r.path),
      ...(item?.canPause === false ? { canPause: false as const } : {}),
    }
  }

  private schedulePublish(): void {
    if (this.publishPending) return
    this.publishPending = true
    const run = (): void => {
      this.publishPending = false
      this.publishRows(...this.live.keys())
    }
    if (this.deps.setTimer) this.deps.setTimer(run, PUBLISH_THROTTLE_MS)
    else setTimeout(run, PUBLISH_THROTTLE_MS)
  }

  private publishRows(...ids: number[]): void {
    if (ids.length > 0)
      this.publish({ rows: ids.map((id) => this.toEntry(this.row(id))), gone: [] })
  }

  private publish(change: ListChange<DownloadEntry>): void {
    try {
      this.deps.publish(change)
    } catch (err) {
      this.deps.log?.('publish failed', err)
    }
  }

  private stamp(): string {
    return (this.deps.now?.() ?? new Date()).toISOString()
  }
}

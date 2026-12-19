// Ảnh nền mờ của màn khóa (ui-dot-2). CHỈ CLAUDE sửa (liên quan khóa app).
// Lúc khóa tạm: chụp khung app và trang đang xem, thu nhỏ, giữ trong bộ nhớ (không ghi ra đĩa);
// màn khóa hiện ảnh này làm mờ mạnh. Xóa ngay khi mở khóa.
import type { LockSnapshot, Rect } from '../shared/types'

export interface LockSnapshotSource {
  /** Ảnh khung app (renderer) dạng data URL JPEG đã thu nhỏ; null nếu cửa sổ ẩn/thu nhỏ. */
  captureShell(): Promise<string | null>
  /** Ảnh trang đang xem và vị trí của nó trong cửa sổ; null nếu không có trang nào đang hiện. */
  capturePage(): Promise<{ dataUrl: string; bounds: Rect } | null>
}

/** Thời gian chụp tối đa: quá thì bỏ ảnh, để việc ẩn trang khi khóa không bị chậm. */
export const LOCK_SNAPSHOT_TIMEOUT_MS = 300

export class LockSnapshotStore {
  private current: LockSnapshot | null = null
  private generation = 0

  constructor(
    private readonly source: LockSnapshotSource,
    private readonly timeoutMs = LOCK_SNAPSHOT_TIMEOUT_MS,
  ) {}

  /** Chụp lại. Không bao giờ ném lỗi; lỗi hay quá giờ thì không giữ ảnh nào. */
  async capture(): Promise<void> {
    const generation = ++this.generation
    this.current = null
    let result: LockSnapshot | null = null
    try {
      const both = Promise.all([this.source.captureShell(), this.source.capturePage()])
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), this.timeoutMs)
      })
      const done = await Promise.race([both, timeout]).finally(() => clearTimeout(timer))
      if (done !== null) {
        const [shell, page] = done
        if (shell !== null) {
          result = { shell, page: page?.dataUrl ?? null, pageBounds: page?.bounds ?? null }
        }
      }
    } catch {
      result = null
    }
    // Đã mở khóa (clear) hoặc có lần chụp mới trong lúc chờ: bỏ kết quả này.
    if (generation === this.generation) this.current = result
  }

  get(): LockSnapshot | null {
    return this.current
  }

  clear(): void {
    this.generation++
    this.current = null
  }
}

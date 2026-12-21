// Dùng chung debugger (Chrome DevTools Protocol) của một webContents. CHỈ CLAUDE sửa file này.
// Mỗi webContents chỉ gắn được một debugger, mà có hai phần cần nó: xưng Chrome trên trang đăng
// nhập Google (google-signin.ts) và cho AI thao tác trên trang (page-control.ts). Đếm số phần
// đang dùng: gắn khi phần đầu tiên cần, gỡ khi phần cuối cùng trả (gỡ cũng xóa mọi giả lập).
import type { WebContents } from 'electron'

export type DebuggerLike = Pick<
  WebContents['debugger'],
  'isAttached' | 'attach' | 'detach' | 'sendCommand'
>

export const PROTOCOL_VERSION = '1.3'

const holders = new WeakMap<DebuggerLike, number>()

/** Giữ debugger. Ném lỗi nếu không gắn được (vd DevTools ngoài đang giữ); khi đó không tính. */
export function acquireDebugger(dbg: DebuggerLike): void {
  const count = holders.get(dbg) ?? 0
  // Debugger có thể bị gỡ từ bên ngoài (trang sập, đóng): gắn lại thay vì tin số đếm cũ.
  if (!dbg.isAttached()) dbg.attach(PROTOCOL_VERSION)
  holders.set(dbg, count + 1)
}

/** Trả debugger; phần cuối cùng trả thì gỡ ra. Trả thừa không làm gì. */
export function releaseDebugger(dbg: DebuggerLike): void {
  const count = holders.get(dbg) ?? 0
  if (count <= 0) return
  if (count === 1) {
    holders.delete(dbg)
    if (dbg.isAttached()) dbg.detach()
  } else {
    holders.set(dbg, count - 1)
  }
}

/** Số phần đang giữ (để test). */
export function debuggerHolders(dbg: DebuggerLike): number {
  return holders.get(dbg) ?? 0
}

/** Giữ debugger trong lúc chạy `fn`, luôn trả lại kể cả khi lỗi. */
export async function withDebugger<T>(dbg: DebuggerLike, fn: () => Promise<T>): Promise<T> {
  acquireDebugger(dbg)
  try {
    return await fn()
  } finally {
    releaseDebugger(dbg)
  }
}

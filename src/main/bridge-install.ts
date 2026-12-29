// Chép cầu nối MCP (native/tabby-mcp.cs) ra ngoài thư mục cài, để bộ cài cập nhật không đóng nó
// (docs/plans/cau-noi-mcp-rieng.md).
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from 'node:fs'
import { join } from 'node:path'

const NAME = 'tabby-mcp.exe'
const LEFTOVER = /^tabby-mcp\..+\.(old|tmp)$/

/** Windows không cho xóa file đang chạy: bỏ qua, lần mở app sau xóa tiếp. */
function tryRemove(path: string): void {
  try {
    rmSync(path, { force: true })
  } catch {
    // Còn đang chạy.
  }
}

/** Chép `source` thành `<dir>/tabby-mcp.exe`; trả về đường dẫn đích, null khi không dùng được. */
export function installBridge(source: string, dir: string): string | null {
  const target = join(dir, NAME)
  try {
    if (!existsSync(source)) return null
    mkdirSync(dir, { recursive: true })
    for (const name of readdirSync(dir)) if (LEFTOVER.test(name)) tryRemove(join(dir, name))
    if (existsSync(target) && readFileSync(target).equals(readFileSync(source))) return target

    const label = `${Date.now()}-${process.pid}`
    const temp = join(dir, `tabby-mcp.${label}.tmp`)
    const old = join(dir, `tabby-mcp.${label}.old`)
    copyFileSync(source, temp)
    // Cầu nối cũ có thể đang chạy: đổi tên được, ghi đè thì không.
    const replaced = existsSync(target)
    if (replaced) renameSync(target, old)
    try {
      renameSync(temp, target)
    } catch (error) {
      if (replaced) renameSync(old, target)
      throw error
    }
    if (replaced) tryRemove(old)
    return target
  } catch {
    return existsSync(target) ? target : null
  }
}

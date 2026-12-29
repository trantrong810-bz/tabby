// Biên dịch cầu nối MCP (native/tabby-mcp.cs) bằng csc.exe có sẵn trong Windows, trước khi đóng gói.
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '../..')
/** electron-builder.yml chép file này vào resources/. */
export const BRIDGE_OUT = resolve(ROOT, 'out/bridge/tabby-mcp.exe')

/** @returns {string} */
export function cscPath() {
  const windows = process.env.SystemRoot ?? 'C:\\Windows'
  return join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
}

/**
 * @param {string} outFile
 * @returns {string} đường dẫn tuyệt đối của file đã biên dịch
 */
export function compileBridge(outFile) {
  const out = resolve(outFile)
  mkdirSync(dirname(out), { recursive: true })
  const args = [
    '-nologo',
    '-utf8output',
    '-codepage:65001',
    '-target:winexe',
    '-platform:x64',
    '-optimize+',
    '-r:System.Web.Extensions.dll',
    `-win32icon:${resolve(ROOT, 'build/icon.ico')}`,
    `-out:${out}`,
    resolve(ROOT, 'native/tabby-mcp.cs'),
  ]
  try {
    execFileSync(cscPath(), args, { encoding: 'utf8', windowsHide: true })
  } catch (error) {
    // csc ghi lỗi ra stdout.
    const detail = /** @type {{ stdout?: string }} */ (error).stdout || String(error)
    throw new Error(`csc failed: ${detail}`, { cause: error })
  }
  return out
}

/** Hook `beforePack` của electron-builder (cả CI và `npm run dist:win`). */
export default async function beforePack() {
  compileBridge(BRIDGE_OUT)
}

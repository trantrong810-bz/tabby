// Cầu nối MCP riêng sống qua cập nhật (docs/plans/cau-noi-mcp-rieng.md), thử trên bản đóng gói:
// chạy đúng lệnh mà bộ cài NSIS dùng để đóng app (giới hạn trong thư mục win-unpacked), rồi mở lại app.
// Thư mục dữ liệu tạm, cổng MCP riêng: không đụng Tabby đang dùng. Chỉ chạy trên Windows.
// Chạy: npm run build && npx electron-builder --win --x64 --dir --publish never && node scripts/e2e/cau-noi-mcp-rieng.mjs
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { ToolListChangedNotificationSchema } from '@modelcontextprotocol/sdk/types.js'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const installDir = resolve(import.meta.dirname, '../../release/win-unpacked')
const exe = join(installDir, 'Tabby.exe')
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-cau-noi-'))
const dbPath = join(dataDir, 'data.db')
const bridgeExe = join(dataDir, 'mcp', 'tabby-mcp.exe')
let failed = 0
const clients = []
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (what, test, ms = 15_000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await test()) return
    await sleep(200)
  }
  const token = setting('mcp.token') !== null
  throw new Error(`timeout: ${what} (token: ${token}, port: ${setting('mcp.port')})`)
}
const setting = (key) => {
  if (!existsSync(dbPath)) return null
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      return db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? null
    } finally {
      db.close()
    }
  } catch {
    return null
  }
}
const launch = () => {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  spawn(exe, [`--user-data-dir=${dataDir}`], { env, stdio: 'ignore' })
}
/** Lệnh KILL_PROCESS của allowOnlyOneInstallerInstance.nsh, với $INSTDIR là thư mục win-unpacked. */
const installerCloses = () =>
  execFileSync('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-C',
    `Get-CimInstance -ClassName Win32_Process | ? {$_.Path -and $_.Path.StartsWith('${installDir}', 'CurrentCultureIgnoreCase')} | % { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
  ])
const connect = async (command, args) => {
  const transport = new StdioClientTransport({ command, args, stderr: 'ignore' })
  const client = new Client({ name: 'e2e', version: '1.0.0' })
  const state = { closed: false, listChanged: 0 }
  client.setNotificationHandler(ToolListChangedNotificationSchema, () => {
    state.listChanged++
  })
  await client.connect(transport)
  clients.push(client)
  client.onclose = () => (state.closed = true)
  return { client, state }
}

try {
  // Lần đầu chỉ để tạo data.db; đổi cổng rồi mới dùng, vì Tabby thật có thể đang giữ cổng mặc định.
  launch()
  await until('data.db', () => setting('mcp.token') !== null)
  // Chromium ghi khóa của safeStorage xuống đĩa sau vài giây; đóng ngang trước đó thì lần sau không giải mã được.
  await until('safeStorage key', () => {
    const file = join(dataDir, 'Local State')
    return existsSync(file) && readFileSync(file, 'utf8').includes('encrypted_key')
  })
  installerCloses()
  await sleep(1000)
  const probe = createServer()
  await new Promise((r) => probe.listen(0, '127.0.0.1', r))
  const port = probe.address().port
  await new Promise((r) => probe.close(r))
  const db = new DatabaseSync(dbPath)
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('mcp.port', ?)").run(
    String(port),
  )
  db.prepare("DELETE FROM settings WHERE key = 'mcp.token'").run()
  db.close()

  check('app copies the bridge out of the install folder', existsSync(bridgeExe))
  // Claude Desktop mở trước Tabby.
  const early = await connect(bridgeExe, [])
  check('connects while Tabby is closed', (await early.client.listTools()).tools.length === 0)

  launch()
  await until('tools announced', () => early.state.listChanged > 0)
  const count = (await early.client.listTools()).tools.length
  check('tools appear once Tabby opens', count > 50, `${count} tools`)

  const old = await connect(exe, [`--user-data-dir=${dataDir}`, '--mcp-stdio'])
  check('old bridge works', (await old.client.listTools()).tools.length === count)

  installerCloses()
  await until('old bridge closed', () => old.state.closed, 10_000).catch(() => undefined)
  check('the installer closes the old bridge (the bug)', old.state.closed)
  check('the new bridge stays connected', !early.state.closed)

  const before = early.state.listChanged
  const call = early.client.callTool({ name: 'get_app_info', arguments: {} })
  await sleep(3000)
  launch()
  const result = await call
  check(
    'a call made during the update is answered after Tabby reopens',
    JSON.stringify(result).includes('version'),
  )
  await until('tools announced again', () => early.state.listChanged > before)
  check('tools are announced again after the update', true)
} catch (error) {
  check('run', false, String(error))
} finally {
  for (const client of clients) await client.close().catch(() => undefined)
  installerCloses()
  await sleep(1000)
  rmSync(dataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS')
process.exit(failed ? 1 : 0)

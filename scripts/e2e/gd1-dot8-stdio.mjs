/* global window */
// Kiểm tra cầu nối `--mcp-stdio` (đợt 8): client MCP kiểu stdio (như Claude Desktop) chạy đúng lệnh
// mà màn "MCP cho AI" đưa ra, liệt kê tài khoản và mở tab qua app đang chạy; app tắt MCP hoặc đã
// đóng thì nhận lỗi rõ ràng; token không bao giờ xuất hiện ở stdout/stderr của cầu nối.
// Thư mục dữ liệu tạm, trang thử trên 127.0.0.1; không đăng nhập trang thật.
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/gd1-dot8-stdio.mjs
// Bản đóng gói: thêm `--exe release/win-unpacked/Tabby.exe`.
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const exeArg = process.argv.indexOf('--exe')
const packagedExe = exeArg > 0 ? resolve(process.argv[exeArg + 1]) : null
const dataDir = mkdtempSync(join(tmpdir(), 'accmgr-dot8-'))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

const site = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>Trang thử</title><h1>Trang thử ${req.url}</h1>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))

const launch = () =>
  electron.launch({
    executablePath: packagedExe ?? electronPath(repo),
    args: [...(packagedExe ? [] : [repo]), `--user-data-dir=${dataDir}`],
    env,
  })
let app = await launch()
const page = await app.firstWindow()
await passVault(page)
await page.waitForSelector('.sidebar-content')
const typeId = await page.evaluate(async (port) => {
  const t = await window.api.createAccountType({
    name: 'Thử',
    homeUrl: `http://127.0.0.1:${port}/thu`,
    color: null,
  })
  await window.api.createAccount({ typeId: t.id, nickname: 'Thử 1', username: null })
  await window.api.setAccountTypeMcp(t.id, true)
  return t.id
}, site.address().port)
check('test data created', typeof typeId === 'number')

const allOutput = []
async function connectBridge(bridge) {
  const transport = new StdioClientTransport({
    command: bridge.command,
    args: [...SANDBOX_ARGS, ...bridge.args],
    env,
    stderr: 'pipe',
  })
  transport.stderr?.on('data', (d) => allOutput.push(String(d)))
  const client = new Client({ name: 'e2e-stdio', version: '1' })
  return { client, transport }
}

// 1. MCP đang tắt: initialize nhận lỗi rõ ràng.
let status = await page.evaluate(() => window.api.getMcpStatus())
check(
  'snippet command is this exe with --mcp-stdio',
  status.bridge.args.at(-1) === '--mcp-stdio' &&
    status.bridge.args.some((a) => a.startsWith('--user-data-dir=')),
  JSON.stringify(status.bridge.args.length),
)
{
  const { client, transport } = await connectBridge(status.bridge)
  const err = await client.connect(transport).then(
    () => null,
    (e) => String(e?.message ?? e),
  )
  check('MCP off → clear error', err !== null && err.includes('MCP is turned off'), err ?? '')
  await client.close().catch(() => undefined)
}

// 2. Bật MCP: liệt kê tài khoản và mở tab qua cầu nối.
status = await page.evaluate(() => window.api.setMcpEnabled(true))
check('MCP running', status.running)
{
  const { client, transport } = await connectBridge(status.bridge)
  await client.connect(transport)
  check('initialize through the bridge', client.getServerVersion()?.name === 'tabby')
  check(
    'usage instructions pass through the bridge',
    /ai_notes/.test(client.getInstructions() ?? ''),
  )
  const tools = await client.listTools()
  check(
    'tools listed',
    tools.tools.some((t) => t.name === 'list_accounts'),
    `${tools.tools.length} tools`,
  )
  const listed = await client.callTool({ name: 'list_accounts', arguments: {} })
  allOutput.push(JSON.stringify(listed))
  check('list_accounts sees the test account', JSON.stringify(listed).includes('Thử 1'))
  const accountId =
    JSON.parse(listed.content[0].text).accounts?.[0]?.id ??
    JSON.parse(listed.content[0].text)[0]?.id
  const opened = await client.callTool({
    name: 'open_account_tab',
    arguments: { account_id: accountId },
  })
  check('open_account_tab works', !opened.isError, JSON.stringify(opened).slice(0, 120))
  await page.waitForTimeout(800)
  const tabs = await page.evaluate(() => window.api.listTabs())
  check(
    'the app shows the opened tab',
    tabs.tabs.some((t) => t.id === accountId),
  )

  // 3. Tạo mã mới khi cầu nối đang chạy: cầu nối tự đọc mã mới.
  await page.evaluate(() => window.api.regenerateMcpToken())
  const again = await client.callTool({ name: 'list_tabs', arguments: {} })
  check('bridge follows a regenerated token', !again.isError)
  await client.close()
}

// 4. Đóng app: cầu nối trả lỗi "not running".
const token = (await page.evaluate(() => window.api.getMcpStatus())).token
const bridgeCmd = status.bridge
await Promise.race([app.close(), new Promise((r) => setTimeout(r, 8000))])
{
  const { client, transport } = await connectBridge(bridgeCmd)
  const err = await client.connect(transport).then(
    () => null,
    (e) => String(e?.message ?? e),
  )
  check('app closed → clear error', err !== null && err.includes('Tabby is not running'), err ?? '')
  await client.close().catch(() => undefined)
}

const leaked = allOutput.some((s) => s.includes(token) || s.includes(status.token))
check('token never appears in bridge output', !leaked, `${allOutput.length} chunks checked`)
site.close()
console.log(failed ? `${failed} FAILED` : 'ALL PASSED')
process.exit(failed ? 1 : 0)

/* global window */
// Kiểm tra MCP toàn quyền trên app thật, qua client MCP thật: loại bật sẵn, che tên đăng nhập, trang
// trong tab, trang lỗi, trình duyệt "Trống", cookie chỉ ghi, proxy, Thùng rác, hỏi trước việc không hoàn
// tác được. Thư mục dữ liệu tạm, trang thử trên 127.0.0.1.
// Chạy: npm run build && xvfb-run -a node scripts/e2e/mcp-toan-quyen.mjs
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`)
}

// Trang hiện tên đăng nhập ở tiêu đề, chữ và nút; ghi lại cookie nhận được.
const site = createServer((req, res) => {
  const sid = /sid=([^;]+)/.exec(req.headers.cookie ?? '')?.[1] ?? 'none'
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><meta charset="utf-8"><title>Hộp thư - lan@shop.vn</title>
<h1>${req.url}</h1><p>Đăng nhập: LAN@shop.vn. Phiên ${sid === 'abc123' ? 'đã nhận' : 'trống'}.</p>
<button>Đăng xuất lan@shop.vn</button>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${site.address().port}`

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-mcp-'))}`, ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()
await passVault(page)
// Hộp hỏi của Windows: trả lời sẵn và ghi lại câu hỏi.
const answer = (response) =>
  app.evaluate(({ dialog }, value) => {
    globalThis.asked = []
    dialog.showMessageBox = (_win, options) => {
      globalThis.asked.push(options.message)
      return Promise.resolve({ response: value, checkboxChecked: false })
    }
  }, response)
const asked = () => app.evaluate(() => globalThis.asked)
await answer(0)

await page.evaluate(() => window.api.setMcpEnabled(true))
const status = await page.evaluate(() => window.api.getMcpStatus())
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const seen = []
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 })
  const text = r.content.find((c) => c.type === 'text')?.text ?? ''
  seen.push(text)
  return { error: r.isError === true, text, json: () => JSON.parse(text) }
}

const tools = (await client.listTools()).tools.map((t) => t.name)
check('64 tools listed', tools.length === 64, String(tools.length))
const types = (await call('list_account_types')).json()
check('built-in types are visible without setup', types.length === 7, String(types.length))

const type = (
  await call('create_account_type', { name: 'Shop', home_url: `${origin}/home` })
).json()
const lan = (
  await call('create_account', {
    type_id: type.id,
    nickname: 'Lan',
    username: 'lan@shop.vn',
    notes: 'Khách hỏi thì trả lời',
    tags: ['vip'],
    password: 'S3cret-pass',
  })
).json()
check('account created with write-only login', lan.has_username && lan.has_password, lan)
check(
  'screen shows the new account at once',
  (await page.evaluate(() => window.api.listAccounts())).some((a) => a.username === 'lan@shop.vn'),
)

const opened = (await call('open_account_tab', { account_id: lan.id })).json()
check('tab opened and title hides the username', opened.title === 'Hộp thư - [hidden username]')
const text = (await call('get_tab_text', { account_id: lan.id })).json().page_text
check('page text hides the username', text.includes('Đăng nhập: [hidden username]'), text)
const els = await call('get_page_elements', { account_id: lan.id })
check('page control works on a new type', !els.error && els.text.includes('[hidden username]'))
check(
  'account cannot be found by username',
  (await call('search_accounts', { query: 'lan@shop' })).json().length === 0,
)

const second = (await call('open_page', { account_id: lan.id, url: `${origin}/two` })).json()
check('open_page loads the new page', second.loaded && second.url === `${origin}/two`)
await call('navigate_tab', { account_id: lan.id, url: `${origin}/three` })
const back = (await call('go_back', { account_id: lan.id })).json()
check('go_back returns to the page before', back.url === `${origin}/two`, JSON.stringify(back))
let tab = (await call('list_tabs')).json().tabs.find((t) => t.account_id === lan.id)
check('list_tabs shows both pages', tab.pages.length === 2 && tab.can_go_forward)
await call('close_page', { account_id: lan.id, page_id: second.page_id })
tab = (await call('list_tabs')).json().tabs.find((t) => t.account_id === lan.id)
check('close_page goes back to the home page', tab.pages.length === 1 && tab.pages[0].home)

const dead = (await call('navigate_tab', { account_id: lan.id, url: 'http://127.0.0.1:1/' })).json()
check('failed page is reported', dead.loaded === false && !!dead.load_error, JSON.stringify(dead))
check('failed page gives the real address', dead.url === 'http://127.0.0.1:1/')
await call('navigate_tab', { account_id: lan.id, url: `${origin}/home` })

const cookies = JSON.stringify([{ name: 'sid', value: 'abc123', domain: '127.0.0.1', path: '/' }])
const imported = await call('import_cookies', { account_id: lan.id, cookies })
check('cookie imported', !imported.error && imported.json().imported === 1, imported.text)
await call('reload_tab', { account_id: lan.id })
const signedIn = (await call('get_tab_text', { account_id: lan.id })).json().page_text
check('page receives the imported cookie', signedIn.includes('Phiên đã nhận'), signedIn)
const denied = await call('clear_cookies', { account_id: lan.id })
check('clearing cookies asks the user', denied.error && (await asked()).length === 1, denied.text)
await answer(1)
check(
  'cookies cleared after approval',
  (await call('clear_cookies', { account_id: lan.id })).json().deleted_cookies === 1,
)

const blank = (await call('open_blank_browser', { type_id: type.id })).json()
check('blank browser opened', blank.account_id < 0 && blank.loaded, JSON.stringify(blank))
await call('import_cookies', { account_id: blank.account_id, cookies })
const saved = (await call('save_browser_account', { account_id: blank.account_id })).json()
check('blank browser saved as an account', saved.type_id === type.id, JSON.stringify(saved))
await call('close_tab', { account_id: blank.account_id })
await call('open_account_tab', { account_id: saved.id, background: true })
const kept = (await call('get_tab_text', { account_id: saved.id })).json().page_text
check('saved account keeps the login', kept.includes('Phiên đã nhận'), kept)

const proxy = (
  await call('create_proxy', {
    protocol: 'http',
    host: '127.0.0.1',
    port: 1,
    username: 'pxuser',
    password: 'pxpass',
  })
).json()
check('proxy created without showing its login', proxy.has_login && proxy.has_password)
await call('set_proxy', { account_id: lan.id, proxy_id: proxy.id })
const viaDead = (await call('open_account_tab', { account_id: lan.id })).json()
const viaDeadLoad = (
  await call('navigate_tab', { account_id: lan.id, url: 'http://example.com/' })
).json()
check(
  'dead proxy is reported, no real IP',
  viaDeadLoad.loaded === false && /PROXY/.test(viaDeadLoad.load_error ?? ''),
  JSON.stringify([viaDead, viaDeadLoad]),
)
const checked = (await call('check_proxies')).json()
check('check_proxies reports the dead proxy', checked[0].status !== 'ok', JSON.stringify(checked))
check(
  'proxies deleted after approval',
  (await call('delete_proxies', { proxy_ids: [proxy.id] })).json().deleted === 1,
)

await answer(0)
check(
  'trash without asking',
  !(await call('delete_accounts', { account_ids: [lan.id] })).error && (await asked()).length === 0,
)
check('account is in the trash', (await call('list_trash')).json().accounts.length === 1)
await call('restore_from_trash', { account_ids: [lan.id] })
await call('delete_account', { account_id: lan.id })
check(
  'delete_forever asks the user',
  (await call('delete_forever', { account_ids: [lan.id] })).error,
)
await answer(1)
check(
  'deleted forever after approval',
  (await call('delete_forever', { account_ids: [lan.id] })).json().deleted_forever === 1,
)

const changed = (
  await call('update_account_type', { type_id: type.id, name: 'Shop 2', icon: 'lucide:store' })
).json()
check('type renamed', changed.name === 'Shop 2')
await page.evaluate((id) => window.api.setAccountTypeMcp(id, false), type.id)
check(
  'a type the user turned off disappears',
  (await call('open_account_tab', { account_id: saved.id })).error,
)
check(
  'settings and version readable',
  (await call('get_tab_settings')).json().sleep_after_minutes === 20 &&
    !!(await call('get_app_info')).json().version,
)

const everything = seen.join('\n')
check(
  'no result ever contained a username, password or cookie',
  !/lan@shop|S3cret-pass|abc123|pxuser|pxpass/i.test(everything),
)
const log = await page.evaluate(() => window.api.listMcpAudit(500))
check('log has no password or cookie', !/S3cret-pass|abc123|pxpass/.test(JSON.stringify(log)))

await client.close()
await app.close()
site.close()
const failed = results.filter((ok) => !ok).length
console.log(failed === 0 ? `Tất cả ${results.length} mục đạt` : `${failed} mục hỏng`)
process.exit(failed === 0 ? 0 : 1)

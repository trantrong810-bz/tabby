/* global window */
// Kiểm tra cho AI thao tác trên trang (Muse đợt 1) trên app thật, qua client MCP thật:
// công tắc theo loại, đọc phần tử, gõ, bấm, phím, cuộn, chờ chữ, tải file lên, tải về, tab đang ẩn,
// tab phóng to. Thư mục dữ liệu và thư mục tải tạm, trang thử trên 127.0.0.1 (giống muse.ai rút gọn).
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/muse-dot-1-page-control.mjs
// (Linux không màn hình: xvfb-run -a node …)
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-muse1-'))
const downloadsDir = mkdtempSync(join(tmpdir(), 'tabby-muse1-dl-'))
const outsideDir = mkdtempSync(join(tmpdir(), 'tabby-muse1-out-'))
const env = { ...process.env, TABBY_E2E_DOWNLOADS_DIR: downloadsDir }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

// Trang "tạo video" rút gọn: ô prompt, nút Tạo (2 giây sau hiện "Video sẵn sàng" và link tải),
// ô chọn file ảnh bị ẩn sau nút giả, danh sách dài để cuộn, ô mật khẩu (không được lộ giá trị).
const PAGE = `<!doctype html><meta charset="utf-8"><title>Muse thử</title>
<style>body{font:16px sans-serif;margin:20px} #fake{padding:8px 16px} #list div{height:60px}</style>
<h1>Tạo video</h1>
<label>Prompt <textarea id="prompt"></textarea></label>
<input type="password" id="pw" value="hunter2-secret" aria-label="Mật khẩu">
<button id="go">Tạo</button>
<label id="fake">Chọn ảnh<input id="file" type="file" accept="image/*" style="display:none"></label>
<p id="status">Chưa có</p>
<p id="echo"></p><p id="keys"></p><p id="picked"></p>
<div id="list">${Array.from({ length: 60 }, (_, i) => `<div>Dòng ${i + 1}</div>`).join('')}</div>
<button id="bottom">Nút cuối trang</button>
<script>
const $ = (id) => document.getElementById(id)
$('prompt').addEventListener('input', () => { $('echo').textContent = 'Prompt: ' + $('prompt').value })
$('prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('keys').textContent = 'Enter trusted=' + e.isTrusted })
$('go').addEventListener('click', (e) => {
  $('status').textContent = 'Đang tạo… trusted=' + e.isTrusted
  setTimeout(() => {
    $('status').textContent = 'Video sẵn sàng'
    const a = document.createElement('a'); a.href = '/video.mp4'; a.textContent = 'Tải video'; a.download = 'video.mp4'
    document.body.insertBefore(a, $('list'))
  }, 2000)
})
$('file').addEventListener('change', () => { $('picked').textContent = 'Đã chọn: ' + [...$('file').files].map((f) => f.name + ':' + f.size).join(',') })
$('bottom').addEventListener('click', () => { $('status').textContent = 'Bấm nút cuối' })
</script>`
const site = createServer((req, res) => {
  if (req.url === '/video.mp4') {
    res.setHeader('Content-Type', 'video/mp4')
    res.setHeader('Content-Disposition', 'attachment; filename="video.mp4"')
    res.end(Buffer.alloc(4096, 7))
    return
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(PAGE)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const home = `http://127.0.0.1:${site.address().port}/`

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${dataDir}`, ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()
await page.setViewportSize({ width: 1280, height: 860 })
await passVault(page)

const ids = await page.evaluate(async (homeUrl) => {
  const t = await window.api.createAccountType({ name: 'Muse thử', homeUrl, color: null })
  const a = await window.api.createAccount({ typeId: t.id, nickname: 'M1', username: null })
  const b = await window.api.createAccount({ typeId: t.id, nickname: 'M2', username: null })
  await window.api.setAccountTypePageControl(t.id, false)
  await window.api.setMcpEnabled(true)
  await window.api.openTab(a.id)
  return { type: t.id, a: a.id, b: b.id }
}, home)
const status = await page.evaluate(() => window.api.getMcpStatus())

const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 })
  const c = r.content[0]
  return { error: r.isError === true, text: c.text ?? '', json: () => JSON.parse(c.text) }
}
const text = async (id = ids.a) => (await call('get_tab_text', { account_id: id })).json().page_text
const tools = (await client.listTools()).tools.map((t) => t.name)
check('page tools listed', tools.includes('get_page_elements'), String(tools.length))

await call('wait_for_text', { account_id: ids.a, text: 'Tạo video', timeout_seconds: 20 })
let r = await call('get_page_elements', { account_id: ids.a })
check(
  'page tools refused while the type switch is off',
  r.error && /page control is off/.test(r.text),
  r.text,
)

await page.evaluate((id) => window.api.setAccountTypePageControl(id, true), ids.type)
r = await call('get_page_elements', { account_id: ids.a })
const els = r.json().elements
const find = (role, name) => els.find((e) => e.role === role && e.name.includes(name))
const prompt = find('textbox', 'Prompt')
const go = find('button', 'Tạo')
const file = els.find((e) => e.role === 'file input')
const pw = find('textbox', 'Mật khẩu')
check(
  'elements listed with roles and names',
  !!prompt && !!go && !!file,
  JSON.stringify(els.slice(0, 6)),
)
check(
  'password value never returned',
  !!pw && pw.value === undefined && !r.text.includes('hunter2'),
)
check(
  'page not marked with attributes',
  !(await call('get_tab_text', { account_id: ids.a })).text.includes('data-tabby'),
)

await call('type_text', { account_id: ids.a, ref: prompt.ref, text: 'mèo bay trên trời' })
check('typing reaches the page', (await text()).includes('Prompt: mèo bay trên trời'))
await call('type_text', {
  account_id: ids.a,
  ref: prompt.ref,
  text: 'chó',
  clear: true,
  submit: true,
})
const t1 = await text()
check(
  'clear replaces the text',
  t1.includes('Prompt: chó') && !t1.includes('mèo'),
  t1.slice(0, 200),
)
check('Enter is a trusted key', t1.includes('Enter trusted=true'))

await call('click_element', { account_id: ids.a, ref: go.ref })
check('click is a trusted click', (await text()).includes('Đang tạo… trusted=true'))
r = await call('wait_for_text', { account_id: ids.a, text: 'video sẵn sàng', timeout_seconds: 10 })
check('wait_for_text sees the result', r.json().found === true, r.text)
r = await call('wait_for_text', { account_id: ids.a, text: 'không bao giờ có', timeout_seconds: 2 })
check('wait_for_text gives up at the timeout', r.json().found === false)

const before = (await call('list_downloads', { account_id: ids.a })).json()
const els2 = (await call('get_page_elements', { account_id: ids.a })).json().elements
const dl = els2.find((e) => e.role === 'link' && e.name === 'Tải video')
await call('click_element', { account_id: ids.a, ref: dl.ref })
r = await call('wait_for_download', {
  account_id: ids.a,
  after_id: before[0]?.id ?? 0,
  timeout_seconds: 30,
})
const got = r.json()
check(
  'download saved in the Tabby folder and reported',
  got.finished &&
    got.download.state === 'completed' &&
    existsSync(got.download.path) &&
    got.download.path.startsWith(downloadsDir),
  r.text,
)

r = await call('upload_file', { account_id: ids.a, ref: file.ref, paths: [got.download.path] })
check(
  'upload from the Tabby folder works',
  !r.error && (await text()).includes(`Đã chọn: ${got.download.file_name}:4096`),
  r.text,
)
const secret = join(outsideDir, 'secret.txt')
writeFileSync(secret, 'x')
r = await call('upload_file', { account_id: ids.a, ref: file.ref, paths: [secret] })
check(
  'upload outside the Tabby folder refused',
  r.error && /only files inside/.test(r.text),
  r.text,
)
r = await call('upload_file', {
  account_id: ids.a,
  ref: file.ref,
  paths: [join(downloadsDir, '..', 'x')],
})
check('upload with .. refused', r.error, r.text)

await call('scroll_page', { account_id: ids.a, direction: 'down', amount: 5000 })
const bottom = (await call('get_page_elements', { account_id: ids.a }))
  .json()
  .elements.find((e) => e.name === 'Nút cuối trang')
check(
  'scrolling brings the end of the page into view',
  bottom?.in_view === true,
  JSON.stringify(bottom),
)
await call('press_key', { account_id: ids.a, key: 'Home' })

// Tab đang ẩn: mở M2 lên trước, vẫn thao tác được trên M1.
await page.evaluate((id) => window.api.openTab(id), ids.b)
await new Promise((res) => setTimeout(res, 1000))
const els3 = (await call('get_page_elements', { account_id: ids.a })).json().elements
await call('click_element', {
  account_id: ids.a,
  ref: els3.find((e) => e.name === 'Nút cuối trang').ref,
})
check('works on a tab that is not on screen', (await text()).includes('Bấm nút cuối'))

// Tab phóng to 150%: bấm vẫn trúng.
await page.evaluate((id) => window.api.activateTab(id), ids.a)
for (let i = 0; i < 3; i++) await page.evaluate((id) => window.api.zoomTab(id, 'in'), ids.a)
await new Promise((res) => setTimeout(res, 800))
await call('navigate_tab', { account_id: ids.a, url: home })
await call('wait_for_text', { account_id: ids.a, text: 'Chưa có', timeout_seconds: 10 })
const els4 = (await call('get_page_elements', { account_id: ids.a })).json().elements
await call('click_element', {
  account_id: ids.a,
  ref: els4.find((e) => e.name === 'Nút cuối trang').ref,
})
check('click lands right on a zoomed tab', (await text()).includes('Bấm nút cuối'))

// Ref cũ sau khi tải lại trang: báo rõ.
await call('navigate_tab', { account_id: ids.a, url: home })
await call('wait_for_text', { account_id: ids.a, text: 'Chưa có', timeout_seconds: 10 })
r = await call('click_element', { account_id: ids.a, ref: go.ref })
check(
  'stale ref after reload is reported',
  r.error && /get_page_elements again/.test(r.text),
  r.text,
)

// Tắt riêng tài khoản: như không tồn tại.
await page.evaluate((id) => window.api.setAccountMcp(id, false), ids.a)
r = await call('click_element', { account_id: ids.a, ref: 0 })
check('account switched off is not found', r.error && /not found/.test(r.text), r.text)

const audit = await page.evaluate(() => window.api.listMcpAudit(200))
check(
  'every call is in the MCP log',
  audit.some((e) => e.tool === 'type_text') &&
    audit.some((e) => e.tool === 'upload_file' && e.result.startsWith('error')),
)
check('downloaded file content intact', readFileSync(got.download.path).length === 4096)

await client.close()
await app.close()
site.close()
const failed = results.filter((x) => !x).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)

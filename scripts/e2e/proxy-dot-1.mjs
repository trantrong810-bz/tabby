// Kiểm tra proxy riêng từng tài khoản trên app thật (proxy-dot-1, 0.34.0): tab đi qua proxy có đăng
// nhập, kiểm tra proxy (IP ra ngoài), proxy chết thì tab bị chặn và KHÔNG có yêu cầu đi thẳng, xóa
// proxy thì tài khoản về "Không dùng proxy". Chụp ảnh màn Quản lý proxy, bộ lọc, các hộp thoại.
// Dùng thư mục dữ liệu tạm, một proxy HTTP giả và một trang thử trên 127.0.0.1.
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/proxy-dot-1.mjs
// (Linux không màn hình: xvfb-run -a node scripts/e2e/proxy-dot-1.mjs)
/* global window */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault, typePin, E2E_PIN } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = join(repo, 'docs/screenshots/proxy')
mkdirSync(shots, { recursive: true })
const appData = mkdtempSync(join(tmpdir(), 'tabby-proxy-'))
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// Trang thử + "IP ra ngoài". Proxy giả thêm header x-via-proxy; thiếu header = yêu cầu đi thẳng.
const EXIT_IP = '198.51.100.77'
const direct = []
const viaProxy = []
const site = createServer((req, res) => {
  if (req.headers['x-via-proxy'] === '1') viaProxy.push(req.url)
  else direct.push(req.url)
  if (req.url === '/ip') {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ ip: EXIT_IP }))
    return
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>Trang thử proxy</title><body style="font:20px Segoe UI;padding:24px">
<h2>Trang thử proxy</h2><p id="via">${req.headers['x-via-proxy'] === '1' ? 'qua proxy' : 'đi thẳng'}</p></body>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const sitePort = site.address().port
const base = `http://127.0.0.1:${sitePort}/`

// Proxy HTTP giả, cần đăng nhập Basic (tabby / bí-mật).
const AUTH = 'Basic ' + Buffer.from('tabby:bi-mat-1').toString('base64')
let authAsked = 0
const sockets = new Set()
const proxy = createServer((req, res) => {
  if (req.headers['proxy-authorization'] !== AUTH) {
    authAsked++
    res.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="e2e"' })
    res.end()
    return
  }
  const target = new URL(req.url)
  const headers = { ...req.headers, 'x-via-proxy': '1' }
  delete headers['proxy-authorization']
  const up = httpRequest(
    {
      host: target.hostname,
      port: target.port,
      path: target.pathname + target.search,
      method: req.method,
      headers,
    },
    (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(res)
    },
  )
  up.on('error', () => res.destroy())
  req.pipe(up)
})
proxy.on('connection', (s) => {
  sockets.add(s)
  s.on('close', () => sockets.delete(s))
})
await new Promise((r) => proxy.listen(0, '127.0.0.1', r))
const proxyPort = proxy.address().port

// Xuất file cần PIN: buộc đặt PIN (cài mới mặc định không dùng PIN từ 2026-12-21).
const env = {
  ...process.env,
  APPDATA: appData,
  TABBY_E2E_PROXY_ECHO_URL: `${base}ip`,
  TABBY_E2E_FORCE_PIN: '1',
}
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${appData}`, '--force-device-scale-factor=2', ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()
await passVault(page)
await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()[0].setContentSize(1280, 820),
)

const ids = await page.evaluate(
  async ({ base, proxyPort }) => {
    const type = await window.api.createAccountType({ name: 'Trang thử', homeUrl: base })
    const shop = []
    for (let i = 1; i <= 6; i++)
      shop.push(
        await window.api.createAccount({
          typeId: type.id,
          nickname: `Shop ${i}`,
          username: `shop${i}@x.vn`,
        }),
      )
    const p = await window.api.createProxy({
      name: 'Proxy thử',
      protocol: 'http',
      host: '127.0.0.1',
      port: proxyPort,
      username: 'tabby',
      password: 'bi-mat-1',
      notes: 'Proxy giả của e2e.',
    })
    await window.api.updateAccounts([shop[0].id, shop[1].id], { proxyId: p.id })
    return { typeId: type.id, accounts: shop.map((a) => a.id), proxyId: p.id }
  },
  { base, proxyPort },
)

// 1. Kiểm tra proxy: IP ra ngoài lấy qua proxy.
const checked = await page.evaluate((id) => window.api.checkProxies([id]), ids.proxyId)
const mine = checked.find((p) => p.id === ids.proxyId)
check(
  'check reports the outgoing IP through the proxy',
  mine?.status === 'ok' && mine.exitIp === EXIT_IP,
  JSON.stringify(mine),
)

// 2. Tab của tài khoản dùng proxy đi qua proxy (có đăng nhập), không đi thẳng.
direct.length = 0
viaProxy.length = 0
await page.evaluate((id) => window.api.openTab(id), ids.accounts[0])
/** URL trang báo lỗi proxy (data:) nếu có tab đang hiện nó. */
const blockedUrl = async () =>
  app.evaluate(({ webContents }) => {
    const wc = webContents.getAllWebContents().find((w) => w.getURL().startsWith('data:text/html'))
    return wc ? wc.getURL() : null
  })
for (let i = 0; i < 50 && viaProxy.length === 0; i++) await sleep(100)
check(
  'tab page loads through the proxy with its login',
  viaProxy.includes('/') && authAsked > 0,
  `via=${viaProxy} 407s=${authAsked}`,
)
check('no direct request from the proxied tab', direct.length === 0, `direct=${direct}`)

// 3. Tài khoản không dùng proxy vẫn đi thẳng.
await page.evaluate((id) => window.api.openTab(id), ids.accounts[2])
for (let i = 0; i < 50 && direct.length === 0; i++) await sleep(100)
check('account without proxy loads directly', direct.includes('/'))

// 4. Proxy chết: tab bị chặn, hiện trang báo lỗi, không đi thẳng.
await new Promise((r) => {
  proxy.close(r)
  for (const s of sockets) s.destroy()
})
direct.length = 0
await page.evaluate((id) => window.api.openTab(id), ids.accounts[0])
await page.evaluate((id) => window.api.reload(id), ids.accounts[0])
let blocked = null
for (let i = 0; i < 80 && !blocked; i++) {
  await sleep(100)
  blocked = await blockedUrl()
}
check(
  'dead proxy shows the blocked page',
  Boolean(blocked && decodeURIComponent(blocked).includes('Proxy thử')),
)
check('dead proxy never falls back to the real IP', direct.length === 0, `direct=${direct}`)
const bad = await page.evaluate((id) => window.api.checkProxies([id]), ids.proxyId)
check('check marks the dead proxy as down', bad.find((p) => p.id === ids.proxyId)?.status === 'bad')
// Trang web nằm ở WebContentsView riêng: chụp thẳng từ webContents của tab.
const blockedPng = await app.evaluate(async ({ webContents }) => {
  const wc = webContents.getAllWebContents().find((w) => w.getURL().startsWith('data:text/html'))
  return wc ? (await wc.capturePage()).toPNG().toString('base64') : null
})
if (blockedPng) writeFileSync(join(shots, '01-tab-bi-chan.png'), Buffer.from(blockedPng, 'base64'))
await page.evaluate(
  (ids) => Promise.all(ids.map((id) => window.api.closeTab(id))),
  ids.accounts.slice(0, 3),
)

// 5. Thêm vài proxy (chỉ để chụp ảnh), gắn cho tài khoản.
await page.evaluate(async (ids) => {
  const add = (name, protocol, host, port, username, password) =>
    window.api.createProxy({ name, protocol, host, port, username, password, notes: '' })
  const vn = await add('VN-Viettel-01', 'http', 'vn1.proxy.example', 8080, 'tabby01', 'x')
  const us = await add('US-gate-03', 'http', 'gate.example.com', 7000, 'user-session-03', 'x')
  await add('Dự phòng', 'https', '203.0.113.20', 3128, '', null)
  await window.api.updateAccounts([ids.accounts[2], ids.accounts[3]], { proxyId: vn.id })
  await window.api.updateAccounts([ids.accounts[4]], { proxyId: us.id })
}, ids)
await page.reload()
await page.waitForSelector('.sidebar-content')
await sleep(300)

// Bảng tài khoản: cột Proxy, bộ lọc Proxy (danh sách thả xuống, chip đã chọn).
await page.getByRole('button', { name: 'Quản lý tài khoản' }).click()
await page.waitForSelector('.accounts-table')
await sleep(300)
await page.screenshot({ path: join(shots, '02-cot-proxy.png') })
await page.locator('.accounts-toolbar').getByRole('button', { name: 'Bộ lọc' }).click()
await page.getByRole('button', { name: 'Proxy lỗi', exact: true }).click()
const badRows = await page.locator('.accounts-table tbody tr[aria-rowindex]').count()
check('filter "Proxy lỗi" shows the accounts of the dead proxy', badRows === 2, `rows=${badRows}`)
await page.getByRole('button', { name: 'Proxy lỗi', exact: true }).click()
await page.getByRole('combobox', { name: 'Tìm proxy để lọc' }).fill('vn')
await page.getByRole('option', { name: /VN-Viettel-01/ }).click()
await sleep(200)
await page.screenshot({ path: join(shots, '03-loc-proxy-dang-tim.png') })
await page.keyboard.press('Escape')
await sleep(150)
await page.screenshot({ path: join(shots, '04-loc-proxy-da-chon.png') })
const vnRows = await page.locator('.accounts-table tbody tr[aria-rowindex]').count()
check('filter by a picked proxy', vnRows === 2, `rows=${vnRows}`)
await page.keyboard.press('Escape')
await page.getByRole('button', { name: 'Bỏ lọc theo proxy' }).click()

// Chuột phải › Mở proxy (đợt 4, trước đây bấm tên proxy): sang màn Quản lý proxy, chọn sẵn dòng đó
// (không mở hộp sửa từ 2026-12-24); hộp sửa đầy đủ chỉ mở từ chuột phải › Sửa.
await page.locator('.accounts-table').getByText('US-gate-03').first().click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Hiện thêm lựa chọn' }).click()
await page.getByRole('menuitem', { name: 'Mở proxy' }).click()
const usRow = page.locator('.proxies-table tbody tr.selected', { hasText: 'US-gate-03' })
await usRow.waitFor()
check(
  'the row menu opens the proxy screen with that proxy selected, no dialog',
  (await page.getByRole('dialog').count()) === 0,
)
await usRow.getByText('US-gate-03').click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Sửa', exact: true }).click()
await page.getByRole('dialog', { name: 'Sửa proxy “US-gate-03”' }).waitFor()
await sleep(200)
await page.screenshot({ path: join(shots, '05-sua-proxy.png') })
await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click()
await sleep(200)
await page.screenshot({ path: join(shots, '06-man-quan-ly-proxy.png') })

// Số tài khoản: về Quản lý tài khoản, lọc theo proxy đó.
await page
  .locator('.proxies-table tr', { hasText: 'VN-Viettel-01' })
  .getByRole('button', { name: '2' })
  .click()
await page.waitForSelector('.accounts-table')
await sleep(200)
const backRows = await page.locator('.accounts-table tbody tr[aria-rowindex]').count()
check(
  'account count opens the account manager filtered by that proxy',
  backRows === 2,
  `rows=${backRows}`,
)
await page.getByRole('button', { name: 'Quản lý proxy' }).click()
await page.waitForSelector('.proxies-table')

// Hộp thêm, xóa, dán nhiều dòng (trùng), xuất file.
await page.getByRole('button', { name: 'Thêm proxy' }).click()
await sleep(200)
await page.screenshot({ path: join(shots, '07-them-proxy.png') })
await page.getByRole('dialog').getByRole('button', { name: 'Hủy' }).click()
await page
  .locator('.proxies-table tr', { hasText: 'Proxy thử' })
  .click({ button: 'right', position: { x: 200, y: 10 } })
await page.getByRole('menuitem', { name: 'Xóa' }).click()
await sleep(200)
await page.screenshot({ path: join(shots, '08-xoa-proxy.png') })
await page.getByRole('dialog').getByRole('button', { name: 'Xóa' }).click()
await sleep(300)
const after = await page.evaluate(
  async (ids) =>
    (await window.api.listAccounts()).filter((a) => ids.includes(a.id)).map((a) => a.proxyId),
  ids.accounts.slice(0, 2),
)
check(
  'deleting a proxy moves its accounts to no proxy',
  after.every((p) => p === null),
  JSON.stringify(after),
)

await page.getByRole('button', { name: 'Nhập/Xuất' }).click()
await page.getByRole('menuitem', { name: 'Dán nhiều dòng' }).click()
await page
  .getByLabel('Mỗi dòng một proxy')
  .fill(
    'http://tabby01:moi@vn1.proxy.example:8080\tVN-Viettel-01 (mới)\nsocks5://jp.example:1080\tJP-01\nrác',
  )
await page.getByRole('dialog').getByRole('button', { name: 'Nhập' }).click()
await page.getByRole('dialog', { name: /Proxy đã có/ }).waitFor()
await sleep(200)
await page.screenshot({ path: join(shots, '09-nhap-trung.png') })
await page.getByRole('dialog').getByRole('button', { name: 'Ghi đè', exact: true }).click()
await page.getByRole('dialog', { name: 'Kết quả nhập proxy' }).waitFor()
await sleep(200)
await page.screenshot({ path: join(shots, '10-ket-qua-nhap.png') })
const summary = await page.getByRole('dialog').innerText()
check(
  'import summary counts added, overwritten and invalid lines',
  /Đã thêm: 1/.test(summary) && /Đã ghi đè: 1/.test(summary) && /sai định dạng: 1/.test(summary),
)
await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).last().click()

await page.getByRole('button', { name: 'Nhập/Xuất' }).click()
await page.getByRole('menuitem', { name: 'Xuất file' }).click()
const exportDialog = page.getByRole('dialog', { name: 'Xuất danh sách proxy' })
await exportDialog.waitFor()
await sleep(200)
await page.screenshot({ path: join(shots, '11-xuat-file-pin.png') })
await typePin(page, '000000', exportDialog)
await exportDialog.getByRole('alert').waitFor()
check(
  'export refuses a wrong PIN',
  /không đúng/.test(await exportDialog.getByRole('alert').innerText()),
)
await exportDialog.getByRole('button', { name: 'Hủy' }).click()
void E2E_PIN

await app.close()
site.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length === 0 ? 0 : 1)

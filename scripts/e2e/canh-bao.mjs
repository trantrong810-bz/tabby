/* global window */
// Cảnh báo "Cần xử lý" trên app thật: proxy lỗi hai lần liền, proxy sắp/đã hết hạn, tài khoản Facebook bị
// đăng xuất; số trên chuông, thông báo Windows (chặn lại để đọc và bấm thử), tắt/bật ở Cài đặt, tool list_alerts.
// Chạy: npm run build && npm i --no-save playwright-core && \
//   xvfb-run -a -s "-screen 0 2700x1900x24" node scripts/e2e/canh-bao.mjs [thư mục ảnh]
// LANG_UI=en: giao diện tiếng Anh. THEME=light|dark|modern. BEFORE=1: bản cũ (TABBY_REPO), chỉ chụp ảnh trước.
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const out = process.argv[2] ?? join(tmpdir(), 'canh-bao')
const before = process.env.BEFORE === '1'
const en = process.env.LANG_UI === 'en'
mkdirSync(out, { recursive: true })
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) if (await fn()) return true
  return false
}
const listen = (server, port = 0) =>
  new Promise((r) => server.listen(port, '127.0.0.1', () => r(server.address().port)))

const site = createServer((req, res) => {
  if (req.url === '/ip') return res.end(JSON.stringify({ ip: '198.51.100.77' }))
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end('<!doctype html><title>Trang thử</title><body style="font:20px sans-serif">Trang thử')
})
const base = `http://127.0.0.1:${await listen(site)}/`
const newProxy = () => {
  const server = createServer((req, res) => {
    const up = httpRequest(req.url, { method: req.method, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers)
      r.pipe(res)
    })
    up.on('error', () => res.destroy())
    req.pipe(up)
  })
  return server
}
let proxy = newProxy()
const proxyPort = await listen(proxy)

const env = {
  ...process.env,
  TABBY_E2E_PLAIN_OS_KEY: '1',
  TABBY_E2E_ALERT_TICK_MS: '1000',
  TABBY_E2E_PROXY_ECHO_URL: `${base}ip`,
}
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-canh-bao-'))}`,
    '--force-device-scale-factor=2',
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
// Máy chạy thử không có trung tâm thông báo: giữ lại thông báo thay vì hiện.
await app.evaluate(({ Notification }) => {
  globalThis.toasts = []
  Notification.isSupported = () => true
  Notification.prototype.show = function () {
    globalThis.toasts.push(this)
  }
})
const toasts = () =>
  app.evaluate(() => globalThis.toasts.map((t) => ({ title: t.title, body: t.body })))
const clickToast = (i) => app.evaluate((_, n) => void globalThis.toasts[n].emit('click'), i)

const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
if (en) await page.evaluate(() => localStorage.setItem('tabby.language', 'en'))
const day = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((x) => String(x).padStart(2, '0'))
    .join('-')
}
const seed = await page.evaluate(
  async ({ base, proxyPort, dates, before }) => {
    const api = window.api
    const type = async (name, homeUrl, icon, color) => {
      const t = await api.createAccountType({ name, homeUrl, color })
      await api.setAccountTypeIcon(t.id, 'lucide:' + icon)
      await api.setAccountTypeIconBg(t.id, color)
      return t.id
    }
    const fb = await type('Facebook ', 'https://www.facebook.com/', 'store', '#1677e0')
    const shop = await type('Shopee ', base, 'shopping-bag', '#d9480f')
    const make = (typeId, nickname) => api.createAccount({ typeId, nickname, username: null })
    const proxy = async (name, host, port, expiresOn) =>
      (
        await api.createProxy({
          name,
          protocol: 'http',
          host,
          port,
          username: '',
          ...(before ? {} : { expiresOn }),
        })
      ).id
    const p = {
      dead: await proxy('HN-02', '127.0.0.1', proxyPort, dates[3]),
      soon: await proxy('SG-01', 'sg1.example.com', 8080, null),
      ok: await proxy('DN-05', 'dn5.example.com', 8080, dates[2]),
    }
    const a = {
      out: (await make(fb, 'Shop quần áo')).id,
      never: (await make(fb, 'Shop giày')).id,
      s1: (await make(shop, 'Bán sỉ')).id,
      s2: (await make(shop, 'Bán lẻ')).id,
      s3: (await make(shop, 'Kho hàng')).id,
    }
    await api.updateAccounts([a.s1, a.s2], { proxyId: p.dead })
    return { a, p }
  },
  { base, proxyPort, dates: [day(-1), day(2), day(40), day(120)], before },
)
const { a, p } = seed
await page.reload()
await page.waitForSelector('.sidebar-content')
if (process.env.THEME) await page.evaluate((t) => window.api.setTheme(t), process.env.THEME)
const resize = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
    [w, h],
  )
  await sleep(500)
}
await resize(1280, 860)
const shot = async (name) => {
  await sleep(300)
  await page.screenshot({ path: join(out, `${name}.png`) })
  const problems = await checkLayout(page)
  if (!before) check(`bố cục ${name}`, problems.length === 0, problems.join('; '))
}
const bell = page.locator('.activity-bar .activity-button[aria-haspopup="dialog"]')
const panel = page.locator('.noti-panel')
const alerts = panel.locator('.noti-alert')
const unseen = async () => {
  const badge = bell.locator('.activity-badge')
  return (await badge.count()) ? (await badge.innerText()).trim() : ''
}
const items = () => page.evaluate(async () => (await window.api.getAlerts()).items)
const kinds = async () => (await items()).map((x) => `${x.kind}:${x.targetId}`)
const openProxies = () => page.locator('.activity-bar .activity-button').nth(1)
const settings = async () => {
  await page
    .getByRole('button', { name: en ? /^Settings/ : /^Cài đặt/ })
    .first()
    .click()
  await page.locator('dialog[open]').waitFor()
}
const editProxy = async () => {
  await sleep(400) // lưu ô xong bảng vẽ lại, menu mở lúc đó sẽ tự đóng
  await page.locator('.proxies-screen tbody tr').first().click({ button: 'right' })
  await page
    .getByRole('menuitem', { name: en ? /^Edit/ : /^Sửa/ })
    .first()
    .click()
  await page.locator('dialog[open]').waitFor()
}

// Tài khoản có đăng nhập Facebook, tài khoản dùng proxy, tài khoản chưa đăng nhập bao giờ.
await page.evaluate(async (id) => {
  const expirationDate = Math.floor(Date.now() / 1000) + 90 * 86400
  await window.api.importCookiesText(
    id,
    JSON.stringify(
      ['c_user', 'xs'].map((name) => ({
        name,
        value: 'GiaTriCookieBiMat',
        domain: '.facebook.com',
        path: '/',
        secure: true,
        expirationDate,
      })),
    ),
  )
}, a.out)
for (const id of [a.never, a.out, a.s1]) {
  await page.evaluate((x) => window.api.openTab(x), id)
  await sleep(700)
}

if (before) {
  await bell.click()
  await shot('truoc-bang-1280')
  await page.keyboard.press('Escape')
  await openProxies().click()
  await shot('truoc-proxy-1280')
  await editProxy()
  await shot('truoc-sua-proxy-1280')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await settings()
  await shot('truoc-cai-dat-1280')
  await app.close()
  process.exit(0)
}

await sleep(2500)
check('lúc đầu không có cảnh báo', (await items()).length === 0, JSON.stringify(await items()))
check('chuông không có số', (await unseen()) === '')

// Proxy chết và cookie đăng nhập biến mất.
proxy.close()
proxy.closeAllConnections()
await page.evaluate(([id, url]) => window.api.navigateTab(id, url), [a.s1, base + '2'])
await page.evaluate(async (id) => {
  const keys = (await window.api.listCookies(id)).map(({ name, domain, path, secure }) => ({
    name,
    domain,
    path,
    secure,
  }))
  await window.api.removeCookies(id, keys)
}, a.out)
const broken = Date.now()
await sleep(5000)
check('chưa báo ngay từ lần đầu', (await items()).length === 0, JSON.stringify(await kinds()))
// Chờ lần kiểm tra thứ hai; trong lúc đó đặt hạn của hai proxy ở bảng.
await openProxies().click()
await page.locator('.proxies-screen').waitFor()
check(
  'có cột Hết hạn',
  (await page.locator('.proxies-screen thead').innerText()).includes(en ? 'Expires' : 'Hết hạn'),
)
check(
  'báo đăng xuất sau 15 giây',
  await until(async () => (await kinds()).includes(`signedOut:${a.out}`), 20_000),
  JSON.stringify(await kinds()),
)
await until(async () => (await toasts()).length === 1, 6000)
console.log(JSON.stringify(await toasts()))
check('một thông báo Windows cho tài khoản', (await toasts()).length === 1)
await page.evaluate((x) => window.api.openTab(x), a.s1)
await clickToast(0)
await sleep(800)
check('bấm thông báo thì đóng màn quản lý', (await page.locator('.proxies-screen').count()) === 0)
check(
  'và mở đúng tài khoản',
  (await page.evaluate(async () => (await window.api.listTabs()).activeId)) === a.out,
)
check(
  'báo proxy lỗi sau lần kiểm tra thứ hai',
  await until(async () => (await kinds()).includes(`proxyDown:${p.dead}`), 70_000),
  JSON.stringify(await kinds()),
)
console.log(`   sau ${Math.round((Date.now() - broken) / 1000)} giây`)
check(
  'tài khoản chưa từng đăng nhập không bị báo',
  !(await kinds()).includes(`signedOut:${a.never}`),
)
const setExpiry = (id, expiresOn) =>
  page.evaluate(
    async ([id, expiresOn]) => {
      const { name, protocol, host, port, username, notes } = (await window.api.listProxies()).find(
        (x) => x.id === id,
      )
      await window.api.updateProxy(id, { name, protocol, host, port, username, notes, expiresOn })
    },
    [id, expiresOn],
  )
await setExpiry(p.soon, day(2))
check('proxy còn 2 ngày được báo', (await kinds()).includes(`proxyExpiry:${p.soon}`))
check('proxy còn 40 ngày không báo', !(await kinds()).includes(`proxyExpiry:${p.ok}`))
await until(async () => (await toasts()).length >= 2, 6000)
console.log(JSON.stringify(await toasts()))
check('số trên chuông đếm 3 cảnh báo', (await unseen()) === '3', await unseen())
await shot('dong-1280')

await bell.click()
await panel.waitFor()
await sleep(300)
check('mở bảng thì số về 0', (await unseen()) === '', await unseen())
check('cảnh báo vẫn còn', (await alerts.count()) === 3, String(await alerts.count()))
console.log((await alerts.allInnerTexts()).map((x) => '   ' + x.replace(/\s+/g, ' ')).join('\n'))
await shot('bang-1280')
await alerts.first().click({ button: 'right' })
await shot('chuot-phai-1280')
await page.keyboard.press('Escape')
check('Esc ở menu chỉ đóng menu', (await panel.count()) === 1)
await alerts.filter({ hasText: 'HN-02' }).click()
await page.locator('.proxies-screen').waitFor()
check('bấm cảnh báo proxy mở Quản lý proxy', (await panel.count()) === 0)
await setExpiry(p.ok, day(-1))
await shot('proxy-1280')

// Sửa hạn ngay trong ô, rồi trong hộp thoại.
const row = (name) => page.locator('.proxies-screen tbody tr').filter({ hasText: name })
await row('DN-05').locator('td[data-col="expiresOn"]').dblclick()
const input = page.locator('.proxies-screen input[type="date"]')
await input.waitFor()
await shot('sua-o-1280')
await input.fill(day(60))
await page.keyboard.press('Enter')
check(
  'gia hạn thì hết cảnh báo',
  await until(async () => !(await kinds()).includes(`proxyExpiry:${p.ok}`), 3000),
)
await editProxy()
await shot('sua-proxy-1280')
await page.keyboard.press('Escape')
await sleep(200)

// AI đọc được, không gỡ được.
await page.evaluate(() => window.api.setMcpEnabled(true))
const status = await page.evaluate(() => window.api.getMcpStatus())
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const listed = await client.callTool({ name: 'list_alerts', arguments: {} })
const text = listed.content[0]?.text ?? ''
check('list_alerts trả 3 cảnh báo', (text.match(/"problem"/g) ?? []).length === 3, text)
check('list_alerts không có cookie', !text.includes('GiaTriCookieBiMat'))
await client.close()

// Tắt thông báo Windows ở Cài đặt.
await page.keyboard.press('Escape')
await settings()
await shot('cai-dat-1280')
await page
  .getByRole('checkbox', { name: en ? 'Show Windows notifications' : 'Hiện thông báo Windows' })
  .click()
await sleep(300)
await page.keyboard.press('Escape')
const count = (await toasts()).length
await setExpiry(p.ok, day(1))
await sleep(3800)
check('tắt thì không hiện thông báo Windows', (await toasts()).length === count)
check('nhưng bảng vẫn có', (await kinds()).includes(`proxyExpiry:${p.ok}`))

// Xử lý xong: cảnh báo tự biến mất.
proxy = newProxy()
await listen(proxy, proxyPort)
await page.evaluate((id) => window.api.checkProxies([id]), p.dead)
check(
  'proxy chạy lại thì hết cảnh báo',
  await until(async () => !(await kinds()).includes(`proxyDown:${p.dead}`), 5000),
)
await page.evaluate(([k, id]) => window.api.dismissAlert(k, id), ['proxyExpiry', p.soon])
check('gỡ cảnh báo', !(await kinds()).includes(`proxyExpiry:${p.soon}`))
await sleep(2500)
check('gỡ rồi không báo lại', !(await kinds()).includes(`proxyExpiry:${p.soon}`))

await resize(900, 600)
await bell.click()
await shot('bang-900')
await page.keyboard.press('Escape')
await openProxies().click()
await shot('proxy-900')
await editProxy()
await shot('sua-proxy-900')
await page.keyboard.press('Escape')
await app.close()
site.close()
proxy.close()
proxy.closeAllConnections()
const failed = results.filter((ok) => !ok).length
console.log(`${results.length - failed}/${results.length} đạt`)
process.exit(failed ? 1 : 0)

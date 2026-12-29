// Nút proxy và cookie ở mọi trình duyệt riêng, thanh bên mới, sửa ô ở Quản lý proxy
// (docs/plans/proxy-moi-trinh-duyet.md). App thật, một trang thử và một proxy giả có đăng nhập trên 127.0.0.1.
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/proxy-moi-trinh-duyet.mjs
/* global window, document, getComputedStyle */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer, request as httpRequest } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault, mainWindow } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const userData = mkdtempSync(join(tmpdir(), 'tabby-proxy-trong-'))
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}

// Tiêu đề trang nói yêu cầu đi đường nào; `direct` đếm yêu cầu đi thẳng bằng IP thật.
let direct = 0
const site = createServer((req, res) => {
  const via = req.headers['x-via-proxy']
  // `/khong-proxy` là trang của tài khoản không đặt proxy: đi thẳng là đúng.
  if (!via && req.url !== '/khong-proxy') direct++
  if (req.url.startsWith('/login'))
    res.setHeader('Set-Cookie', 'uid=an; Max-Age=86400; Path=/; HttpOnly')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>${via ? 'qua proxy' : 'đi thẳng'}</title><h1>${req.url}</h1>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const HOME = `http://127.0.0.1:${site.address().port}/`

const AUTH = 'Basic ' + Buffer.from('tabby:bi-mat-1').toString('base64')
const sockets = new Set()
const proxy = createServer((req, res) => {
  if (req.headers['proxy-authorization'] !== AUTH) {
    res.writeHead(407, { 'Proxy-Authenticate': 'Basic realm="e2e"' })
    res.end()
    return
  }
  const headers = { ...req.headers, 'x-via-proxy': '1' }
  delete headers['proxy-authorization']
  const up = httpRequest(req.url, { method: req.method, headers }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers)
    r.pipe(res)
  })
  up.on('error', () => res.destroy())
  req.pipe(up)
})
proxy.on('connection', (s) => {
  sockets.add(s)
  s.on('close', () => sockets.delete(s))
})
await new Promise((r) => proxy.listen(0, '127.0.0.1', r))
const proxyPort = proxy.address().port

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
let app
let page
const start = async () => {
  app = await electron.launch({
    executablePath: electronPath(repo),
    args: [repo, `--user-data-dir=${userData}`, '--disable-gpu', ...SANDBOX_ARGS],
    env,
  })
  page = await mainWindow(app)
  page.setDefaultTimeout(8000)
}
const size = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
    [w, h],
  )
  await page.waitForTimeout(400)
}
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
const until = async (fn, ms = 9000) => {
  const end = Date.now() + ms
  for (;;) {
    const value = await fn()
    if (value || Date.now() > end) return value
    await page.waitForTimeout(150)
  }
}
const tabs = async () => (await page.evaluate(() => window.api.listTabs())).tabs
const tab = async (id) => (await tabs()).find((t) => t.id === id)
const titled = (id, title) =>
  until(async () => {
    const t = await tab(id)
    return t && !t.loading && t.title === title
  })
const go = async (id, url) => {
  await page.evaluate(([id, url]) => window.api.navigateTab(id, url), [id, url])
  await until(async () => {
    const t = await tab(id)
    return t && !t.loading && t.url === url
  })
}
const row = (text) => page.locator('.account-item', { hasText: text })
const proxyButton = () => page.getByRole('button', { name: /^Proxy của tab này/ })
const pick = async (name) => {
  await proxyButton().click()
  await page.getByRole('option', { name }).click()
}

await start()
await passVault(page)
await size(1280, 800)
const ids = await page.evaluate(
  async ([home, port]) => {
    const api = window.api
    const type = await api.createAccountType({ name: 'Trang thử', homeUrl: home })
    const a = await api.createAccount({ typeId: type.id, nickname: 'Shop A' })
    const make = (name, port) =>
      api.createProxy({
        name,
        protocol: 'http',
        host: '127.0.0.1',
        port,
        username: 'tabby',
        password: 'bi-mat-1',
        notes: '',
      })
    const live = await make('Sống', port)
    const dead = await make('Đã chết với một cái tên rất dài để thử chỗ hẹp', 9)
    return { type: type.id, a: a.id, live: live.id, dead: dead.id }
  },
  [HOME, proxyPort],
)
await page.reload()
await page.waitForSelector('.open-blank')
await page.evaluate((id) => window.api.openTab(id), ids.a)
await until(async () => (await tab(ids.a))?.loading === false)

// 1. Trình duyệt "Trống": có icon loại, có nút proxy và cookie.
await page.getByRole('button', { name: 'Mở trình duyệt mới' }).click()
await page.getByRole('menuitem', { name: 'Trang thử' }).click()
const blank = (await until(async () => (await tabs()).find((t) => t.id < 0))).id
check('+ opens at once with the real IP', Boolean(await titled(blank, 'đi thẳng')))
check(
  'the empty browser has the icon of its type',
  (await row('Trống').locator('.type-icon').count()) === 1,
)
check('and a proxy button', await proxyButton().isVisible())

// 2. Chọn proxy: tải lại qua proxy (có đăng nhập), không yêu cầu nào đi thẳng.
direct = 0
await pick(/Sống/)
check(
  'choosing a proxy reloads through it',
  Boolean(await titled(blank, 'qua proxy')),
  JSON.stringify(await tab(blank)),
)
await go(blank, `${HOME}login`)
check('nothing went out with the real IP', direct === 0, String(direct))
check('the other browser keeps its own way', (await tab(ids.a)).title === 'đi thẳng')
await shot('trong-proxy')

// 3. Hộp Cookie của trình duyệt "Trống".
await page.getByRole('button', { name: 'Cookie của tab này' }).click()
const cookies = page.getByRole('dialog', { name: 'Cookie: Trống' })
await cookies.getByText('uid', { exact: true }).waitFor()
check('the cookie dialog lists its cookies', true)
await shot('trong-cookie')
await page.keyboard.press('Escape')
await cookies.waitFor({ state: 'detached' })

// 4. Đổi địa chỉ proxy đang dùng (sửa ô bằng nhấp đúp) rồi đổi lại.
await page.getByRole('button', { name: 'Quản lý proxy' }).first().click()
const liveRow = page.locator('.proxies-table tbody tr', { hasText: 'Sống' })
await liveRow.getByText('Sống').dblclick()
const editor = page.locator('.proxies-table tbody input:not([type="checkbox"])')
await editor.waitFor()
check('double click edits the cell, no dialog', (await page.getByRole('dialog').count()) === 0)
await editor.fill('Sống 2')
await editor.press('Enter')
await until(async () => (await page.locator('.proxies-table').innerText()).includes('Sống 2'))
await page.keyboard.press('Enter')
await page.waitForTimeout(300)
check('Enter on a row opens nothing', (await page.getByRole('dialog').count()) === 0)
await page.locator('.proxies-table').getByText('Sống 2').click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Sửa', exact: true }).click()
check('right click › Sửa opens the full dialog', await page.getByRole('dialog').isVisible())
await page.keyboard.press('Escape')

// 5. Tắt app rồi mở lại: vẫn proxy đó, lần tải đầu không lộ IP thật.
// Tài khoản không đặt proxy cũng được mở lại (tiếp tục như lần trước), nên cho nó địa chỉ riêng.
await go(ids.a, `${HOME}khong-proxy`)
await page.waitForTimeout(1500)
await app.close()
direct = 0
await start()
await page.waitForSelector('.open-blank')
await size(1280, 800)
await row('Trống').locator('.account-row').dblclick()
check(
  'after a restart it still goes through the proxy',
  Boolean(await titled(blank, 'qua proxy')),
  JSON.stringify(await tab(blank)),
)
check('with no direct request', direct === 0, String(direct))
check('the button names it', /Sống 2/.test(await proxyButton().getAttribute('aria-label')))

// 6. Lưu tài khoản: tài khoản mới mang theo proxy.
await page.getByRole('button', { name: /^Lưu tài khoản/ }).click()
// Trang giả không đặt cookie nào nên app hỏi lại trước khi lưu.
await page.getByRole('button', { name: 'Vẫn lưu' }).click()
await page.locator('.save-account').waitFor({ state: 'detached' })
const saved = (await page.evaluate(() => window.api.listAccounts())).find((a) => a.id !== ids.a)
check(
  'the saved account gets the proxy',
  saved?.proxyId === ids.live,
  JSON.stringify(saved?.proxyId),
)

// 7. Proxy chết: chặn, không dùng IP thật. Tên dài ở cửa sổ nhỏ nhất.
direct = 0
await pick(/Đã chết/)
await until(async () => (await tab(blank))?.loading === false)
await page.waitForTimeout(1500)
check('a dead proxy never falls back to the real IP', direct === 0, String(direct))
await size(900, 600)
const overflow = await page.evaluate(() => {
  const bar = document.querySelector('.toolbar')
  return bar.scrollWidth - bar.clientWidth
})
check('a long proxy name does not overflow at 900', overflow <= 0, String(overflow))
await shot('chet-900')
await size(1280, 800)

// 8. Tài khoản: nút proxy đổi proxy của tài khoản.
// Tài khoản không tự mở lại sau khi tắt app (chỉ trình duyệt "Trống").
await page.evaluate((id) => window.api.openTab(id), ids.a)
await until(async () => (await page.evaluate(() => window.api.listTabs())).activeId === ids.a)
await pick(/Sống 2/)
check('an account changes its own proxy', Boolean(await titled(ids.a, 'qua proxy')))
const proxyIdOf = (id) =>
  page.evaluate(
    async (id) => (await window.api.listAccounts()).find((a) => a.id === id).proxyId,
    id,
  )
check('and it is stored on the account', (await proxyIdOf(ids.a)) === ids.live)

// 9. Thanh bên: di chuột không làm chữ và chấm xanh nhúc nhích; đang mở và đang chọn khác nhau.
await row('Trống').locator('.account-row').click()
await page.mouse.move(700, 600)
const place = () =>
  row('Shop A').evaluate((li) =>
    JSON.stringify(
      [...li.querySelectorAll('*')].map((e) => {
        const b = e.getBoundingClientRect()
        return [b.x, b.y, b.width, b.height]
      }),
    ),
  )
const before = await place()
await row('Shop A').locator('.account-row').hover()
await page.waitForTimeout(300)
check('hovering a row moves nothing', (await place()) === before)
await page.mouse.move(700, 600)
await page.waitForTimeout(300)
const look = (text) =>
  row(text).evaluate((li) => {
    const s = getComputedStyle(li.querySelector('.nav-row'))
    return { bg: s.backgroundColor, shadow: s.boxShadow }
  })
const [open, chosen] = [await look('Shop A'), await look('Trống')]
check(
  'open and selected rows look different',
  open.bg !== chosen.bg && open.shadow !== chosen.shadow,
  JSON.stringify([open, chosen]),
)
check(
  'no buttons inside rows',
  (await page.locator('.account-item button').count()) ===
    (await page.locator('.account-item button.account-row').count()),
)
await shot('thanh-ben')

// 10. Xóa proxy đang dùng: hộp xác nhận nêu cả trình duyệt "Trống", xóa xong thì về "Không proxy".
await page.evaluate(([id, p]) => window.api.setBlankProxy(id, p), [blank, ids.live])
await page.getByRole('button', { name: 'Quản lý proxy' }).first().click()
await page.locator('.proxies-table').getByText('Sống 2').click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Xóa', exact: true }).click()
const confirm = page.getByRole('dialog')
await confirm.waitFor()
check(
  'the delete dialog names the empty browser',
  /Trống/.test(await confirm.innerText()),
  await confirm.innerText(),
)
await shot('xoa-proxy')
await confirm.getByRole('button', { name: /^Xóa/ }).click()
await until(async () => (await tab(blank)).blank.proxyId === null)
check(
  'deleting it leaves the empty browser without a proxy',
  (await tab(blank)).blank.proxyId === null,
)
check('and the account too', (await proxyIdOf(ids.a)) === null)

await app.close()
for (const s of sockets) s.destroy()
proxy.close()
site.closeAllConnections()
site.close()
console.log(failed === 0 ? 'OK' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

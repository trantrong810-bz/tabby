// Kiểm tra nhiều trang trong một tài khoản trên app thật (UI đợt 4): link target=_blank mở trang
// mới cùng tài khoản, window.open có kích thước vẫn là popup, nút +, đóng trang, trang chủ không
// đóng được và địa chỉ chỉ đọc, trần 10 trang. Thư mục dữ liệu tạm, trang thử trên 127.0.0.1.
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/ui-dot-4-pages.mjs
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { electronPath, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = join(repo, 'docs/screenshots/ui-dot-4')
mkdirSync(shots, { recursive: true })
const appData = mkdtempSync(join(tmpdir(), 'accmgr-ui4-'))
const env = { ...process.env, APPDATA: appData }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

// Trang thử: mỗi đường dẫn là một trang có link tab mới, link popup và cookie server nhận.
let n = 0
const server = createServer((req, res) => {
  const path = req.url ?? '/'
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>${path === '/' ? 'Trang thử' : 'Trang ' + path}</title>
<body style="font:18px Segoe UI;padding:24px"><h2>Trang thử nhiều trang: ${path}</h2>
<p>Cookie server nhận: <b>${req.headers.cookie ?? '(không có)'}</b></p>
<p><a id="blank" href="/p${++n}" target="_blank">Link mở tab mới (target=_blank)</a></p>
<p><button id="pop" onclick="window.open('/popup','pop','width=520,height=420')">Mở popup có kích thước</button></p></body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/`

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${appData}`],
  env,
})
const ud = await app.evaluate(({ app }) => app.getPath('userData'))
if (!ud.startsWith(appData)) throw new Error('userData not isolated: ' + ud)
const page = await app.firstWindow()
await passVault(page)
await page.waitForSelector('.sidebar-content')
await app.evaluate(({ BrowserWindow }) => {
  BrowserWindow.getAllWindows()[0].setBounds({ x: 40, y: 40, width: 1280, height: 800 })
})

async function waitFor(fn, ms = 15000) {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) return null
    await new Promise((r) => setTimeout(r, 200))
  }
}

async function shot(name) {
  const b = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.setAlwaysOnTop(true)
    w.focus()
    return w.getContentBounds()
  })
  await new Promise((r) => setTimeout(r, 800))
  if (process.platform !== 'win32') return
  const out = join(shots, name).replace(/\//g, '\\')
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Add-Type -AssemblyName System.Drawing; ` +
      `Add-Type 'using System;using System.Runtime.InteropServices;public class D{[DllImport("user32.dll")]public static extern int GetDpiForSystem();}'; $k=[D]::GetDpiForSystem()/96; ` +
      `$bmp=New-Object System.Drawing.Bitmap ([int](${b.width}*$k)),([int](${b.height}*$k)); $gr=[System.Drawing.Graphics]::FromImage($bmp); ` +
      `$gr.CopyFromScreen([int](${b.x}*$k),[int](${b.y}*$k),0,0,$bmp.Size); $bmp.Save('${out}'); $gr.Dispose(); $bmp.Dispose()`,
  ])
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setAlwaysOnTop(false))
}

/** webContents trang web (không gồm cửa sổ app). */
const webPages = () =>
  app.evaluate(({ webContents }) =>
    webContents
      .getAllWebContents()
      .filter((wc) => /^https?:\/\/127\.0\.0\.1/.test(wc.getURL()))
      .map((wc) => ({ id: wc.id, url: wc.getURL(), storage: wc.session.getStoragePath() })),
  )
const windowCount = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)
const tabsCount = () => page.locator('.page-tab').count()
const address = () => page.locator('.address-input').inputValue()
/** Chạy JS (có cử chỉ người dùng) trong trang đang xem: trang có URL bằng ô địa chỉ. */
async function inActive(code) {
  const url = await address()
  const target = (await webPages()).find((p) => p.url === url)
  if (!target) throw new Error('active page not found: ' + url)
  return app.evaluate(
    ({ webContents }, [id, code]) => webContents.fromId(id).executeJavaScript(code, true),
    [target.id, code],
  )
}
const ready = () =>
  waitFor(async () => {
    try {
      return (await inActive('document.readyState')) === 'complete'
    } catch {
      return false
    }
  })

// Loại "Trang thử" + một tài khoản.
await page.getByRole('button', { name: 'Thêm loại tài khoản' }).first().click()
let d = page.getByRole('dialog')
await d.getByLabel('Tên loại').fill('Trang thử')
await d.getByLabel('Trang chủ').fill(base)
await d.getByRole('button', { name: 'Lưu' }).click()
await d.waitFor({ state: 'detached' })
await page
  .locator('.type-row', { hasText: 'Trang thử' })
  .getByRole('button', { name: 'Thêm tài khoản vào loại' })
  .click()
d = page.getByRole('dialog')
await d.getByLabel('Tên hiển thị').fill('Tài khoản A')
await d.getByRole('button', { name: 'Lưu' }).click()
await d.waitFor({ state: 'detached' })
await page.locator('.account-item', { hasText: 'Tài khoản A' }).locator('.account-row').click()
await waitFor(async () => (await address()) === base)
await ready()
await inActive("document.cookie = 'who=A; max-age=86400; path=/'; 1")

// 1. Trang chủ: một tab, không có nút đóng, địa chỉ chỉ đọc.
check('home page is the only page', (await tabsCount()) === 1)
check('home page has no close button', (await page.locator('.page-tab-close').count()) === 0)
const input = page.locator('.address-input')
check(
  'home page address is read-only',
  (await input.evaluate((el) => el.readOnly)) && (await input.getAttribute('title'))?.length > 0,
  await input.getAttribute('title'),
)
await shot('01-trang-chu-chi-doc.png')

// 2. Link target=_blank → trang mới cùng tài khoản, không thêm cửa sổ.
const winsBefore = await windowCount()
await inActive("document.getElementById('blank').click(); 1")
await waitFor(async () => (await tabsCount()) === 2)
check('target=_blank opens a second page', (await tabsCount()) === 2)
check('no child window for target=_blank', (await windowCount()) === winsBefore)
await waitFor(async () => /\/p\d+$/.test(await address()))
check('switched to the new page', /\/p\d+$/.test(await address()), await address())
await ready()
const pages = await webPages()
const home = pages.find((p) => p.url === base)
const fresh = pages.find((p) => /\/p\d+$/.test(p.url))
check('new page uses the account partition', home && fresh && home.storage === fresh.storage)
check(
  'new page sends the account cookie',
  String(await inActive('document.body.innerText')).includes('who=A'),
)
check('other pages address is editable', !(await input.evaluate((el) => el.readOnly)))
check('other page has a close button', (await page.locator('.page-tab-close').count()) === 1)
await shot('02-link-tab-moi.png')

// 3. Gõ địa chỉ ở trang không phải trang chủ.
await input.fill(base + 'typed')
await input.press('Enter')
check(
  'typing an address on another page navigates it',
  Boolean(await waitFor(async () => (await address()) === base + 'typed')),
)
await ready()

// 4. window.open có kích thước → popup (cửa sổ con), số trang không đổi.
await inActive("document.getElementById('pop').click(); 1")
const popped = await waitFor(async () => (await windowCount()) === winsBefore + 1)
check('sized window.open still opens a popup window', Boolean(popped))
check('popup did not add a page', (await tabsCount()) === 2)
await shot('03-popup-co-kich-thuoc.png')
await app.evaluate(({ BrowserWindow }) => {
  const [main, ...rest] = BrowserWindow.getAllWindows().sort((a, b) => a.id - b.id)
  void main
  for (const w of rest) w.close()
})
await waitFor(async () => (await windowCount()) === winsBefore)

// 5. Nút + mở trang chủ thành trang mới.
await page.getByRole('button', { name: 'Mở trang chủ trong tab mới' }).click()
await waitFor(async () => (await tabsCount()) === 3)
check('+ opens a third page', (await tabsCount()) === 3)
check(
  '+ page shows the home address',
  Boolean(await waitFor(async () => (await address()) === base)),
)
check('the + page is not the home page (editable)', !(await input.evaluate((el) => el.readOnly)))
await shot('04-nut-cong.png')

// 6. Đóng trang đang xem → sang trang đứng trước.
await page.locator('.page-tab.active .page-tab-close').click()
await waitFor(async () => (await tabsCount()) === 2)
check('closing a page removes it', (await tabsCount()) === 2)
check(
  'closing the active page shows the previous one',
  (await page.locator('.page-tab').nth(1).getAttribute('class')).includes('active'),
)

// 7. Mở tới 10 trang; link thứ 11 mở trong trang đang xem.
await ready()
for (let i = 0; i < 12 && (await tabsCount()) < 10; i++) {
  const c = await tabsCount()
  await inActive("document.getElementById('blank').click(); 1")
  await waitFor(async () => (await tabsCount()) === c + 1)
  await ready()
}
check('reaches 10 pages', (await tabsCount()) === 10)
const before = await address()
await inActive("document.getElementById('blank').click(); 1")
const moved = await waitFor(async () => (await address()) !== before)
check('11th link stays at 10 pages', (await tabsCount()) === 10)
check('11th link loads in the current page', Boolean(moved), `${before} → ${await address()}`)
check('no child window for the 11th link', (await windowCount()) === winsBefore)
await ready()
await shot('05-muoi-trang.png')

await app.close()
server.close()
const failed = results.filter((r) => !r.ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)

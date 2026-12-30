/* global window */
// Kiểm tra cách ly tài khoản trên app thật (đợt 3): cookie, popup, đóng/mở lại, khởi động lại,
// user agent, quyền. Dùng thư mục dữ liệu tạm và một trang thử trên 127.0.0.1; không đăng nhập trang thật.
// Chạy: npm run build && node scripts/e2e/gd1-dot3-isolation.mjs
import { _electron as electron } from 'playwright-core'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
// Ảnh chỉ chụp khi có SHOTS=<thư mục>.
const shots = process.env.SHOTS
const appData = mkdtempSync(join(tmpdir(), 'accmgr-dot3-'))
const env = { ...process.env, APPDATA: appData }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

// Trang thử: hiện cookie mà server nhận được.
const seen = []
const server = createServer((req, res) => {
  seen.push({ url: req.url, cookie: req.headers.cookie ?? '' })
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>Trang thử ${req.url}</title><body style="font:20px Segoe UI;padding:24px">
<h2>Trang thử cách ly</h2><p>Cookie server nhận: <b id="c">${req.headers.cookie ?? '(không có)'}</b></p></body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/`

async function launch() {
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: [repo, `--user-data-dir=${appData}`, ...SANDBOX_ARGS],
    env,
  })
  const ud = await app.evaluate(({ app }) => app.getPath('userData'))
  if (!ud.startsWith(appData)) throw new Error('userData not isolated: ' + ud)
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  await passVault(page)
  await page.waitForSelector('.sidebar-content')
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.setBounds({ x: 40, y: 40, width: 1280, height: 800 })
  })
  return { app, page }
}

/** Mảng {id, url, partitionPath} của các webContents trang web. */
const webPages = (app) =>
  app.evaluate(({ webContents }) =>
    webContents
      .getAllWebContents()
      .filter((wc) => /^https?:/.test(wc.getURL()) && !wc.getURL().includes('localhost:5173'))
      .map((wc) => ({
        id: wc.id,
        url: wc.getURL(),
        storage: wc.session.getStoragePath(),
        type: wc.getType(),
      })),
  )
const run = (app, id, code) =>
  app.evaluate(
    ({ webContents }, [id, code]) => webContents.fromId(id).executeJavaScript(code, true),
    [id, code],
  )

async function waitFor(fn, ms = 15000) {
  const end = Date.now() + ms
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) return null
    await new Promise((r) => setTimeout(r, 200))
  }
}

async function shot(app, name) {
  if (!shots || process.platform !== 'win32') return // ảnh chụp màn hình chỉ làm trên Windows
  const b = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]
    w.setAlwaysOnTop(true)
    w.focus()
    return w.getContentBounds()
  })
  await new Promise((r) => setTimeout(r, 700))
  const out = join(shots, name).replace(/\//g, '\\')
  execFileSync('powershell', [
    '-NoProfile',
    '-Command',
    `Add-Type -AssemblyName System.Drawing; Add-Type -AssemblyName System.Windows.Forms; ` +
      `$g=[System.Drawing.Graphics]; $s=[System.Windows.Forms.Screen]::PrimaryScreen; ` +
      `$dpi=(New-Object System.Drawing.Bitmap 1,1).HorizontalResolution; ` +
      `Add-Type 'using System;using System.Runtime.InteropServices;public class D{[DllImport("user32.dll")]public static extern int GetDpiForSystem();}'; $k=[D]::GetDpiForSystem()/96; ` +
      `$bmp=New-Object System.Drawing.Bitmap ([int](${b.width}*$k)),([int](${b.height}*$k)); $gr=$g::FromImage($bmp); ` +
      `$gr.CopyFromScreen([int](${b.x}*$k),[int](${b.y}*$k),0,0,$bmp.Size); $bmp.Save('${out}'); $gr.Dispose(); $bmp.Dispose()`,
  ])
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setAlwaysOnTop(false))
}

// Mở bằng API (kịch bản không kiểm cú bấm ở thanh bên).
const openAccount = (page, label) => page.evaluate((id) => window.api.openTab(id), ids[label])
const row = (page, label) => page.locator('.account-row', { hasText: label })

let { app, page } = await launch()
const ids = await page.evaluate(async (base) => {
  const api = window.api
  const test = await api.createAccountType({ name: 'Trang thử', homeUrl: base })
  const other = await api.createAccountType({ name: 'Trang thử 2', homeUrl: `${base}second` })
  const out = {}
  for (const [typeId, label] of [
    [test.id, 'Tài khoản A'],
    [test.id, 'Tài khoản B'],
    [other.id, 'Tài khoản C'],
  ])
    out[label] = (await api.createAccount({ typeId, nickname: label })).id
  return out
}, base)
await page.reload()
await page.waitForSelector('.sidebar-content')

// Tab A: đặt cookie
await openAccount(page, 'Tài khoản A')
const a = await waitFor(async () => (await webPages(app)).find((p) => p.url.startsWith(base)))
await waitFor(async () => (await run(app, a.id, 'document.readyState')) === 'complete')
await run(app, a.id, "document.cookie = 'who=A; max-age=86400; path=/'; location.reload(); 1")
await waitFor(() => seen.some((s) => s.cookie.includes('who=A')))
check(
  'tab A sends its cookie',
  seen.some((s) => s.cookie.includes('who=A')),
)

// Tab B: không thấy cookie của A
const before = seen.length
await openAccount(page, 'Tài khoản B')
const b = await waitFor(async () =>
  (await webPages(app)).find((p) => p.url.startsWith(base) && p.id !== a.id),
)
await waitFor(() => seen.length > before)
const bReq = seen.slice(before)
check(
  'tab B does not see A cookie (server side)',
  bReq.every((s) => !s.cookie.includes('who=A')),
  JSON.stringify(bReq.map((s) => s.cookie)),
)
check('tab B document.cookie empty', (await run(app, b.id, 'document.cookie')) === '')
check(
  'A and B use different partitions',
  a.storage !== b.storage,
  `${a.storage.split(/[\\/]/).at(-1)} vs ${b.storage.split(/[\\/]/).at(-1)}`,
)
await run(app, b.id, "document.cookie = 'who=B; max-age=86400; path=/'; location.reload(); 1")
await waitFor(() => seen.some((s) => s.cookie.includes('who=B')))
await row(page, 'Tài khoản B').locator('.status-dot').waitFor()
await shot(app, 'gd1-dot3-1-tab-B.png')

// UA và quyền
const ua = await run(app, b.id, 'navigator.userAgent')
check('user agent has no Electron/app name', !/Electron|Tabby|tabby/i.test(ua), ua)
const geo = await run(
  app,
  b.id,
  "new Promise(r => navigator.geolocation.getCurrentPosition(() => r('granted'), e => r('denied:' + e.code)))",
)
check('geolocation denied', String(geo).startsWith('denied'), String(geo))
const cam = await run(
  app,
  b.id,
  "navigator.mediaDevices.getUserMedia({video:true}).then(() => 'granted', e => 'denied:' + e.name)",
)
check('camera denied', String(cam).startsWith('denied'), String(cam))

// Popup từ tab A mở cùng partition, thấy cookie A
await openAccount(page, 'Tài khoản A')
const n0 = seen.length
await run(app, a.id, `window.open('${base}popup', '_blank', 'width=500,height=500'); 1`)
await waitFor(() => seen.slice(n0).some((s) => s.url === '/popup'))
const popupReq = seen.slice(n0).find((s) => s.url === '/popup')
check(
  'popup from A carries A cookie',
  popupReq?.cookie.includes('who=A') ?? false,
  popupReq?.cookie,
)
const pop = await waitFor(async () => (await webPages(app)).find((p) => p.url.endsWith('/popup')))
check('popup uses A partition', pop?.storage === a.storage)
const badPopup = await run(app, a.id, "String(window.open('file:///C:/Windows/win.ini'))")
check('popup to file:// denied', badPopup === 'null', badPopup)
await app.evaluate(({ webContents }, id) => webContents.fromId(id).close(), pop.id)

// Trang thử thứ hai (loại khác) tải được trong tab của nó
await openAccount(page, 'Tài khoản C')
const c = await waitFor(async () => (await webPages(app)).find((p) => p.url === `${base}second`))
if (c) await waitFor(async () => (await run(app, c.id, 'document.readyState')) === 'complete')
const cTitle = c ? await run(app, c.id, 'document.title') : ''
check('second test site loads in its tab', cTitle === 'Trang thử /second', cTitle)
await shot(app, 'gd1-dot3-2-trang-thu-2.png')

// Hộp thoại che trang (chỉ chụp ảnh)
await page.getByRole('button', { name: 'Cài đặt', exact: true }).click()
await shot(app, 'gd1-dot3-3-hop-thoai.png')
await page.getByRole('button', { name: 'Đóng cài đặt' }).click()

// Đóng tab A rồi mở lại: vẫn còn cookie
await row(page, 'Tài khoản A').click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Đóng', exact: true }).click()
await waitFor(async () => !(await webPages(app)).some((p) => p.id === a.id))
check('closing tab A destroys its page', !(await webPages(app)).some((p) => p.id === a.id))
const n1 = seen.length
await openAccount(page, 'Tài khoản A')
await waitFor(() => seen.length > n1)
check(
  'reopened tab A keeps its cookie',
  seen.slice(n1).some((s) => s.cookie.includes('who=A')),
)
console.log('closing')
await Promise.race([app.close(), new Promise((r) => setTimeout(r, 10000))])
console.log('closed')

// Khởi động lại: B vẫn còn cookie
// Ghi mốc trước khi mở: app "tiếp tục như lần trước" có thể tự tải lại tab B.
const n2 = seen.length
;({ app, page } = await launch())
console.log('restarted')
await openAccount(page, 'Tài khoản B')
await waitFor(() => seen.length > n2)
check(
  'after restart tab B keeps its cookie',
  seen.slice(n2).some((s) => s.cookie.includes('who=B') && !s.cookie.includes('who=A')),
)
await row(page, 'Tài khoản B').locator('.status-dot').waitFor()
await shot(app, 'gd1-dot3-4-sau-khoi-dong-lai.png')
await app.close()
server.close()
const passed = results.filter((r) => r.ok).length
console.log(`\n${passed}/${results.length} passed`)
process.exit(passed === results.length ? 0 : 1)

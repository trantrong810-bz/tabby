/* global window */
// Menu chuột phải trong trang web trên app thật (docs/plans/menu-chuot-phai-trong-trang.md): chuột và phím
// thật bằng xdotool, chọn mục bằng phím mũi tên. Chỉ chạy trên Linux: npm run build, cài xdotool, openbox,
// imagemagick, rồi
//   xvfb-run -a -s "-screen 0 1280x860x24" node scripts/e2e/menu-chuot-phai.mjs
// SHOTS=<thư mục> để lưu ảnh, THEME=light|dark|modern, LANG_UI=en.
import { _electron as electron } from 'playwright-core'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const dlDir = mkdtempSync(join(tmpdir(), 'tabby-menu-dl-'))
const env = {
  ...process.env,
  TABBY_E2E_PLAIN_OS_KEY: '1',
  TABBY_E2E_FORCE_PIN: '1',
  TABBY_E2E_DOWNLOADS_DIR: dlDir,
}
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(fn, ms = 6000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await fn()) return true
  return false
}

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" rx="12" fill="#2f6fed"/><text x="60" y="80" font-size="24" fill="white">Ảnh thử</text></svg>`
const server = createServer((req, res) => {
  if (req.url === '/anh.svg') {
    res.setHeader('Content-Type', 'image/svg+xml')
    return res.end(SVG)
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  // /rieng tự dùng Ctrl+S như Google Docs.
  const own =
    req.url === '/rieng'
      ? `<script>addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 's') { e.preventDefault(); document.title = 'lưu riêng' } })</script>`
      : ''
  res.end(`<!doctype html><title>Trang ${req.url.slice(1) || 'chủ'}</title>${own}
<body style="font:16px/1.7 sans-serif;margin:32px;max-width:640px"><h1>Đơn hàng hôm nay</h1>
<p id="text">Khách đã <span id="word">thanh toán</span> và chờ giao hàng.</p>
<p><a id="link" href="/chi-tiet">Xem chi tiết đơn hàng</a></p>
<p><img id="image" src="/anh.svg" width="240" height="140"></p>
<p><input id="box" value="Ghi chú cho shipper" style="font:inherit;padding:8px;width:300px"></p></body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/`

const wm = spawn('openbox', { stdio: 'ignore' })
await sleep(500)
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-menu-'))}`,
    '--disable-gpu',
    '--password-store=basic',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
await passVault(page)
await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0]
  win.setBounds({ x: 0, y: 0, width: 1280, height: 860 })
  win.focus()
})
await page.evaluate(
  async ([homeUrl, theme]) => {
    const { id } = await window.api.createAccountType({ name: 'Shop', homeUrl, color: '#1877f2' })
    await window.api.createAccount({ typeId: id, nickname: 'Shop A' })
    if (theme) await window.api.setTheme(theme)
  },
  [base, process.env.THEME ?? null],
)
if (process.env.LANG_UI === 'en')
  await page.evaluate(() => localStorage.setItem('tabby.language', 'en'))
await page.reload()
await page.waitForSelector('.sidebar-content')
const id = await page.evaluate(async () => {
  const [account] = await window.api.listAccounts()
  await window.api.openTab(account.id)
  return account.id
})
const tab = () =>
  page.evaluate(async () => {
    const { tabs, activeId } = await window.api.listTabs()
    return tabs.find((t) => t.id === activeId) ?? null
  })
const paths = async () => (await tab()).pages.map((p) => p.url.replace(base, '/'))
await waitFor(async () => (await tab())?.url === base && !(await tab()).loading)
await sleep(500)

const xdo = async (...args) => {
  execFileSync('xdotool', args.map(String))
  await sleep(250)
}
const key = (...combos) => xdo('key', '--clearmodifiers', '--delay', '60', ...combos)
const shot = async (name) => {
  if (!shots) return
  await sleep(400)
  execFileSync('import', ['-window', 'root', join(shots, name)])
}
/** Chạy script trong trang đang hiện. */
const inPage = (code, url = base) =>
  app.evaluate(
    ({ webContents }, [script, at]) =>
      webContents
        .getAllWebContents()
        .find((wc) => wc.getURL() === at)
        .executeJavaScript(script),
    [code, url],
  )
/** Chuột phải vào giữa phần tử, như người dùng. */
const rightClick = async (selector, url = base) => {
  const rect = await inPage(
    `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`,
    url,
  )
  const origin = await app.evaluate(({ BrowserWindow }, at) => {
    // Cửa sổ mã nguồn không chứa trang con nào.
    const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length > 0)
    const view = win.contentView.children.find((v) => v.webContents?.getURL() === at)
    const content = win.getContentBounds()
    const area = view.getBounds()
    return [content.x + area.x, content.y + area.y]
  }, url)
  await xdo('mousemove', Math.round(origin[0] + rect[0]), Math.round(origin[1] + rect[1]))
  await xdo('click', 3)
  await sleep(300)
}
/** Chọn mục thứ n (đếm cả mục mờ? không: phím mũi tên bỏ qua mục mờ). */
const choose = (n) => key(...Array(n).fill('Down'), 'Return')
const saved = () => readdirSync(dlDir).sort()

// 1. Chỗ trống: menu của trang, chọn "Lưu trang".
await rightClick('h1')
await shot('1-trang.png')
await key('Escape')
await rightClick('h1')
await choose(2)
const FILE = `${id}_Trang chủ.mhtml`
check(
  '1 saves the page into the Tabby folder',
  await waitFor(() => existsSync(join(dlDir, FILE))),
  saved(),
)
const entry = () => page.evaluate(async () => (await window.api.listDownloads())[0])
check(
  '1 lists it as a finished download',
  await waitFor(async () => (await entry())?.state === 'completed'),
  await entry(),
)
check(
  '1 the file holds the page with its picture',
  /anh\.svg/.test(readFileSync(join(dlDir, FILE), 'latin1')),
)

// 2. Link: tab nền, cùng tài khoản.
await rightClick('#link')
await shot('2-link.png')
await choose(1)
check(
  '2 opens the link behind the page',
  await waitFor(async () => (await paths()).includes('/chi-tiet')),
  await paths(),
)
check('2 stays on the page', (await tab()).url === base)

// 3. Ảnh: lưu.
await rightClick('#image')
await shot('3-anh.png')
await choose(2)
check('3 saves the image', await waitFor(() => existsSync(join(dlDir, `${id}_anh.svg`))), saved())

// 4. Chữ đang chọn (chỉ xem menu: tìm và dịch cần mạng).
await inPage(`getSelection().selectAllChildren(document.querySelector('#word'))`)
await rightClick('#word')
await shot('4-chu.png')
await choose(1)
const copied = () => app.evaluate(({ clipboard }) => clipboard.readText())
check(
  '4 copies the selected text',
  await waitFor(async () => (await copied()) === 'thanh toán'),
  await copied(),
)

// 5. Ô nhập: dán.
await inPage(`document.querySelector('#box').select()`)
await rightClick('#box')
await shot('5-o-nhap.png')
await key('Escape')
await key('ctrl+a')
await rightClick('#box')
// Không có gì để hoàn tác: Cắt, Chép, Dán.
await choose(3)
const box = () => inPage(`document.querySelector('#box').value`)
check(
  '5 pastes over the selected text',
  await waitFor(async () => (await box()).includes('thanh toán')),
  await box(),
)

// Trang có Ctrl+S riêng thì trang dùng, Tabby không lưu.
const own = `${base}rieng`
await page.evaluate(([to, url]) => window.api.openPageFromInput(to, url), [id, own])
await waitFor(async () => (await tab()).url === own && !(await tab()).loading)
await inPage('window.focus()', own)
const before = saved().length
await key('ctrl+s')
await sleep(1000)
check(
  '5 a page with its own Ctrl+S keeps it',
  (await inPage('document.title', own)) === 'lưu riêng' && saved().length === before,
  saved(),
)
await page.evaluate(([to, url]) => window.api.openPageFromInput(to, url), [id, base])
await waitFor(async () => (await tab()).url === base && !(await tab()).loading)

// 6. Mã nguồn bằng Ctrl+U, DevTools, rồi khóa app: cả hai đóng.
const windows = () =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((win) => win.webContents.getURL()),
  )
const devTools = () =>
  app.evaluate(
    ({ webContents }, url) =>
      webContents
        .getAllWebContents()
        .find((wc) => wc.getURL() === url)
        .isDevToolsOpened(),
    base,
  )
await inPage(`document.activeElement.blur(); getSelection().empty()`)
await key('ctrl+u')
check(
  '6 Ctrl+U shows the source in its own window',
  await waitFor(async () => (await windows()).includes(`view-source:${base}`)),
  await windows(),
)
await sleep(800)
await shot('6-ma-nguon.png')
await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()
    .find((win) => !win.webContents.getURL().startsWith('view-source:'))
    .focus(),
)
await sleep(400)
await rightClick('#image')
await key('Up', 'Return')
check('6 Inspect opens DevTools', await waitFor(devTools))
await sleep(2000)
await shot('7-kiem-tra.png')
await page.evaluate(() => window.api.lockVault())
check(
  '6 locking closes the source window and DevTools',
  await waitFor(async () => (await windows()).length === 1 && !(await devTools())),
  await windows(),
)

const failed = results.filter((ok) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
await app.evaluate(({ app: electronApp }) => electronApp.exit())
wm.kill()
server.close()
process.exit(failed ? 1 : 0)

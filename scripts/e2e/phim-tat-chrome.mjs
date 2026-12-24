/* global window, document */
// Phím tắt như Chrome trên app thật (docs/plans/phim-tat-chrome.md), bấm phím thật bằng xdotool:
// Ctrl+F, Ctrl+T, Ctrl+W, Ctrl+Tab, Ctrl+Shift+T, ở trang web, ở khung app, lúc mở hộp thoại, lúc khóa app.
// Chỉ chạy trên Linux: npm run build, cài xdotool, openbox, imagemagick, rồi
//   xvfb-run -a -s "-screen 0 1280x860x24" node scripts/e2e/phim-tat-chrome.mjs
// SHOTS=<thư mục> để lưu ảnh, THEME=light|dark|modern, SIZE=900x600, LANG_UI=en.
import { _electron as electron } from 'playwright-core'
import { execFileSync, spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, E2E_PIN, lockOverlayPage, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const [width, height] = (process.env.SIZE ?? '1280x860').split('x').map(Number)
const appData = mkdtempSync(join(tmpdir(), 'tabby-keys-'))
const env = { ...process.env, APPDATA: appData, TABBY_E2E_PLAIN_OS_KEY: '1' }
env.TABBY_E2E_FORCE_PIN = '1'
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || detail === '' ? '' : ' — ' + detail}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(fn, ms = 5000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await fn()) return true
  return false
}

// Trang có 12 chữ "đơn hàng"; /sheet tự dùng Ctrl+F như Google Sheets.
const lines = Array.from(
  { length: 12 },
  (_, i) => `<p>Mã ${1000 + i}: đơn hàng số ${i + 1} đã giao cho khách.</p>`,
).join('')
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  const own =
    req.url === '/sheet'
      ? `<script>addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 'f') { e.preventDefault(); document.title = 'tìm riêng' } })</script>`
      : ''
  res.end(`<!doctype html><title>Trang ${req.url}</title>${own}
<body style="font:16px/1.7 sans-serif;margin:32px;max-width:720px"><h1>Trang ${req.url}</h1>${lines}</body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/`

const wm = spawn('openbox', { stdio: 'ignore' })
await sleep(500)
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${appData}`,
    '--disable-gpu',
    '--password-store=basic',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
await passVault(page)
await app.evaluate(
  ({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setBounds({ x: 0, y: 0, ...size })
    win.focus()
  },
  { width, height },
)
/** Bấm phím như người dùng: đi qua hệ điều hành nên menu của app cũng nhận được. */
const key = async (combo) => {
  execFileSync('xdotool', ['key', '--clearmodifiers', combo])
  await sleep(250)
}
const type = async (text) => {
  execFileSync('xdotool', ['type', '--delay', '30', text])
  await sleep(250)
}
const shot = async (name) => {
  if (!shots) return
  await sleep(400)
  execFileSync('import', ['-window', 'root', join(shots, name)])
}

await page.evaluate(
  async ([homeUrl, theme]) => {
    const type = await window.api.createAccountType({ name: 'Cửa hàng', homeUrl, color: '#1877f2' })
    const types = await window.api.listAccountTypes()
    const typeId = type?.id ?? types.find((t) => t.name === 'Cửa hàng').id
    await window.api.createAccount({ typeId, nickname: 'Shop A' })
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
const urls = async () => (await tab()).pages.map((p) => p.url.replace(base, '/'))
const activeUrl = async () => (await tab()).url.replace(base, '/')
const loaded = () => waitFor(async () => !(await tab()).loading)
/** Trang web nào đang giữ con trỏ bàn phím; null là khung app. */
const focused = () =>
  app.evaluate(({ webContents }) => {
    const url = webContents.getFocusedWebContents()?.getURL() ?? 'none'
    return url.startsWith('http') ? new URL(url).pathname : 'app'
  })
const focusHome = () =>
  app.evaluate(({ webContents }, url) => {
    webContents
      .getAllWebContents()
      .find((wc) => wc.getURL() === url)
      .focus()
  }, base)
const open = async (path) => {
  await page.evaluate(([id, url]) => window.api.openPageFromInput(id, url), [id, base + path])
  await waitFor(async () => (await activeUrl()) === '/' + path)
  await loaded()
}
await waitFor(async () => (await tab())?.url === base)
await loaded()

// Ctrl+W ở trang chủ: trước đây tắt cả app.
await focusHome()
await key('ctrl+w')
check('Ctrl+W on the home page keeps the app and the browser', (await urls()).join() === '/')

await open('a')
await open('b')
await key('ctrl+Tab')
check('Ctrl+Tab goes round to the first tab', (await activeUrl()) === '/')
check('the shown page has the cursor', (await focused()) === '/', await focused())
await key('ctrl+Tab')
check('Ctrl+Tab again, from the page', (await activeUrl()) === '/a', await activeUrl())
await key('ctrl+shift+Tab')
await key('ctrl+shift+Tab')
check('Ctrl+Shift+Tab goes back round', (await activeUrl()) === '/b', await activeUrl())

await key('ctrl+w')
check('Ctrl+W closes the shown tab', (await urls()).join() === '/,/a', (await urls()).join())
check('the tab before it has the cursor', (await focused()) === '/a', await focused())
await key('ctrl+Tab')
await key('ctrl+shift+t')
await loaded()
check(
  'Ctrl+Shift+T brings the tab back',
  (await urls()).join() === '/,/a,/b' && (await activeUrl()) === '/b',
  (await urls()).join(),
)

await key('ctrl+t')
const address = page.locator('.address-input')
check('Ctrl+T opens a new tab', (await urls()).join() === '/,/a,/b,/', (await urls()).join())
check(
  'the address box has the cursor',
  await address.evaluate((el) => el === document.activeElement),
)
await type('127.0.0.1')
check('typing replaces the address', (await address.inputValue()) === '127.0.0.1')
await key('ctrl+w')
check('Ctrl+W from the address box closes the tab', (await urls()).join() === '/,/a,/b')

check('and the page has the cursor', (await focused()) === '/b', await focused())
check('not the address box', await address.evaluate((el) => !el.matches('.address-field :focus')))

// Ctrl+F
await shot('chua-mo.png')
await key('ctrl+f')
const bar = page.locator('.find-bar')
check('Ctrl+F opens the find bar', await bar.isVisible())
await type('giao')
const count = bar.locator('.find-count')
const counted = (text) => waitFor(async () => (await count.innerText()) === text)
check('it counts the matches', await counted('1/12'), await count.innerText())
await key('Return')
await key('Return')
check('Enter goes to the next ones', await counted('3/12'), await count.innerText())
await key('shift+Return')
check('Shift+Enter goes back', await counted('2/12'), await count.innerText())
await shot('tim-thay.png')
await key('ctrl+f')
await type('xyz')
check(
  'Ctrl+F again selects the text to replace it',
  (await bar.locator('input').inputValue()) === 'xyz',
)
await sleep(200)
check('no match is said in words', (await count.getAttribute('class')).includes('none'))
await shot('khong-thay.png')
await key('Escape')
check('Esc closes the bar', !(await bar.isVisible()))
check('the page has the cursor again', (await focused()) === '/b', await focused())
await key('ctrl+f')
await key('ctrl+Tab')
check('another tab has no find bar', !(await bar.isVisible()))

// Trang có ô tìm riêng được dùng Ctrl+F trước.
await open('sheet')
await key('ctrl+Tab')
await key('ctrl+shift+Tab')
check('on the page with its own search', (await focused()) === '/sheet', await focused())
await key('ctrl+f')
check('a page with its own Ctrl+F keeps it', !(await bar.isVisible()))
check('and got the key', await waitFor(async () => (await tab()).title === 'tìm riêng'))

// Đang mở hộp thoại, đang khóa: không đóng tab nào, không tắt app.
const before = (await urls()).join()
await page.keyboard.press('Control+k')
await page.locator('dialog.palette').waitFor()
for (const combo of ['ctrl+w', 'ctrl+t', 'ctrl+Tab', 'ctrl+f']) await key(combo)
check('nothing happens behind a dialog', (await urls()).join() === before)
await key('Escape')
await page.evaluate(() => window.api.lockVault())
await lockOverlayPage(app)
for (const combo of ['ctrl+w', 'ctrl+t', 'ctrl+shift+t', 'ctrl+f']) await key(combo)
check('the app survives Ctrl+W on the lock screen', app.windows().length > 0 && !page.isClosed())
await type(E2E_PIN)
await waitFor(
  async () => (await page.evaluate(() => window.api.getVaultStatus())).state === 'unlocked',
)
check('nothing happened while locked', (await urls()).join() === before, (await urls()).join())

await app.close()
wm.kill()
server.close()
const failed = results.filter((ok) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)

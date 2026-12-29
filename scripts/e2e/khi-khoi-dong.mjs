// Khi khởi động (docs/plans/khi-khoi-dong.md): tiếp tục như lần trước, màn chào, tài khoản chọn sẵn.
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/khi-khoi-dong.mjs
/* global window */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}
const settle = (ms = 600) => new Promise((r) => setTimeout(r, ms))
/** Lần tải của từng trang, để biết trang nào đã tải thật. */
let hits = []
const site = createServer((req, res) => {
  if (!req.url.includes('favicon')) hits.push(req.url)
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<title>Trang ${req.url}</title><h1>${req.url}</h1>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${site.address().port}`

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const newData = () => mkdtempSync(join(tmpdir(), 'tabby-khoi-dong-'))
const launch = async (data, { more = [], extraEnv = {}, unlock = true } = {}) => {
  hits = []
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: [
      repo,
      `--user-data-dir=${data}`,
      '--disable-gpu',
      '--password-store=basic',
      ...SANDBOX_ARGS,
      ...more,
    ],
    env: { ...env, ...extraEnv },
  })
  await app.firstWindow()
  let page
  for (let i = 0; i < 80 && !page; i++) {
    page = app.windows().find((w) => /index\.html/.test(w.url()))
    if (!page) await settle(100)
  }
  page.setDefaultTimeout(8000)
  if (unlock) await passVault(page)
  return { app, page }
}
const exited = (app) =>
  new Promise((done) => {
    const child = app.process()
    if (child.exitCode !== null || child.signalCode !== null) return done()
    child.once('exit', () => done())
  })
const quit = async (app) => {
  const gone = exited(app)
  void app.evaluate(({ app }) => app.quit()).catch(() => undefined)
  await gone
}
const until = async (test, ms = 12000) => {
  for (const end = Date.now() + ms; Date.now() < end; await settle(150))
    if (await test()) return true
  return false
}
/** Thanh bên: số thứ tự, tài khoản, các tab; và trình duyệt đang xem. */
const state = async (page) => {
  const { tabs, activeId } = await page.evaluate(() => window.api.listTabs())
  const browsers = tabs
    .map((t) => ({
      slot: t.slot,
      id: t.id,
      pages: t.pages.map((p) => p.url.replace(base, '')),
      active: t.pages.findIndex((p) => p.id === t.activePageId),
    }))
    .sort((a, b) => a.slot - b.slot)
  return { browsers, activeId }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

const data = newData()
let { app, page } = await launch(data)
const ids = await page.evaluate(async (base) => {
  const out = []
  for (const name of ['Facebook', 'Muse']) {
    const type = await window.api.createAccountType({ name, homeUrl: `${base}/${name}` })
    for (const nickname of ['Shop A', 'Cáo tuyết']) {
      const a = await window.api.createAccount({ typeId: type.id, nickname: `${nickname} ${name}` })
      out.push(a.id)
    }
  }
  return out
}, base)
const [a, b, c, d] = ids
await page.evaluate(
  async ([a, b, c, base]) => {
    for (const id of [a, b, c]) await window.api.openTab(id)
    await window.api.openPageFromInput(b, `${base}/phu-1`)
    await window.api.openPageFromInput(b, `${base}/phu-2`)
    await window.api.closeTab(a)
    await window.api.activateTab(b)
  },
  [a, b, c, base],
)
await until(async () => hits.includes('/phu-2'))
await settle(400)
const before = await state(page)
check(
  'two browsers, numbers 2 and 3',
  same(
    before.browsers.map((x) => x.slot),
    [2, 3],
  ),
)
await quit(app)

;({ app, page } = await launch(data))
check(
  'continue is the default',
  (await page.evaluate(() => window.api.getAppBehavior())).startupMode === 'continue',
)
await until(async () => hits.includes('/Muse'))
const after = await state(page)
check('same browsers, numbers, tabs and view', same(after, before), JSON.stringify([before, after]))
check(
  'loads the viewed tab and the other browser, not every tab',
  same([...new Set(hits)].sort(), ['/Muse', '/phu-2']),
  hits.join(),
)
check('the page is on screen', await page.locator('.page-strip, .toolbar').first().isVisible())

// Tắt đột ngột (mất điện): vẫn nhớ thay đổi trước đó hơn một giây.
await page.evaluate((id) => window.api.openTab(id), d)
await settle(2000)
const beforeKill = await state(page)
const killed = exited(app)
app.process().kill('SIGKILL')
await killed
;({ app, page } = await launch(data))
await settle(800)
check('survives a crash', same(await state(page), beforeKill), JSON.stringify(await state(page)))

// Cài đặt: chọn bằng chuột, thêm tài khoản chỉ bằng phím, Esc đóng danh sách mà không đóng hộp.
await page.getByRole('button', { name: 'Cài đặt' }).click()
const continueRadio = page.getByRole('radio', { name: 'Tiếp tục như lần trước' })
await continueRadio.scrollIntoViewIfNeeded()
const shot = async (name) => {
  if (shots) await page.locator('.settings-dialog').screenshot({ path: join(shots, `${name}.png`) })
}
const setHeight = (w, h) =>
  app.evaluate(
    ({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h),
    [w, h],
  )
if (shots) await setHeight(1280, 960)
await settle(500)
await page.getByRole('checkbox', { name: 'Hiện thông báo Windows' }).scrollIntoViewIfNeeded()
await shot('tiep-tuc')
await page.getByRole('radio', { name: 'Mở các tài khoản chọn sẵn' }).click()
await page.getByText('Chưa chọn tài khoản nào').waitFor()
await shot('chua-chon')
await page.getByRole('button', { name: 'Dùng các tài khoản đang mở' }).click()
const list = page.getByRole('list', { name: 'Tài khoản mở khi khởi động' })
await list.waitFor()
check('takes the open accounts', (await list.getByRole('listitem').count()) === 3)
for (const id of [b, d]) await list.getByRole('button', { name: new RegExp(`#${id} `) }).click()
await until(async () => (await list.getByRole('listitem').count()) === 1)
const add = page.getByRole('button', { name: 'Thêm tài khoản' })
await add.click()
await page.getByRole('combobox', { name: 'Tìm tài khoản' }).press('Escape')
await settle(200)
check('Esc closes only the list', await add.isVisible())
await add.click()
await page.locator('.picker-option').first().waitFor()
await settle(200)
await shot('them-tai-khoan')
await page.keyboard.type('Shop A Facebook')
await page.keyboard.press('Enter')
await until(async () => (await list.getByRole('listitem').count()) === 2)
await settle(300)
for (const theme of ['modern', 'light', 'dark']) {
  await page.evaluate((t) => window.api.setTheme(t), theme)
  await settle(300)
  await shot(`chon-san-${theme}`)
}
await setHeight(900, 600)
await settle(400)
await list.scrollIntoViewIfNeeded()
await shot('cua-so-nho')
await quit(app)

;({ app, page } = await launch(data))
await until(async () => hits.includes('/Facebook'))
const chosen = await state(page)
check(
  'opens the chosen accounts in order, at home',
  same(
    chosen.browsers.map((x) => [x.id, x.pages]),
    [
      [c, ['/Muse']],
      [a, ['/Facebook']],
    ],
  ),
  JSON.stringify(chosen),
)
check('and shows the first one', chosen.activeId === c)
await page.evaluate(() => window.api.setAppBehavior({ startupMode: 'welcome' }))
await quit(app)

;({ app, page } = await launch(data))
await settle(1500)
check('welcome: nothing opens', same(await state(page), { browsers: [], activeId: null }))
check(
  'welcome: the welcome screen shows',
  await page.locator('.intro-art-window').first().isVisible(),
)
await page.evaluate(() => window.api.setAppBehavior({ startupMode: 'continue' }))
await page.evaluate((id) => window.api.openTab(id), a)
await settle(500)
await quit(app)

// Windows tự mở: chạy ở khay, tài khoản vẫn được mở lại.
;({ app, page } = await launch(data, { more: ['--startup'] }))
check(
  'started by Windows: accounts come back in the tray',
  await until(async () => hits.includes('/Facebook')),
)
check(
  'without a window',
  !(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())),
)
await quit(app)

// Máy dùng PIN: tắt ở màn nhập PIN không làm mất phiên trước.
const withPin = { TABBY_E2E_FORCE_PIN: '1' }
const pinData = newData()
;({ app, page } = await launch(pinData, { extraEnv: withPin }))
const only = await page.evaluate(async (base) => {
  const type = await window.api.createAccountType({ name: 'Muse', homeUrl: `${base}/Muse` })
  const account = await window.api.createAccount({ typeId: type.id, nickname: 'A' })
  await window.api.openTab(account.id)
  return account.id
}, base)
await settle(500)
await quit(app)
;({ app, page } = await launch(pinData, { extraEnv: withPin, unlock: false }))
await page.locator('.lock-form').waitFor()
await settle(1500)
check('nothing loads before the PIN', hits.length === 0, hits.join())
await quit(app)
;({ app, page } = await launch(pinData, { extraEnv: withPin }))
await settle(800)
check('the session survives quitting at the PIN screen', (await state(page)).activeId === only)
await quit(app)

site.close()
console.log(failed === 0 ? 'ok' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

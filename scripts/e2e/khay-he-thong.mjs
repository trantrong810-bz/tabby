// Thu xuống khay khi bấm X, thoát hẳn, tự chạy cùng Windows (docs/plans/khay-he-thong.md). Icon ở khay và
// khóa Run của Windows không thử được trên Linux: phần đó có test ở src/main/tray.test.ts.
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/khay-he-thong.mjs
/* global window */
import { _electron as electron } from 'playwright-core'
import { spawn } from 'node:child_process'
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
const site = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end('<title>Tin nhắn</title><script>let n=0;setInterval(()=>n++,100)</script>')
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const home = `http://127.0.0.1:${site.address().port}/`

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const newData = () => mkdtempSync(join(tmpdir(), 'tabby-khay-'))
const args = (data, ...more) => [
  repo,
  `--user-data-dir=${data}`,
  '--disable-gpu',
  '--password-store=basic',
  ...SANDBOX_ARGS,
  ...more,
]
const launch = async (data, more = [], extraEnv = {}) => {
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: args(data, ...more),
    env: { ...env, ...extraEnv },
  })
  // Tài khoản "Luôn chạy" tự mở nên trang đầu tiên có thể là trang web, không phải giao diện app.
  await app.firstWindow()
  let page
  for (let i = 0; i < 80 && !page; i++) {
    page = app.windows().find((w) => /index\.html|^tabby|^app:/.test(w.url()))
    if (!page) await settle(100)
  }
  if (!page) throw new Error(`no app window: ${app.windows().map((w) => w.url())}`)
  page.setDefaultTimeout(8000)
  return { app, page }
}
const visible = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
const pressX = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
const exited = (app, ms = 8000) =>
  new Promise((done) => {
    const child = app.process()
    if (child.exitCode !== null) return done(true)
    child.once('exit', () => done(true))
    setTimeout(() => done(false), ms)
  })
const settle = (ms = 600) => new Promise((r) => setTimeout(r, ms))

const data = newData()
let { app, page } = await launch(data)
await passVault(page)
await settle(1500)
check('opens its window as usual', await visible(app))
const id = await page.evaluate(async (home) => {
  const type = await window.api.createAccountType({ name: 'Thử', homeUrl: home })
  const account = await window.api.createAccount({ typeId: type.id, nickname: 'A' })
  await window.api.openTab(account.id)
  return account.id
}, home)
await settle(1200)
const ticks = () =>
  app.evaluate(({ webContents }, home) => {
    const wc = webContents.getAllWebContents().find((c) => c.getURL() === home)
    return wc?.executeJavaScript('n') ?? -1
  }, home)

await pressX(app)
await settle()
check('X hides the window and keeps the app', !(await visible(app)))
const before = await ticks()
await settle(2500)
const after = await ticks()
check('accounts keep running in the tray', after > before, `${before} → ${after}`)
check(
  'the account stays open',
  (await page.evaluate(() => window.api.listTabs())).tabs.some((t) => t.id === id),
)

// Mở Tabby lần nữa (lối tắt) thì cửa sổ hiện lại.
const second = spawn(electronPath(repo), args(data), { env, stdio: 'ignore' })
await new Promise((r) => second.once('exit', r))
await settle()
check('starting Tabby again brings the window back', await visible(app))

// Cài đặt › Chung: hai ô, sửa là lưu.
await page.getByRole('button', { name: 'Cài đặt' }).click()
const tray = page.getByLabel('Bấm X thì thu xuống khay hệ thống')
await tray.waitFor()
await settle(300)
check('the tray choice is on by default', await tray.isChecked())
check(
  'starting with Windows is off here',
  await page.getByLabel('Tự chạy cùng Windows').isDisabled(),
)
if (shots) {
  await page.getByLabel('Tự chạy cùng Windows').scrollIntoViewIfNeeded()
  for (const theme of ['light', 'dark', 'modern']) {
    await page.evaluate((t) => window.api.setTheme(t), theme)
    await settle(400)
    await page.screenshot({ path: join(shots, `cai-dat-${theme}.png`) })
  }
}
await tray.click()
await settle(300)
await page.evaluate((id) => window.api.updateAccounts([id], { alwaysOn: true }), id)
await page.keyboard.press('Escape')
void pressX(app).catch(() => undefined)
check('with the choice off, X quits', await exited(app))

// Windows tự mở: không có cửa sổ; mở lần nữa thì hiện.
;({ app, page } = await launch(data, ['--startup']))
await page.waitForSelector('.sidebar-content')
await settle(1500)
check('started by Windows: no window', !(await visible(app)))
check('the always-on account runs by itself', (await ticks()) > 0)
const third = spawn(electronPath(repo), args(data), { env, stdio: 'ignore' })
await new Promise((r) => third.once('exit', r))
await settle()
check('and the window comes when asked', await visible(app))
await page.evaluate(() => window.api.setAppBehavior({ closeToTray: true }))
void app.evaluate(({ app }) => app.quit()).catch(() => undefined)
check('quitting from the menu really quits', await exited(app))

// Máy dùng PIN mà chưa đặt: phải hiện cửa sổ để đặt.
;({ app, page } = await launch(newData(), ['--startup'], { TABBY_E2E_FORCE_PIN: '1' }))
await page.locator('.lock-form').waitFor()
await settle(1000)
check('a PIN still to be set shows the window', await visible(app))
await passVault(page)
await settle()
await app.close()

site.close()
console.log(failed === 0 ? 'ok' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

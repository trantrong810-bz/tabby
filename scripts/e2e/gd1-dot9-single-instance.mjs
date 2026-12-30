/* global window */
// Rà soát cuối giai đoạn 1 (đợt 9): chỉ một app chạy trên một thư mục dữ liệu (mở lần hai thì thoát
// ngay, cửa sổ cũ được đưa lên); đóng cửa sổ chính khi bật thu xuống khay thì app còn sống, khi tắt thì
// popup đăng nhập cũng đóng, app thoát hẳn.
// Thư mục dữ liệu tạm, trang thử trên 127.0.0.1; không đăng nhập trang thật.
// Chạy: npm run build && node scripts/e2e/gd1-dot9-single-instance.mjs
import { _electron as electron } from 'playwright-core'
import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'
const repo = resolve(import.meta.dirname, '../..')
const exe = electronPath(repo)
const dir = mkdtempSync(join(tmpdir(), 'accmgr-r9-'))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
let bad = 0
const check = (n, ok, d = '') => {
  if (!ok) bad++
  console.log(ok ? 'PASS' : 'FAIL', n, d)
}
const site = createServer((q, r) => {
  r.setHeader('Content-Type', 'text/html')
  r.end('<title>t</title>ok ' + q.url)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const app = await electron.launch({
  executablePath: exe,
  args: [repo, `--user-data-dir=${dir}`],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
await page.waitForSelector('.sidebar-content')
await page.evaluate(async (port) => {
  const t = await window.api.createAccountType({
    name: 'T',
    homeUrl: `http://127.0.0.1:${port}/home`,
    color: null,
  })
  const a = await window.api.createAccount({ typeId: t.id, nickname: 'A', username: null })
  await window.api.openTab(a.id)
  return a.id
}, site.address().port)
await page.waitForTimeout(1500)
// Mở lần hai cùng thư mục dữ liệu: phải thoát ngay.
const t0 = Date.now()
const second = spawnSync(exe, [...SANDBOX_ARGS, repo, `--user-data-dir=${dir}`], {
  env,
  timeout: 20000,
})
check(
  'second instance exits',
  second.status === 0 && Date.now() - t0 < 20000,
  `status=${second.status} ${Date.now() - t0}ms`,
)
check(
  'still one main window',
  (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 1,
)
// Popup từ tab.
await app.evaluate(({ webContents }, port) => {
  const wc = webContents.getAllWebContents().find((w) => w.getURL().includes('/home'))
  return wc.executeJavaScript(
    `window.open('http://127.0.0.1:${port}/popup','_blank','width=400,height=400'); 1`,
    true,
  )
}, site.address().port)
await page.waitForTimeout(1500)
check(
  'popup opened',
  (await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)) === 2,
)
const proc = app.process()
const exited = new Promise((r) => proc.once('exit', () => r(true)))
const closeMain = () =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()
      .find((w) => w.webContents.getURL().endsWith('index.html'))
      .close(),
  )
const quitWithin = (ms) =>
  Promise.race([exited, new Promise((r) => setTimeout(() => r(false), ms))])
// Mặc định thu xuống khay: đóng cửa sổ chính chỉ ẩn nó, app còn sống.
await closeMain()
const quitEarly = await quitWithin(2000)
check(
  'with the tray on, closing the main window keeps the app running',
  !quitEarly &&
    (await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()
        .find((w) => w.webContents.getURL().endsWith('index.html'))
        ?.isVisible(),
    )) === false,
)
await page.evaluate(() => window.api.setAppBehavior({ closeToTray: false }))
void closeMain().catch(() => undefined)
check('closing the main window closes the popup and quits', (await quitWithin(10000)) === true)
site.close()
console.log(bad ? `${bad} FAILED` : 'ALL PASSED')
process.exit(bad ? 1 : 0)

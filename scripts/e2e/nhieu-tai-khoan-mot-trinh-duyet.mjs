// Nhiều tài khoản chung một trình duyệt (docs/plans/moi-tai-khoan-mot-tab.md): đăng nhập riêng từng tab, đổi
// tài khoản một tab, thanh bên, đóng, mở lại, tắt mở app.
//   npm run build && xvfb-run -a -s "-screen 0 2600x1800x24" node scripts/e2e/nhieu-tai-khoan-mot-trinh-duyet.mjs
// SHOTS=<thư mục>: chụp ảnh ở ba theme, hai cỡ cửa sổ, hai ngôn ngữ và kiểm tra bố cục.
/* global window, document */
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { startFakeSites } from './fake-sites.mjs'
import { SANDBOX_ARGS, electronPath, passVault, mainWindow } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = resolve(import.meta.dirname, '../..')
const shots = process.env.SHOTS
const scale = shots ? 2 : 1
if (shots) mkdirSync(shots, { recursive: true })
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}
const same = (name, got, want) =>
  check(name, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got))
const work = mkdtempSync(join(tmpdir(), 'tabby-nhieu-tk-'))
const site = await startFakeSites(work)
let app, page
const start = async () => {
  app = await electron.launch({
    executablePath: electronPath(repo),
    args: [
      repo,
      `--user-data-dir=${join(work, 'data')}`,
      '--disable-gpu',
      '--password-store=basic',
      `--force-device-scale-factor=${scale}`,
      ...site.args,
      ...SANDBOX_ARGS,
    ],
    env: site.env,
  })
  page = await mainWindow(app)
  page.setDefaultTimeout(8000)
  await passVault(page)
}
const call = (method, ...args) =>
  page.evaluate(([method, args]) => window.api[method](...args), [method, args])
const until = async (fn, ms = 9000) => {
  for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(100))
    if (await fn()) return true
  return false
}
const tabs = () => call('listTabs')
const tab = async (id) => (await tabs()).tabs.find((t) => t.id === id)
const activeIs = (id) => until(async () => (await tabs()).activeId === id)
/** Dải tab như người dùng thấy: "#ID tên trang", dấu * là tab đang xem. */
const strip = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.page-tab')].map((el) => {
      const owner = el.querySelector('.page-tab-owner')?.textContent ?? ''
      const title = el.querySelector('.page-tab-button').firstChild.textContent
      return `${owner} ${title}${el.classList.contains('active') ? ' *' : ''}`.trim()
    }),
  )
/** Thanh bên: số (trống nếu thụt vào) và tên. */
const rows = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.account-item')].map((el) => {
      const slot = el.querySelector('.row-slot [aria-hidden]')?.textContent ?? '-'
      return `${slot} ${el.querySelector('.account-label').textContent}`
    }),
  )
const pick = async (text) => {
  await page.locator('.toolbar .picker-button').first().click()
  await page.locator('.picker-option', { hasText: text }).click()
}
const menu = async (row, item) => {
  await row.click({ button: 'right' })
  await page.getByRole('menuitem', { name: item, exact: true }).click()
}
const row = (text) => page.locator('.account-item', { hasText: text })
/** Đăng nhập ở tab đang xem của tài khoản. */
const signIn = async (id, url, user) => {
  await call('navigateTab', id, `${url}?u=${user}`)
  await until(async () => (await tab(id)).title.endsWith(`: ${user}`))
}

await start()
const types = await call('listAccountTypes')
const fb = types.find((t) => t.name === 'Facebook')
const muse = types.find((t) => t.name === 'Muse')
const add = async (type, nickname) =>
  (await call('createAccount', { typeId: type.id, nickname })).id
const A = await add(fb, 'Shop A')
const B = await add(fb, 'Cáo tuyết')
const M = await add(muse, 'Video 1')
const D = await add(fb, 'Shop D')
await page.reload()
await page.locator('.sidebar-content').waitFor()

const FB = 'https://www.facebook.com/'
const FBT = 'www.facebook.com'
const MT = new URL(muse.homeUrl).host
await call('openTab', A)
await call('openTab', B)
await activeIs(B)
await signIn(A, FB, 'an')
await signIn(B, FB, 'binh')
same('every account still opens its own browser', await rows(), [
  '1 #1 (Shop A)',
  '2 #2 (Cáo tuyết)',
])
same('one account: the strip looks as before', await strip(), [`${FBT}: binh *`])

// 3A: chuột phải ở Quản lý tài khoản.
await page.getByRole('button', { name: 'Quản lý tài khoản', exact: true }).first().click()
await page.locator('.accounts-table td.col-id', { hasText: `#${M}` }).click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Mở trong trình duyệt đang xem' }).click()
await activeIs(M)
await until(async () => !(await tab(M)).loading)
same('an account joins the browser being viewed', await rows(), [
  '1 #1 (Shop A)',
  '2 #2 (Cáo tuyết)',
  '- #2 (Cáo tuyết)',
  '- #3 (Video 1)',
])
same('each tab names its account', await strip(), [`#2 ${FBT}: binh`, `#3 ${MT}: khách *`])

// Hai Facebook cạnh nhau, dời từ trình duyệt khác sang mà không tải lại.
const loads = site.loads.length
await menu(row('Shop A'), 'Mở trong trình duyệt đang xem')
await activeIs(A)
await until(async () => (await strip()).length === 3)
check('moving a browser over does not reload it', site.loads.length === loads)
same('two Facebook accounts side by side, each signed in', await strip(), [
  `#2 ${FBT}: binh`,
  `#3 ${MT}: khách`,
  `#1 ${FBT}: an *`,
])

// Nút +: tab "Trống" ở Google, phiên riêng, chưa thuộc ai (docs/plans/tab-moi-google.md).
await page.locator('.page-tab', { hasText: 'binh' }).click()
await activeIs(B)
await page.locator('.page-new').click()
await until(async () => (await tabs()).activeId < 0)
const NEW = (await tabs()).activeId
await until(async () => (await tab(NEW)).title !== '' && !(await tab(NEW)).loading)
const G = 'www.google.com: khách'
same('+ opens Google in a tab of no account', (await strip()).at(-1), `${G} *`)
same('in the browser being viewed', (await tab(NEW)).slot, (await tab(B)).slot)
check('the address box works there', await page.locator('.address-input').isEditable())
same(
  'the picker says Trống',
  await page.locator('.toolbar .picker-button').first().innerText(),
  'Trống',
)
check(
  'Google itself is not offered for saving',
  (await page.locator('.save-account').count()) === 0,
)
check('Ctrl+W closes an unused new tab', await call('runPageShortcut', NEW, 'closePage'))
await until(async () => (await strip()).length === 3)
check('Ctrl+T opens one too', await call('runPageShortcut', (await tabs()).activeId, 'newPage'))
await until(async () => (await tabs()).activeId < 0)

// Ô chọn chỉ đổi tab đang xem.
await pick('Shop D')
await activeIs(D)
await until(async () => !(await tab(D)).loading)
same('the picker changes only the viewed tab', await strip(), [
  `#2 ${FBT}: binh`,
  `#3 ${MT}: khách`,
  `#1 ${FBT}: an`,
  `#4 ${FBT}: khách *`,
])
await signIn(D, FB, 'dung')
await page.locator('.page-tab', { hasText: 'an' }).last().click()
await activeIs(A)
await call('reload', A)
await until(async () => !(await tab(A)).loading)
check('the new tab gave its place to the account', (await tabs()).tabs.length === 4)
same('signing in one tab leaves the others alone', (await strip()).slice(2), [
  `#1 ${FBT}: an *`,
  `#4 ${FBT}: dung`,
])
// 2A: tài khoản đang mở thì tới đúng tab.
await pick('Cáo tuyết')
await activeIs(B)
check('picking an open account only goes to it', (await strip()).length === 4)

const shot = async (name) => {
  if (!shots) return
  for (const lang of ['vi', 'en']) {
    if (lang === 'en') {
      await page.getByRole('button', { name: 'Cài đặt', exact: true }).click()
      await page.getByLabel('Ngôn ngữ').selectOption('en')
      await page.keyboard.press('Escape')
    }
    for (const [w, h] of [
      [1280, 720],
      [900, 600],
    ]) {
      await app.evaluate(
        ({ BrowserWindow }, [w, h]) => {
          const win = BrowserWindow.getAllWindows()[0]
          win.setPosition(0, 0)
          win.setContentSize(w, h)
        },
        [w, h],
      )
      for (const theme of ['modern', 'light', 'dark']) {
        await call('setTheme', theme)
        await page.mouse.move(640, 1)
        await page.waitForTimeout(600)
        const file = join(shots, `${name}-${lang}-${theme}-${w}.png`)
        const size = `${w * scale}x${h * scale}+0+0`
        execFileSync('import', ['-window', 'root', '-crop', size, '+repage', file])
        for (const problem of await checkLayout(page))
          check(`${name} ${lang} ${theme} ${w}`, false, problem)
      }
    }
  }
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByLabel('Language').selectOption('vi')
  await page.keyboard.press('Escape')
  await call('setTheme', 'modern')
}
await shot('1-thanh-ben')
// Đóng tab cuối của một tài khoản rồi mở lại bằng Ctrl+Shift+T.
await page.getByRole('button', { name: `Đóng tab ${MT}: khách` }).click()
await until(async () => !(await tab(M)) && (await strip()).length === 3)
same('closing the only tab of an account takes it out', (await strip()).length, 3)
check('reopens it for the same account', await call('runPageShortcut', B, 'reopenPage'))
await activeIs(M)
await until(async () => !(await tab(M)).loading)
same('at its old place', (await strip())[1], `#3 ${MT}: khách *`)

// Đi tới bằng dòng của trình duyệt: về tài khoản xem gần nhất.
await page.locator('.browsers-head .open-blank').click()
await page.getByRole('menuitem', { name: 'Facebook' }).click()
await until(async () => (await tabs()).activeId < 0)
await page.locator('.browser-item .nav-row').dblclick()
check('the browser row goes back to the account viewed last', await activeIs(M))
await until(async () => (await strip()).length === 4)

// Đặt tên trình duyệt: chuột phải hoặc F2; để trống thì về tên mặc định.
const nameBox = page.getByRole('textbox', { name: /^Tên trình duyệt số/ })
const rename = async (target, text, end) => {
  await menu(target, 'Đặt tên trình duyệt')
  await nameBox.fill(text)
  await page.keyboard.press(end)
  await nameBox.waitFor({ state: 'detached' })
  await page.waitForTimeout(200)
}
await rename(page.locator('.browser-item'), 'Bán hàng', 'Enter')
same('a browser takes the given name', (await rows())[1], '2 Bán hàng')
await rename(page.locator('.browser-item'), 'Khác', 'Escape')
same('Esc keeps the old name', (await rows())[1], '2 Bán hàng')
check(
  'and the keyboard stays on the row',
  await page.evaluate(() => document.activeElement.matches('.browser-item .nav-row')),
)
await shot('2-dat-ten')
if (shots) {
  await menu(page.locator('.browser-item'), 'Đặt tên trình duyệt')
  await page.waitForTimeout(300)
  execFileSync('import', [
    '-window',
    'root',
    '-crop',
    `${900 * scale}x${600 * scale}+0+0`,
    '+repage',
    join(shots, '3-dang-sua.png'),
  ])
  await page.keyboard.press('Escape')
}
const last = page.locator('.account-item').first()
await rename(last, 'Nháp', 'Enter')
same('a blank browser too', (await rows())[0], '1 Nháp (Trống)')
await last.locator('.nav-row').press('F2')
await nameBox.fill('')
await page.locator('.sidebar-header').click()
await nameBox.waitFor({ state: 'detached' })
await page.waitForTimeout(200)
same('empty goes back to the default name', (await rows())[0], '1 Trống')

// Tắt mở app: đúng khung, đúng thứ tự.
const before = [await rows(), await strip()]
await page.waitForTimeout(1300)
await app.close()
await start()
await activeIs(M)
await until(async () => (await rows()).length === before[0].length)
await until(
  async () => (await tabs()).tabs.every((t) => t.id < 0 || t.status !== 'unloaded'),
  15000,
)
await until(async () => (await tabs()).tabs.every((t) => !t.loading))
same('restart: same browsers', await rows(), before[0])
same('restart: same tabs in the same order, still signed in', await strip(), before[1])

// Đóng cả trình duyệt.
await menu(page.locator('.browser-item'), 'Đóng trình duyệt')
await until(async () => (await tabs()).tabs.length === 1)
same('closes every account of the browser', await rows(), ['1 Trống'])

await app.close()
site.close()
console.log(failed === 0 ? 'Đạt' : `${failed} lỗi`)
process.exit(failed === 0 ? 0 : 1)

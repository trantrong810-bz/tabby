// Trình duyệt riêng, đợt 2 (docs/plans/trinh-duyet-rieng-dot-2.md): chạy app thật với hai trang web cục bộ,
// kiểm tra trình duyệt "Trống", lưu tài khoản từ từng tab, chép cookie liên tục và giữ lại khi tắt app.
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/trinh-duyet-trong.mjs
/* global window, document */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault, mainWindow } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const userData = mkdtempSync(join(tmpdir(), 'tabby-trong-'))
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}

// /vao?u=x đặt cookie nhận dạng, /logout xóa; mọi trang in lại cookie nhận được vào tiêu đề.
const site = createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const user = url.searchParams.get('u')
  const seen = req.headers.cookie ?? ''
  if (user) res.setHeader('Set-Cookie', `uid=${user}; Max-Age=86400; Path=/`)
  if (url.pathname === '/logout') res.setHeader('Set-Cookie', 'uid=; Max-Age=0; Path=/')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>[${seen}]</title><h1>${url.pathname}</h1>`)
})
await new Promise((r) => site.listen(0, r))
const port = site.address().port
// Hai "trang web" khác tên miền, cùng một máy chủ.
const WORK = `http://127.0.0.1:${port}/`
const SHOP = `http://localhost:${port}/`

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
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
const tabs = () => page.evaluate(() => window.api.listTabs())
const until = async (fn, ms = 9000) => {
  const end = Date.now() + ms
  for (;;) {
    const value = await fn()
    if (value || Date.now() > end) return value
    await page.waitForTimeout(150)
  }
}
const blankTab = async () => (await tabs()).tabs.find((t) => t.id < 0)
/** Tài khoản mà trang thuộc về; null nếu chưa lưu. */
const savedOf = (tab, pageId) =>
  tab?.pageSaves[pageId]?.kind === 'account' ? tab.pageSaves[pageId].accountId : null
const go = async (id, url) => {
  await page.evaluate(([id, url]) => window.api.navigateTab(id, url), [id, url])
  await until(async () => {
    const tab = (await tabs()).tabs.find((t) => t.id === id)
    return tab && !tab.loading && tab.url === url
  })
}
const uidCookie = async (id) => {
  const list = await page.evaluate((id) => window.api.listCookies(id), id)
  return list.map((c) => `${c.domain} ${c.name}=${c.value}`).join('; ')
}
const labels = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.account-item')].map(
      (li) =>
        `${li.querySelector('.row-slot [aria-hidden]').textContent} ${li.querySelector('.account-label').textContent}`,
    ),
  )
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const partitions = () => readdirSync(join(userData, 'Partitions'))

await start()
await passVault(page)
const [work, shop] = await page.evaluate(
  async ([work, shop]) => {
    const api = window.api
    return [
      await api.createAccountType({ name: 'Công việc', homeUrl: work, identityCookie: 'uid' }),
      await api.createAccountType({ name: 'Bán hàng', homeUrl: shop }),
    ]
  },
  [WORK, SHOP],
)
await page.reload()
await page.waitForSelector('.open-blank')

const openEmpty = async () => {
  await page.getByRole('button', { name: 'Mở trình duyệt mới' }).click()
  await page.getByRole('menuitem', { name: 'Công việc' }).click()
}
await openEmpty()
await until(async () => (await blankTab())?.title === '[]')
const blankId = (await blankTab()).id
check('+ opens an empty browser at the home page', (await blankTab()).url === WORK)
check('its row says Trống with a number', same(await labels(), ['1 Trống']), String(await labels()))
await shot('trong')

await go(blankId, `${WORK}vao?u=an`)
const save = () => page.getByRole('button', { name: /^Lưu tài khoản/ })
await save().click()
await save().waitFor({ state: 'detached' })
const first = savedOf(await blankTab(), (await blankTab()).activePageId)
check(
  'the account picker follows the saved tab',
  (await page.locator('.toolbar .picker-id').first().innerText()) === `#${first}`,
)
const saved = (await page.evaluate(() => window.api.listAccounts())).find((a) => a.id === first)
check('saves the tab as an account of the matching type', saved?.typeId === work.id)
check('the browser stays empty', same(await labels(), ['1 Trống']))
check('the account got the sign-in', (await uidCookie(first)) === '127.0.0.1 uid=an')
await shot('da-luu')

// Tab phụ của trang khác: nút riêng, chỉ nhận cookie của trang đó.
await page.evaluate(
  ([id, url]) => window.api.openPageFromInput(id, url),
  [blankId, `${SHOP}vao?u=chi`],
)
await until(async () => (await blankTab()).pages.length === 2 && !(await blankTab()).loading)
check('another tab has its own button', await save().isVisible())
const [homePage, shopPage] = (await blankTab()).pages.map((p) => p.id)

// Đóng khi còn tab chưa lưu.
const closeRow = async () => {
  await page.locator('.account-row', { hasText: 'Trống' }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Đóng' }).click()
}
await closeRow()
const ask = page.getByRole('dialog', { name: 'Đóng khi chưa lưu tài khoản?' })
await ask.waitFor()
check('asks and names only the unsaved tab', (await ask.locator('li').count()) === 1)
await shot('hoi-dong')
await ask.getByRole('button', { name: 'Hủy' }).click()

await save().click()
await until(async () => savedOf(await blankTab(), shopPage) !== null)
const second = savedOf(await blankTab(), shopPage)
check(
  'second account only has its own site',
  Boolean(await until(async () => (await uidCookie(second)) === 'localhost uid=chi')),
)
check('first account did not get it', (await uidCookie(first)) === '127.0.0.1 uid=an')

// Cookie mới (loại không có cookie nhận dạng) tự sang tài khoản đã lưu.
await go(blankId, `${SHOP}vao?u=chi2`)
check(
  'later cookies keep reaching the account',
  Boolean(await until(async () => (await uidCookie(second)) === 'localhost uid=chi2')),
  await uidCookie(second),
)

// Mở tài khoản đã lưu: tới đúng tab.
await page.evaluate((id) => window.api.openTab(id), first)
await until(async () => (await blankTab()).activePageId === homePage)
check(
  'opening the saved account goes to its tab',
  (await blankTab()).activePageId === homePage && (await tabs()).tabs.length === 1,
)

// Đăng xuất rồi người khác đăng nhập.
await go(blankId, `${WORK}logout`)
await page.waitForTimeout(3600)
check('signing out does not sign the account out', (await uidCookie(first)) === '127.0.0.1 uid=an')
await go(blankId, `${WORK}vao?u=binh`)
check(
  'another person: the button comes back',
  Boolean(await until(async () => savedOf(await blankTab(), homePage) === null)),
)
check('and the account keeps its own sign-in', (await uidCookie(first)) === '127.0.0.1 uid=an')

// Tắt app rồi mở lại, ở lựa chọn "Mở màn chào" (tiếp tục như lần trước: khi-khoi-dong.mjs).
await page.evaluate(() => window.api.setAppBehavior({ startupMode: 'welcome' }))
await app.close()
await start()
await page.waitForSelector('.open-blank')
await until(async () => (await tabs()).tabs.length === 1)
const again = await blankTab()
check(
  'still there after a restart, not loaded',
  again?.status === 'unloaded',
  JSON.stringify(again),
)
check('with its tabs and saved accounts', savedOf(again, shopPage) === second)
await page.locator('.account-row', { hasText: 'Trống' }).dblclick()
await until(async () => (await blankTab()).status === 'active' && !(await blankTab()).loading)
await go(again.id, `${WORK}xem`)
check('and signed in', (await blankTab()).title === '[uid=binh]', (await blankTab()).title)

// Chọn tài khoản đã lưu ngay trong trình duyệt này: tới đúng tab đã lưu, không đóng gì.
// Đóng "Trống" rồi mở tài khoản: đăng nhập mới nhất đã theo sang.
await page.getByRole('button', { name: 'Chọn tài khoản cho tab này' }).click()
await shot('o-chon')
await page.locator('.picker-option', { hasText: `#${second}` }).click()
check(
  'picking its saved account goes to that tab',
  Boolean(await until(async () => (await blankTab())?.activePageId === shopPage)),
)
await closeRow()
await page.getByRole('button', { name: 'Đóng, không lưu' }).click()
await until(async () => (await tabs()).tabs.length === 0)
await page.evaluate((id) => window.api.openTab(id), second)
await until(async () => (await tabs()).tabs.some((t) => t.id === second && !t.loading))
const now = (await tabs()).tabs
check('the account opens by itself, at the free number', now.length === 1 && now[0].slot === 1)
check('signed in with the latest cookies', now[0].title === '[uid=chi2]', now[0].title)
const uids = (await page.evaluate(() => window.api.listAccounts())).map((a) => `acc-${a.uid}`)
check(
  'data of the empty browser is gone',
  Boolean(await until(() => partitions().every((name) => uids.includes(name)))),
  String(partitions()),
)

// Trang không thuộc loại nào: hỏi loại, tạo loại mới.
await page.evaluate((id) => window.api.removeAccountType(id), shop.id)
await page.reload()
await page.waitForSelector('.open-blank')
await openEmpty()
await until(async () => (await blankTab())?.loading === false)
await go((await blankTab()).id, `${SHOP}vao?u=dung`)
await save().click()
const typeDialog = page.getByRole('dialog', { name: 'Lưu thành tài khoản của loại nào?' })
await typeDialog.waitFor()
await shot('hoi-loai')
await typeDialog.getByRole('button', { name: /^Lưu tài khoản/ }).click()
await page.locator('.save-account').waitFor({ state: 'detached' })
const types = await page.evaluate(() => window.api.listAccountTypes())
check(
  'makes a type for a new site',
  types.some((t) => t.name === 'localhost' && t.homeUrl === SHOP),
)
await closeRow()
await until(async () => (await tabs()).tabs.length === 0)
check('closes at once when all is saved', (await tabs()).tabs.length === 0)

await app.close()
site.close()
console.log(failed === 0 ? 'OK' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

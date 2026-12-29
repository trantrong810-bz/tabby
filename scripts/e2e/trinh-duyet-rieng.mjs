// Trình duyệt riêng, đợt 1 (docs/plans/trinh-duyet-rieng.md): chạy app thật với một trang web cục bộ,
// kiểm tra số thứ tự ở thanh bên, đổi tài khoản mà không lẫn hay mất cookie, cookie xuống đĩa khi tab còn
// mở và cột Cookie tự cập nhật.
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/trinh-duyet-rieng.mjs
/* global window, document */
import { _electron as electron } from 'playwright-core'
import { existsSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const userData = mkdtempSync(join(tmpdir(), 'tabby-rieng-'))
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}

// /login?u=x đặt cookie; mọi trang in lại cookie nhận được vào tiêu đề.
const site = createServer((req, res) => {
  const url = new URL(req.url, 'http://x')
  const user = url.searchParams.get('u')
  if (user) res.setHeader('Set-Cookie', `login=${user}; Max-Age=86400; Path=/`)
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>[${req.headers.cookie ?? ''}]</title><h1>${url.pathname}</h1>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const home = `http://127.0.0.1:${site.address().port}/`

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${userData}`, '--disable-gpu', ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
const accounts = await page.evaluate(async (home) => {
  const api = window.api
  const [work, shop] = [
    await api.createAccountType({ name: 'Công việc', homeUrl: home, color: null }),
    await api.createAccountType({ name: 'Bán hàng', homeUrl: `${home}shop`, color: null }),
  ]
  const make = (typeId, label) => api.createAccount({ typeId, nickname: label, username: null })
  const out = {}
  for (const label of ['A', 'B', 'C']) out[label] = await make(work.id, label)
  out.S = await make(shop.id, 'S')
  return out
}, home)
await page.reload()
await page.waitForSelector('.open-blank')

const rows = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.account-item')].map(
      (li) =>
        `${li.querySelector('.row-slot [aria-hidden]').textContent} ${li.querySelector('.account-label').textContent}`,
    ),
  )
const tabs = () => page.evaluate(() => window.api.listTabs())
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  for (;;) {
    const value = await fn()
    if (value || Date.now() > end) return value
    await page.waitForTimeout(150)
  }
}
const titleOf = async (id, want) => {
  let title
  await until(async () => {
    const tab = (await tabs()).tabs.find((t) => t.id === id)
    title = tab && !tab.loading ? tab.title : undefined
    return title === want
  })
  return title
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const name = (label) => `#${accounts[label].id} (${label})`
const picker = page.locator('.picker:not(.proxy-picker) .picker-button')
const pick = async (label) => {
  await picker.click()
  await page.locator(`.picker-option[title="${name(label)}"]`).click()
}

check('no closed account in the sidebar', same(await rows(), []))
await page.getByRole('button', { name: 'Quản lý tài khoản', exact: true }).first().click()
await page
  .locator('.accounts-table td.col-id', { hasText: `#${accounts.A.id}` })
  .click({ button: 'right' })
await page.getByRole('menuitem', { name: 'Đi tới' }).click()
await until(async () => (await tabs()).activeId === accounts.A.id)
await page.evaluate((id) => window.api.openTabInBackground(id), accounts.B.id)
await page.evaluate((id) => window.api.openTabInBackground(id), accounts.S.id)
await until(async () => (await tabs()).tabs.length === 3)
check(
  'open accounts are numbered across types',
  same(await rows(), [`1 ${name('A')}`, `2 ${name('B')}`, `3 ${name('S')}`]),
  JSON.stringify(await rows()),
)
await page.evaluate((id) => window.api.closeTab(id), accounts.B.id)
await until(async () => (await tabs()).tabs.length === 2)

// Đăng nhập A ở tab phụ, để tab còn mở rồi xem file cookie trên đĩa.
await page.evaluate(
  ([id, url]) => window.api.openPageFromInput(id, url),
  [accounts.A.id, `${home}login?u=an`],
)
// Windows để trong thư mục con Network, Linux thì không.
const partition = join(userData, 'Partitions', `acc-${accounts.A.uid}`)
const cookieFile = () =>
  [join(partition, 'Network', 'Cookies'), join(partition, 'Cookies')].find(existsSync)
const onDisk = () => {
  try {
    const db = new DatabaseSync(cookieFile(), { readOnly: true })
    const n = db.prepare("SELECT count(*) AS n FROM cookies WHERE name = 'login'").get().n
    db.close()
    return Number(n)
  } catch {
    // Chưa có file hoặc Chromium đang giữ khóa ghi.
    return 0
  }
}
const started = Date.now()
check(
  'cookie reaches the disk while the tab stays open',
  Boolean(await until(() => onDisk() === 1, 9000)),
)
console.log(`  (${((Date.now() - started) / 1000).toFixed(1)} s)`)

await picker.click()
check('list shows every type', (await page.locator('.picker-group').count()) >= 2)
await page.keyboard.press('Escape')
await pick('S')
await page.waitForTimeout(400)
check('open elsewhere: just goes there', (await tabs()).activeId === accounts.S.id)
await page.locator('.account-row', { hasText: name('A') }).dblclick()
await until(async () => (await tabs()).activeId === accounts.A.id)

await pick('C')
check('new account does not get the old cookie', (await titleOf(accounts.C.id, '[]')) === '[]')
// Chỉ tab đang xem đổi tài khoản: A còn trang chủ, C ở ngay sau, cùng trình duyệt số 1.
const afterSwitch = await tabs()
const pagesOf = (key) => afterSwitch.tabs.find((t) => t.id === accounts[key].id)
check(
  'only the viewed tab changed, in the same browser',
  pagesOf('C').pages.length === 1 && pagesOf('C').slot === 1 && pagesOf('A').pages.length === 1,
)
await page.evaluate((id) => window.api.closeTab(id), accounts.A.id)
await until(async () => (await tabs()).activeId === accounts.C.id)
await pick('A')
check(
  'old account is still signed in',
  (await titleOf(accounts.A.id, '[login=an]')) === '[login=an]',
)

// Khác loại: dòng giữ số. B lấy lại số trống nhỏ nhất.
await page.evaluate((id) => window.api.closeTab(id), accounts.S.id)
await pick('S')
await until(async () => (await tabs()).activeId === accounts.S.id)
await page.evaluate((id) => window.api.openTabInBackground(id), accounts.B.id)
await until(async () => (await tabs()).tabs.length === 2)
check(
  'switching type keeps the row number; free number is reused',
  same(await rows(), [`1 ${name('S')}`, `2 ${name('B')}`]),
  JSON.stringify(await rows()),
)

// Chuột phải: đúng các mục đã chốt; "Tới quản lý tài khoản" chọn sẵn tài khoản đó.
await page.locator('.account-item', { hasText: name('B') }).click({ button: 'right' })
check(
  'row menu has the agreed items',
  same(await page.getByRole('menuitem').allInnerTexts(), [
    'Tới quản lý tài khoản',
    'Đi tới',
    'Mở trong trình duyệt đang xem',
    'Đặt tên trình duyệt',
    'Đóng',
    'Bật luôn chạy',
  ]),
)
await page.getByRole('menuitem', { name: 'Tới quản lý tài khoản' }).click()
await page.locator('.accounts-table tr.selected').waitFor()
check(
  'the account is selected in the manager',
  same(await page.locator('.accounts-table tr.selected .col-id').allInnerTexts(), [
    `#${accounts.B.id}`,
  ]),
  String(await page.locator('.accounts-table tr.selected .col-id').allInnerTexts()),
)
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await page.locator('.accounts-table').waitFor({ state: 'detached' })

// Hộp Loại tài khoản: đưa lên, xóa rồi hoàn tác ngay trong hộp.
await page.getByRole('button', { name: 'Quản lý tài khoản', exact: true }).first().click()
await page.getByRole('button', { name: 'Loại tài khoản', exact: true }).click()
const typeNames = () => page.locator('.type-manager-name').allInnerTexts()
const typeAction = async (type, action) => {
  await page.getByRole('button', { name: `Thao tác với ${type}` }).click()
  await page.getByRole('menuitem', { name: action }).click()
}
await typeAction('Bán hàng', 'Đưa lên')
check(
  'a type moves up',
  Boolean(await until(async () => (await typeNames()).slice(-2)[0] === 'Bán hàng')),
  String(await typeNames()),
)
await typeAction('Công việc', 'Xóa')
await until(async () => !(await typeNames()).includes('Công việc'))
await page.locator('dialog .undo-bar-action').click()
check(
  'a deleted type comes back from the undo bar in the dialog',
  Boolean(await until(async () => (await typeNames()).includes('Công việc'))),
)
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await page.evaluate((id) => window.api.openTabInBackground(id), accounts.B.id)

// Cột Cookie tự đổi khi bảng đang mở.
await page.getByRole('button', { name: 'Quản lý tài khoản', exact: true }).first().click()
const row = page.locator('.accounts-table tbody tr', { hasText: `#${accounts.B.id}` })
await row.waitFor()
const count = () =>
  page.evaluate(
    async ([t, id]) => (await window.api.getCookieCounts(t))[id],
    [accounts.B.typeId, accounts.B.id],
  )
const cell = async () => (await row.locator('.col-cookies').innerText()).trim()
const before = await cell()
await page.evaluate(
  ([id, url]) => window.api.openPageFromInput(id, url),
  [accounts.B.id, `${home}login?u=binh`],
)
await until(async () => (await cell()) !== before)
check(
  'cookie column updates by itself',
  (await cell()).startsWith('1') && (await count()) === 1,
  `${before} → ${await cell()}`,
)

await app.close()
site.close()
console.log(failed === 0 ? 'OK' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

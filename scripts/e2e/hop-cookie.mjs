// Hộp Cookie trên app thật (docs/plans/hop-cookie-chon-dong.md): bộ lọc, chọn chỉ bằng bàn phím, menu
// chuột phải, xóa và hoàn tác, xuất, nút sao chép ở bảng tài khoản, cookie của dòng sắp nhập. Cookie giả.
//
// Cách chạy (Linux):
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/hop-cookie.mjs
// Có SHOTS=<thư mục> thì chụp ảnh; lỗi bố cục luôn được kiểm.
// Tùy chọn: LANG_UI=en, SIZES=1280x860,900x600. Có bước hỏng hay lỗi bố cục thì thoát mã 1.
/* global window, document */
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = resolve(process.env.REPO ?? resolve(import.meta.dirname, '../..'))
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const capture = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
const SIZES = (process.env.SIZES ?? '1280x860,900x600')
  .split(',')
  .map((s) => s.split('x').map(Number))
const I18N = {
  vi: JSON.parse(
    readFileSync(
      join(resolve(import.meta.dirname, '../..'), 'src/renderer/src/i18n/vi.json'),
      'utf8',
    ),
  ),
  en: JSON.parse(
    readFileSync(
      join(resolve(import.meta.dirname, '../..'), 'src/renderer/src/i18n/en.json'),
      'utf8',
    ),
  ),
}
let lang = 'vi'
const T = (key, vars = {}) => {
  const raw = key.split('.').reduce((o, p) => o?.[p], I18N[lang]) ?? ''
  return raw.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k]))
}

const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(resolve(import.meta.dirname, '../..')),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-cookie-'))}`,
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
const report = []
let failed = 0
const wait = (ms = 400) => page.waitForTimeout(ms)
const btn = (name) => page.getByRole('button', { name, exact: true })

async function setSize(w, h) {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setPosition(0, 0)
      win.setContentSize(w, h)
    },
    [w, h],
  )
  await wait(450)
}

async function shot(name) {
  for (const [w, h] of SIZES) {
    await setSize(w, h)
    await capture(`${name}-${lang}-${w}`)
    const problems = await checkLayout(page)
    report.push({ step: name, lang, width: w, problems })
    for (const p of problems) console.log(`  ✗ ${name} ${lang} ${w}: ${p}`)
  }
  await setSize(...SIZES[0])
  console.log('shot', name, lang)
}

async function step(name, fn) {
  try {
    await fn()
  } catch (e) {
    failed++
    console.log(`✗ ${name}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`)
    await capture(`loi-${name.replace(/\W+/g, '-')}`)
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape').catch(() => {})
  }
}

await setSize(...SIZES[0])
await wait(1500)
for (const n of ['Bắt đầu', 'Đóng', 'Get started', 'Close']) {
  const b = btn(n)
  if (await b.count()) {
    await b
      .first()
      .click()
      .catch(() => {})
    break
  }
}
await passVault(page)
if (process.env.LANG_UI === 'en') {
  await btn(T('activity.settings')).click()
  await wait(300)
  await page.selectOption('#language-select', 'en')
  await wait(400)
  lang = 'en'
  await page.keyboard.press('Escape')
}

// Trang thử của tab, và cookie giả của nhiều trang.
const server = createServer((_req, res) => {
  res.setHeader('Set-Cookie', ['trang=1; Path=/', 'xem=2; Path=/; Max-Age=86400'])
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end('<title>Trang thử</title><h1>Trang thử</h1>')
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const url = `http://127.0.0.1:${server.address().port}/`
const accountId = await page.evaluate(async (url) => {
  const api = window.api
  const type = await api.createAccountType({ name: 'Trang thử', homeUrl: url })
  const { id } = await api.createAccount({
    typeId: type.id,
    nickname: 'Lan',
    username: 'lan@example.com',
    tags: [],
  })
  const base = { hostOnly: false, path: '/', secure: true, httpOnly: true, sameSite: 'lax' }
  const expirationDate = Math.floor(Date.now() / 1000) + 90 * 86400
  for (let i = 1; i <= 30; i++)
    await api.saveCookie(
      id,
      {
        ...base,
        name: `fb_${String(i).padStart(2, '0')}`,
        value: `gia-tri-${i}-0123456789abcdef0123456789abcdef`.slice(0, 12 + i),
        domain: '.facebook.com',
        ...(i % 4 === 0 ? { session: true } : { session: false, expirationDate }),
      },
      null,
    )
  await api.saveCookie(
    id,
    { ...base, name: 'NID', value: 'g', domain: '.google.com', session: true },
    null,
  )
  return id
}, url)
await page.reload()
await page.waitForSelector('.sidebar-content')
await wait(800)

const list = () => page.locator('dialog[open]').first()
const grid = () => page.getByRole('grid', { name: T('cookies.tableLabel') })
const names = () => page.locator('.cookie-name-text').allTextContents()
const selected = () =>
  page.locator('.cookie-table tr[aria-selected="true"] .cookie-name-text').allTextContents()
const press = async (...keys) => {
  for (const key of keys) await page.keyboard.press(key)
  await wait(150)
}
const stored = () => page.evaluate((id) => window.api.listCookies(id), accountId)

await step('hộp ở tab: trang đang xem chọn sẵn', async () => {
  await page.evaluate((id) => window.api.openTab(id), accountId)
  await wait(1200)
  await btn(T('cookies.button')).click()
  await grid().waitFor()
  assert.deepEqual((await names()).sort(), ['trang', 'xem'])
  await shot('01-tab')
  await btn(T('cookies.filterMenu')).click()
  await wait(200)
  await shot('02-bo-loc')
  await press('Escape')
  assert.equal(await page.locator('.filter-panel').count(), 0)
  assert.ok(await grid().isVisible(), 'Esc chỉ đóng bảng lọc')
  await list().locator('.chips-clear').click()
  await wait(200)
  assert.equal((await names()).length, 33)
})

await step('chỉ dùng bàn phím', async () => {
  await btn(T('cookies.name')).click()
  await wait(100)
  await grid().focus()
  await press('Home')
  assert.deepEqual(await selected(), ['fb_01'])
  await press('Control+ArrowDown', 'Control+ArrowDown', 'Space')
  assert.deepEqual(await selected(), ['fb_01', 'fb_03'])
  await press('Control+ArrowDown', 'Control+ArrowDown')
  await shot('03-ban-phim')
  await press('Control+Home', 'Space')
  assert.deepEqual(await selected(), ['fb_03'], 'Space bỏ chọn')
  await press('End')
  assert.deepEqual(await selected(), ['xem'])
  const seen = await page.evaluate(() => {
    const row = document.querySelector('.cookie-table tr.cursor').getBoundingClientRect()
    const box = document.querySelector('.cookie-table-wrap').getBoundingClientRect()
    return row.top >= box.top && row.bottom <= box.bottom + 1
  })
  assert.ok(seen, 'hàng đang đứng phải nằm trong khung nhìn')
  await press('Home', 'Shift+ArrowDown', 'Shift+ArrowDown')
  assert.equal((await selected()).length, 3)
  await press('Shift+F10')
  assert.equal(await page.getByRole('menu').count(), 1)
  await shot('04-menu-nhieu')
  await press('Escape')
  assert.equal((await selected()).length, 3, 'Esc ở menu giữ phần đã chọn')
  await press('Escape')
  assert.equal((await selected()).length, 0, 'Esc bỏ chọn trước')
  assert.ok(await grid().isVisible(), 'hộp vẫn mở')
})

await step('chuột phải một hàng, nhấp đúp mở form', async () => {
  await page.getByText('fb_02', { exact: true }).click({ button: 'right' })
  await wait(150)
  await shot('05-menu-mot')
  await press('Escape')
  await page.getByText('fb_02', { exact: true }).dblclick()
  await wait(300)
  await shot('06-sua')
  await press('Escape')
  assert.ok(await grid().isVisible(), 'Esc chỉ đóng form')
  assert.equal(await page.locator('dialog[open]').count(), 1)
})

await step('xóa và hoàn tác', async () => {
  const before = (await stored()).length
  await page.getByText('fb_01', { exact: true }).click()
  await press('Shift+ArrowDown', 'Shift+ArrowDown', 'Delete')
  await wait(400)
  assert.equal((await stored()).length, before - 3)
  await shot('07-xoa-xong')
  await btn(T('undo.action')).click()
  await wait(400)
  assert.equal((await stored()).length, before)
  assert.ok((await names()).includes('fb_01'))
})

await step('xuất: chép các hàng đang chọn', async () => {
  await page.getByText('fb_05', { exact: true }).click()
  await press('Shift+ArrowDown')
  await btn(T('cookies.exportCount_other', { count: 2 })).click()
  await wait(150)
  await shot('08-xuat')
  await page.getByRole('menuitem', { name: T('cookies.copyJson') }).click()
  await wait(300)
  const text = await app.evaluate(({ clipboard }) => clipboard.readText())
  assert.deepEqual(
    JSON.parse(text)
      .map((c) => c.name)
      .sort(),
    ['fb_05', 'fb_06'],
  )
  await shot('09-da-chep')
  await btn(T('cookies.import')).click()
  await wait(200)
  await shot('10-nhap')
  await press('Escape')
  await page.getByRole('searchbox', { name: T('cookies.search') }).fill('zzz')
  await wait(200)
  await shot('11-khong-khop')
  await page.getByRole('searchbox', { name: T('cookies.search') }).fill('')
  await list()
    .getByRole('button', { name: T('cookies.close') })
    .last()
    .click()
  await wait(200)
  assert.equal(await page.locator('dialog[open]').count(), 0)
})

await step('nút sao chép ở bảng tài khoản', async () => {
  await btn(T('activity.accounts')).click()
  await wait(800)
  await page
    .getByRole('button', {
      name: new RegExp(T('accounts.copyCookies', { name: '.*Lan' }).replace('(', '\\(')),
    })
    .first()
    .click()
  await wait(200)
  assert.equal(await page.getByRole('menuitem').count(), 5)
  await shot('12-nut-chep-bang-tai-khoan')
  await press('Escape')
})

const good = { domain: '.facebook.com', path: '/', secure: true, httpOnly: false, session: true }
const json = JSON.stringify([
  { ...good, name: 'c_user', value: '1001' },
  { ...good, name: 'ten sai', value: '1' },
  { ...good, name: 'xs', value: '2', path: 'sai' },
]).replace(/"/g, '""')
await step('dòng sắp nhập: xóa cookie sai thì dòng hợp lệ', async () => {
  await btn(T('accounts.importExport')).click()
  await page.getByRole('menuitem', { name: T('accountImport.button') }).click()
  await wait(300)
  await page
    .getByLabel(T('accountImport.pasteLabel'))
    .fill(
      `Stt,Tên gợi nhớ,Loại,Tên đăng nhập,Mật khẩu,Ghi chú,Cookies\n5,Hoa,Facebook,hoa@example.com,pw,,"${json}"`,
    )
  await btn(T('accountImport.check')).click()
  await page.locator('.account-import-table').waitFor()
  await btn(T('accountImport.viewCookies', { stt: '5' })).click()
  await grid().waitFor()
  await shot('13-dong-nhap')
  await btn(T('cookies.filterMenu')).click()
  await page.getByRole('button', { name: `${T('cookies.validityBad')} 2`, exact: true }).click()
  await wait(200)
  await shot('14-dong-nhap-loc-loi')
  await press('Escape')
  await grid().focus()
  await press('Control+a', 'Delete')
  await wait(400)
  await shot('15-dong-nhap-xoa-xong')
  await page
    .locator('dialog[open]')
    .last()
    .getByRole('button', { name: T('cookies.close') })
    .last()
    .click()
  await wait(200)
  const row = await page.locator('.account-import-table tbody tr').first().innerText()
  assert.ok(!row.includes(T('accountImport.filter.error')), row)
  await shot('16-dong-da-hop-le')
})

server.close()
await app.close()
const bad = report.filter((r) => r.problems.length > 0).length
console.log(`${report.length} ảnh, ${bad} ảnh có lỗi bố cục, ${failed} bước hỏng`)
process.exit(bad + failed > 0 ? 1 : 0)

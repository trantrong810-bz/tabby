/* global window, document */
// Chuông thông báo trên app thật: việc AI làm (client MCP thật) và việc của người dùng, số đỏ, bảng thả xuống,
// bấm dòng để đi tới tài khoản / proxy / Thùng rác, màn Xem tất cả, Xem lịch sử, cột Ngày thêm và Sửa lần cuối.
// Chạy: npm run build &&
//   xvfb-run -a -s "-screen 0 2700x1900x24" node scripts/e2e/chuong-thong-bao.mjs [thư mục ảnh]
// LANG_UI=en: giao diện tiếng Anh. THEME=light|dark|modern. BEFORE=1: bản cũ (TABBY_REPO), chỉ chụp ảnh trước.
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdirSync, mkdtempSync, readdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const out = process.argv[2] ?? join(tmpdir(), 'chuong-thong-bao')
const before = process.env.BEFORE === '1'
const en = process.env.LANG_UI === 'en'
const L = en
  ? {
      bell: /Notifications/,
      seeAll: 'See all notifications',
      history: 'View history',
      unread: 'Unread',
      all: 'All',
    }
  : {
      bell: /Thông báo/,
      seeAll: 'Xem tất cả thông báo',
      history: 'Xem lịch sử',
      unread: 'Chưa đọc',
      all: 'Tất cả',
    }
mkdirSync(out, { recursive: true })
const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const SECRETS = ['MatKhauBiMat123', 'GiaTriCookieBiMat', 'MatKhauProxyBiMat', 'NguoiDungProxy']

const userData = mkdtempSync(join(tmpdir(), 'tabby-chuong-'))
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${userData}`,
    '--force-device-scale-factor=2',
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
if (en) await page.evaluate(() => localStorage.setItem('tabby.language', 'en'))
const { ids, types } = await page.evaluate(async () => {
  const api = window.api
  const types = []
  for (const [name, icon, color] of [
    ['Facebook ', 'store', '#1677e0'],
    ['Gmail ', 'mail', '#d98200'],
  ]) {
    const t = await api.createAccountType({ name, homeUrl: 'http://127.0.0.1:9/', color })
    await api.setAccountTypeIcon(t.id, 'lucide:' + icon)
    await api.setAccountTypeIconBg(t.id, color)
    types.push(t.id)
  }
  const ids = []
  for (const [t, nickname] of [
    [0, 'Shop quần áo'],
    [0, 'Shop giày'],
    [1, 'Hòm thư chính'],
    [1, 'Chăm sóc khách'],
  ])
    ids.push(
      (
        await api.createAccount({
          typeId: types[t],
          nickname,
          username: `ban${ids.length + 1}@example.com`,
        })
      ).id,
    )
  return { ids, types }
})
await page.reload()
await page.waitForSelector('.sidebar-content')
if (process.env.THEME) await page.evaluate((theme) => window.api.setTheme(theme), process.env.THEME)
const resize = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
    [w, h],
  )
  await sleep(500)
}
await resize(1280, 860)
await page.evaluate((x) => window.api.openTab(x), ids[0])
await sleep(800)
const shot = async (name) => {
  await sleep(300)
  await page.screenshot({ path: join(out, `${name}.png`) })
  const problems = await checkLayout(page)
  if (!before) check(`bố cục ${name}`, problems.length === 0, problems.join('; '))
}
if (before) {
  await shot('truoc-1280')
  await page.locator('.activity-button').first().click()
  await shot('truoc-quan-ly-1280')
  await app.close()
  process.exit(0)
}

const bell = page.locator('.activity-bar .activity-button[aria-haspopup="dialog"]')
const badge = bell.locator('.activity-badge')
const panel = page.locator('.noti-panel')
const rows = panel.locator('.noti-row')
const unseen = async () => ((await badge.count()) ? (await badge.innerText()).trim() : '')
check('việc của người dùng không hiện số đỏ', (await unseen()) === '', await unseen())

// Sửa trong 10 giây đầu là một phần của việc thêm tài khoản nên không ghi riêng: chờ qua lúc đó.
await sleep(10_500)

// Người dùng: proxy, mật khẩu, cookie.
const proxyId = await page.evaluate(
  async ([id, pass, cookie, proxyPass, proxyUser]) => {
    await window.api.setAccountSecrets(id, { password: pass })
    await window.api.importCookiesText(
      id,
      JSON.stringify([{ name: 'sid', value: cookie, domain: 'example.com', path: '/' }]),
    )
    const p = await window.api.createProxy({
      name: 'HN-02',
      protocol: 'http',
      host: '127.0.0.1',
      port: 9,
      username: proxyUser,
      password: proxyPass,
    })
    return p.id
  },
  [ids[0], SECRETS[0], SECRETS[1], SECRETS[2], SECRETS[3]],
)

// AI: qua client MCP thật.
await page.evaluate(() => window.api.setMcpEnabled(true))
const status = await page.evaluate(() => window.api.getMcpStatus())
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args })
  const text = r.content[0]?.text ?? ''
  if (r.isError) throw new Error(`${name}: ${text}`)
  return { text, json: r.structuredContent ?? JSON.parse(text) }
}
await call('update_accounts', { account_ids: [ids[1]], notes: 'Trả lời khách trước 21 giờ' })
await call('import_cookies', {
  account_id: ids[3],
  cookies: JSON.stringify([
    { name: 'a', value: SECRETS[1], domain: 'example.com', path: '/' },
    { name: 'b', value: SECRETS[1], domain: 'example.com', path: '/' },
  ]),
})
await call('update_accounts', { account_ids: [ids[0], ids[1], ids[2]], add_tags: ['tháng 12'] })
await call('create_account', { type_id: types[0], nickname: 'Bán sỉ', password: SECRETS[0] })
await call('delete_accounts', { account_ids: [ids[2]] })
await call('update_proxy', { proxy_id: proxyId, notes: 'Hà Nội' }).catch((e) =>
  check('AI sửa proxy', false, e.message),
)
await sleep(400)
check('số đỏ đếm 6 việc AI làm', (await unseen()) === '6', await unseen())
await shot('dong-1280')

await bell.click()
await panel.waitFor()
check('mở bảng thì số về 0', (await unseen()) === '')
check('6 dòng chưa đọc', (await panel.locator('.noti-row.unread').count()) === 6)
const texts = await rows.allInnerTexts()
console.log(texts.map((x) => '   ' + x.replace(/\s+/g, ' ')).join('\n'))
await shot('mo-1280')
const more = panel.locator('.noti-more > button')
await more.click()
await shot('menu-1280')
await page.keyboard.press('Escape')
check(
  'Esc ở menu chỉ đóng menu',
  (await panel.count()) === 1 && (await page.locator('.menu-list').count()) === 0,
)
await rows.nth(1).click({ button: 'right' })
await shot('chuot-phai-1280')
await page.keyboard.press('Escape')
check('Esc ở menu chuột phải chỉ đóng menu', (await panel.count()) === 1)
await rows.nth(1).click({ button: 'right' })
await page.locator('.menu-list .menu-item').first().click()
await sleep(300)
check('đánh dấu đã đọc một dòng', (await panel.locator('.noti-row.unread').count()) === 5)
check('bảng vẫn mở sau khi chọn menu', (await panel.count()) === 1)
await panel.getByRole('tab', { name: L.unread }).click()
check('tab Chưa đọc', (await rows.count()) === 5)
await page.keyboard.press('Escape')
await sleep(200)
check('Esc đóng bảng', (await panel.count()) === 0)
check('con trỏ về nút chuông', await bell.evaluate((el) => el === document.activeElement))

// Bấm dòng để đi tới nơi.
const openRow = async (match) => {
  if (!(await panel.count())) await bell.click()
  await rows.filter({ hasText: match }).first().click()
  await sleep(500)
}
await openRow(/3 (tài khoản|accounts)/)
check('dòng nhóm mở màn Quản lý tài khoản', (await page.locator('.accounts-screen').count()) === 1)
const shown = await page.locator('.accounts-table tbody tr, .accounts-screen tbody tr').count()
check('chỉ hiện tài khoản của thông báo (1 đã vào Thùng rác)', shown === 2, String(shown))
await shot('nhom-1280')
await openRow('HN-02')
check('dòng proxy mở Quản lý proxy', (await page.locator('.proxies-screen').count()) === 1)
await openRow(/Thùng rác|[Tt]rash/)
check('dòng đã xóa mở Thùng rác', (await page.locator('dialog[open]').count()) === 1)
await page.keyboard.press('Escape')
await sleep(300)

// Xem tất cả.
await bell.click()
await panel.getByRole('button', { name: L.seeAll }).click()
const screen = page.locator('.notifications-screen')
await screen.waitFor()
check('Xem tất cả đóng bảng', (await panel.count()) === 0)
await sleep(300)
const total = await screen.locator('tbody tr').count()
check('bảng có việc của cả hai bên', total >= 10, String(total))
await shot('tat-ca-1280')
// Bấm mép phải của ô tiêu đề (ngoài chữ) cũng sắp xếp; ba lần bấm thì về mới nhất trước.
const times = () =>
  screen.locator('tbody time').evaluateAll((els) => els.map((el) => Date.parse(el.dateTime)))
const pressHead = async (column) => {
  const head = screen.locator(`th.col-${column}`)
  const box = await head.boundingBox()
  await head.click({ position: { x: box.width - 4, y: box.height / 2 } })
  await sleep(150)
}
const ordered = (list, sign) => list.every((x, i) => i === 0 || sign * (x - list[i - 1]) >= 0)
const newest = await times()
check('mặc định mới nhất trước', ordered(newest, -1))
await pressHead('at')
check('cột Lúc: cũ nhất trước', ordered(await times(), 1))
await shot('sap-xep-luc-1280')
await pressHead('at')
await pressHead('at')
check('bấm lần 3 về mặc định', (await times()).join() === newest.join())
await pressHead('target')
await shot('sap-xep-tai-khoan-1280')
await page.keyboard.press('Escape')
await screen.waitFor({ state: 'detached' })
await bell.click()
await panel.getByRole('button', { name: L.seeAll }).click()
await screen.waitFor()
await sleep(300)
check('mở lại màn thì về mới nhất trước', (await times()).join() === newest.join())
await screen.locator('.accounts-popover > button').click()
await shot('bo-loc-1280')
await page.keyboard.press('Escape')
check('Esc đóng bộ lọc, màn vẫn mở', (await screen.count()) === 1)
await screen.getByRole('searchbox').fill('hn-02')
await sleep(200)
check('tìm theo tên proxy', (await screen.locator('tbody tr').count()) === 2)
await screen.getByRole('searchbox').fill('')
await screen.getByRole('searchbox').blur()
await page.keyboard.press('Escape')
await sleep(300)
check('Esc đóng màn', (await screen.count()) === 0)

// Xem lịch sử, Ngày thêm, Sửa lần cuối.
await page.evaluate(() =>
  window.api.setAccountColumns([
    'id',
    'nickname',
    'type',
    'username',
    'status',
    'createdAt',
    'updatedAt',
  ]),
)
await page.locator('.activity-button').first().click()
await page.locator('.accounts-screen').waitFor()
await page.keyboard.press('Escape') // bỏ các hàng còn chọn từ dòng nhóm
await shot('quan-ly-1280')
await page
  .locator('.accounts-screen tbody tr')
  .filter({ hasText: 'Shop giày' })
  .click({ button: 'right' })
await shot('xem-lich-su-menu-1280')
await page.getByRole('menuitem', { name: /Hiện thêm lựa chọn|Show more options/ }).click()
await page.getByRole('menuitem', { name: L.history }).click()
await screen.waitFor()
await sleep(300)
const own = await screen.locator('tbody tr').count()
check('lịch sử một tài khoản', own === 3, String(own))
await shot('lich-su-1280')

// "Sửa lần cuối" không đổi khi chỉ mở tab, đổi khi sửa cookie trong app.
const edited = (id) =>
  page.evaluate(
    async (x) => (await window.api.listAccounts()).find((a) => a.id === x).updatedAt,
    id,
  )
const t0 = await edited(ids[1])
await page.evaluate((x) => window.api.openTab(x), ids[1])
await sleep(1200)
check('mở tab không đổi Sửa lần cuối', (await edited(ids[1])) === t0)
await page.evaluate(
  ([x, v]) =>
    window.api.importCookiesText(
      x,
      JSON.stringify([{ name: 'z', value: v, domain: 'example.com', path: '/' }]),
    ),
  [ids[1], SECRETS[1]],
)
await sleep(300)
check('sửa cookie đổi Sửa lần cuối', (await edited(ids[1])) !== t0)

// MCP đọc lại, không lộ bí mật.
const list = await call('list_activity', { limit: 50 })
check('list_activity có việc của AI', /"ai"/.test(list.text))
check('list_activity không có bí mật', !SECRETS.some((s) => list.text.includes(s)))
check('list_activity không có tên đăng nhập', !/ban\d@example\.com/.test(list.text))

// Cửa sổ nhỏ.
await resize(900, 600)
await page.keyboard.press('Escape')
await bell.click()
await shot('mo-900')
await panel.getByRole('button', { name: L.seeAll }).click()
await shot('tat-ca-900')
await client.close()
await app.close()

const dbFile = readdirSync(userData, { recursive: true }).find((f) => /\.(db|sqlite)$/.test(f))
const db = new DatabaseSync(join(userData, dbFile), { readOnly: true })
const raw = JSON.stringify(db.prepare('SELECT * FROM activity').all())
db.close()
check('bảng activity không có bí mật', !SECRETS.some((s) => raw.includes(s)))
const failed = results.filter((ok) => !ok).length
console.log(`${results.length - failed}/${results.length} đạt`)
process.exit(failed ? 1 : 0)

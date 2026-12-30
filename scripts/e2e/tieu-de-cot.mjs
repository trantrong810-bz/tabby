// Tiêu đề cột của bảng cookie và bảng nhật ký AI trên app thật (docs/plans/keo-cot-cookie-nhat-ky.md):
// bấm cả ô để sắp xếp, kéo mép đổi độ rộng, nhấp đúp về mặc định, nhớ độ rộng, tiêu đề đứng yên khi cuộn.
//
// Cách chạy (Linux):
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/tieu-de-cot.mjs
// Tùy chọn: SHOTS=<thư mục>, THEME=light|dark|modern, LANG_UI=en, SIZE=900x600.
/* global window, document, getComputedStyle */
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const here = resolve(import.meta.dirname, '../..')
const repo = resolve(process.env.REPO ?? here)
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const lang = process.env.LANG_UI === 'en' ? 'en' : 'vi'
const [W, H] = (process.env.SIZE ?? '1280x860').split('x').map(Number)
const words = JSON.parse(readFileSync(join(here, `src/renderer/src/i18n/${lang}.json`), 'utf8'))
const T = (key) => key.split('.').reduce((o, p) => o?.[p], words)

const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(here),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-tieu-de-'))}`,
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
  colorScheme: null,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
const wait = (ms = 250) => page.waitForTimeout(ms)
const btn = (name) => page.getByRole('button', { name, exact: true })
let failed = 0

async function step(name, fn) {
  try {
    await fn()
    console.log(`✓ ${name}`)
  } catch (e) {
    failed++
    console.log(`✗ ${name}: ${String(e.message).split('\n').slice(0, 4).join(' | ')}`)
  }
}
async function shot(name) {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
  const problems = await checkLayout(page)
  assert.deepEqual(problems, [], `bố cục ${name}`)
}

await app.evaluate(
  ({ BrowserWindow }, [w, h]) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setPosition(0, 0)
    win.setContentSize(w, h)
  },
  [W, H],
)
await wait(1500)
for (const name of ['Bắt đầu', 'Đóng', 'Get started', 'Close']) {
  if (await btn(name).count()) {
    await btn(name)
      .first()
      .click()
      .catch(() => {})
    break
  }
}
await passVault(page)

const accountId = await page.evaluate(
  async ([theme, language]) => {
    const api = window.api
    if (theme) await api.setTheme(theme)
    if (language === 'en') window.localStorage.setItem('tabby.language', language)
    const type = await api.createAccountType({ name: 'Trang thử', homeUrl: 'http://127.0.0.1:9/' })
    const { id } = await api.createAccount({
      typeId: type.id,
      nickname: 'Lan',
      username: 'lan@example.com',
      tags: [],
    })
    for (let i = 1; i <= 40; i++)
      await api.saveCookie(
        id,
        {
          name: `fb_${String(i).padStart(2, '0')}`,
          value: `gia-tri-mau-${i}-`.repeat(3),
          domain: '.facebook.com',
          hostOnly: false,
          path: '/',
          secure: i % 2 === 0,
          httpOnly: i % 3 === 0,
          sameSite: 'unspecified',
          session: i % 4 === 0,
          ...(i % 4 === 0 ? {} : { expirationDate: Math.floor(Date.now() / 1000) + i * 86400 }),
        },
        null,
      )
    return id
  },
  [process.env.THEME ?? null, lang],
)
// Nhật ký mẫu.
await app.evaluate(({ ipcMain }) => {
  const tools = ['list_accounts', 'open_account_tab', 'get_tab_screenshot', 'update_account']
  const rows = Array.from({ length: 40 }, (_, i) => ({
    id: 40 - i,
    at: new Date(Date.UTC(2026, 11, 30, 10, 0, 40 - i)).toISOString(),
    client: i % 5 === 0 ? null : 'claude-code/2.0',
    tool: tools[i % 4],
    args: i % 4 === 0 ? '{}' : `{"account_id":${i},"note":"tham số mẫu dài"}`,
    result: i % 7 === 0 ? 'denied' : 'ok',
  }))
  ipcMain.removeHandler('mcp:audit')
  ipcMain.handle('mcp:audit', () => rows)
})

const th = (table, label) => page.locator(`${table} th`).filter({ hasText: label }).first()
const boxOf = async (table, label) => (await th(table, label).boundingBox()) ?? assert.fail(label)
/** Kéo mép phải của cột `by` px. */
async function drag(table, label, by) {
  const b = await boxOf(table, label)
  await page.mouse.move(b.x + b.width - 3, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width - 3 + by, b.y + b.height / 2, { steps: 8 })
  await page.mouse.up()
  await wait()
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 2, `${what}: ${a}, cần ${b}`)

/** Các thao tác chung của hai bảng. */
async function headerWorks(table, scroll, label, key, name) {
  const sort = () => th(table, label).getAttribute('aria-sort')
  await step(`${name}: bấm chỗ trống trong ô tiêu đề là sắp xếp`, async () => {
    const b = await boxOf(table, label)
    for (const want of ['ascending', 'descending', 'none']) {
      await page.mouse.click(b.x + b.width - 14, b.y + 4)
      assert.equal(await sort(), want)
    }
    const bg = await th(table, label).evaluate((el) => getComputedStyle(el).backgroundColor)
    await page.mouse.move(2, 2)
    const plain = await th(table, label).evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.notEqual(bg, plain, 'rê chuột phải sáng lên')
  })
  await step(`${name}: kéo rộng, kéo hẹp, không bị sắp xếp`, async () => {
    const before = (await boxOf(table, label)).width
    await drag(table, label, 120)
    near((await boxOf(table, label)).width, before + 120, 'rộng ra')
    await shot(`${name}-keo-rong`)
    await drag(table, label, -170)
    near((await boxOf(table, label)).width, Math.max(48, before - 50), 'hẹp lại')
    await shot(`${name}-keo-hep`)
    assert.equal(await sort(), 'none')
    const saved = await page.evaluate((k) => JSON.parse(window.localStorage.getItem(k)), key)
    assert.equal(Object.keys(saved).length, 1)
  })
  await step(`${name}: tiêu đề đứng yên khi cuộn`, async () => {
    const top = (await boxOf(table, label)).y
    await page.locator(scroll).evaluate((el) => (el.scrollTop = 300))
    await wait()
    assert.ok((await page.locator(scroll).evaluate((el) => el.scrollTop)) > 100, 'khung phải cuộn')
    near((await boxOf(table, label)).y, top, 'vị trí tiêu đề')
    const covered = await th(table, label).evaluate((el) => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })
    assert.ok(covered, 'tiêu đề nằm trên hàng')
    await shot(`${name}-cuon`)
  })
}
async function widthStays(table, label, key, name, reopen) {
  await step(`${name}: mở lại vẫn nhớ, nhấp đúp về mặc định`, async () => {
    await drag(table, label, 60)
    const width = (await boxOf(table, label)).width
    await reopen()
    near((await boxOf(table, label)).width, width, 'độ rộng đã nhớ')
    const b = await boxOf(table, label)
    await page.mouse.dblclick(b.x + b.width - 3, b.y + b.height / 2)
    await wait()
    assert.equal(await page.evaluate((k) => window.localStorage.getItem(k), key), '{}')
    assert.equal(await th(table, label).evaluate((el) => el.style.width), '')
  })
}

const openCookies = async () => {
  await page.reload()
  await page.waitForSelector('.sidebar-content')
  await wait(600)
  await page.evaluate((id) => window.api.openTab(id), accountId)
  await wait(1200)
  await btn(T('cookies.button')).click()
  // Trang thử không mở được nên bộ lọc theo trang đang xem không có cookie nào.
  await page.locator('dialog[open] .chips-clear').first().click()
  await page.locator('.cookie-table').waitFor()
  await wait()
}
const COOKIE = '.cookie-table'
await openCookies()
if (shots) await page.screenshot({ path: join(shots, 'cookie.png') })
await headerWorks(
  COOKIE,
  '.cookie-table-wrap',
  T('cookies.path'),
  'tabby.cookieColumnWidths.v1',
  'cookie',
)
await step('cookie: cột Cờ sắp xếp được', async () => {
  await th(COOKIE, T('cookies.flags')).click()
  assert.equal(await th(COOKIE, T('cookies.flags')).getAttribute('aria-sort'), 'ascending')
})
await widthStays(COOKIE, T('cookies.path'), 'tabby.cookieColumnWidths.v1', 'cookie', openCookies)

const openAudit = async () => {
  await page.reload()
  await page.waitForSelector('.sidebar-content')
  await wait(600)
  await btn(T('activity.settings')).click()
  await page.locator('.settings-nav').getByText('MCP').click()
  await page.getByRole('tab', { name: T('mcp.audit') }).click()
  await page.locator('.mcp-audit table').waitFor()
  await wait()
}
const AUDIT = '.mcp-audit table'
await openAudit()
if (shots) await page.screenshot({ path: join(shots, 'nhat-ky.png') })
await headerWorks(
  AUDIT,
  '.mcp-audit-scroll',
  T('mcp.tool'),
  'tabby.auditColumnWidths.v1',
  'nhat-ky',
)
await widthStays(AUDIT, T('mcp.tool'), 'tabby.auditColumnWidths.v1', 'nhat-ky', openAudit)

await app.close()
console.log(failed ? `${failed} bước hỏng` : 'xong, không có bước hỏng')
process.exit(failed ? 1 : 0)

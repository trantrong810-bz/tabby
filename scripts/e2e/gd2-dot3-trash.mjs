/* global window, document, requestAnimationFrame */
// GĐ 2 đợt 3: 1000 tài khoản, lọc theo ghi chú/nhãn, chọn hết kết quả, xóa hàng loạt, Thùng rác,
// xóa vĩnh viễn (kèm dữ liệu trang). Thư mục dữ liệu tạm. Ảnh: thư mục truyền ở đối số 1 (mặc định /tmp).
// Chạy trên Linux: npm run build && npm i --no-save playwright-core &&
//   xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/gd2-dot3-trash.mjs /tmp/shots
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const outDir = process.argv[2] ?? tmpdir()
const lang = process.argv[3] ?? 'vi'
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-dot3-'))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${dataDir}`, '--force-device-scale-factor=2', ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()
await app.evaluate(({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0]
  win.setPosition(0, 0)
  win.setContentSize(1280, 860)
})
await passVault(page)
const shot = (name) => page.screenshot({ path: join(outDir, `${name}-${lang}.png`) })

// 1000 tài khoản Facebook; mỗi tài khoản thứ 50 có ghi chú "khách sỉ", thứ 7 có nhãn "vip".
const typeId = await page.evaluate(async () => {
  const types = await window.api.listAccountTypes()
  const fb = types.find((t) => t.name === 'Facebook')
  for (let i = 1; i <= 1000; i++) {
    await window.api.createAccount({
      typeId: fb.id,
      label: i % 3 === 0 ? `Shop ${i}` : '',
      username: `user${i}@mail.vn`,
      notes: i % 50 === 0 ? 'Khách sỉ miền Nam' : '',
      tags: i % 7 === 0 ? ['vip'] : [],
    })
  }
  return fb.id
})
if (lang === 'en') await page.evaluate(() => window.localStorage.setItem('tabby.language', 'en'))
await page.reload()
await page.waitForSelector('.sidebar-content')
const rendered = await page.locator('.tree-rows > li').count()
console.log('rows rendered of 1002:', rendered)
assert.ok(rendered < 120, 'list should be virtualized')

// Cuộn hết danh sách: đo thời gian khung hình.
const frames = await page.evaluate(async () => {
  const el = document.querySelector('.sidebar-content')
  const times = []
  let last = performance.now()
  for (let y = 0; y < el.scrollHeight; y += 300) {
    el.scrollTop = y
    await new Promise((r) => requestAnimationFrame(r))
    const now = performance.now()
    times.push(now - last)
    last = now
  }
  times.sort((a, b) => a - b)
  return { n: times.length, p50: times[times.length >> 1], max: times[times.length - 1] }
})
console.log('scroll frames (ms):', frames)
await page.evaluate(() => (document.querySelector('.sidebar-content').scrollTop = 0))
await shot('01-danh-sach-1000')

// Mở tab một tài khoản sẽ bị xóa vĩnh viễn để có thư mục dữ liệu trang.
const victim = await page.evaluate(async () => {
  const list = await window.api.listAccounts()
  const a = list.find((x) => x.notes !== '')
  await window.api.openTab(a.id)
  return { id: a.id, uid: a.uid }
})
await page.waitForTimeout(1500)

// Lọc theo ghi chú, chọn hết kết quả.
await page.locator('.tree-filter-input').fill('khach si')
await page.waitForTimeout(200)
await shot('02-loc-ghi-chu')
await page.locator('.tree-filter-status button').click()
await page.waitForTimeout(200)
await shot('03-chon-het-ket-qua')
assert.match(await page.locator('.selection-bar-count').innerText(), /20/)

// Xóa hàng loạt.
await page.locator('.selection-bar .btn-delete').click()
await page.waitForTimeout(200)
await shot('04-xac-nhan-xoa-nhieu')
await page.locator('dialog[open] .btn-danger').click()
await page.waitForTimeout(500)
const left = await page.evaluate(async () => (await window.api.listAccounts()).length)
assert.equal(left, 980)
await page.locator('.tree-filter-input').fill('')

// Thùng rác.
await page
  .locator('.activity-bar')
  .getByRole('button', { name: /Thùng rác|Trash/ })
  .click()
await page.waitForSelector('.trash-dialog[open] tbody tr')
await page.locator('.trash-dialog tbody tr').nth(0).click()
await page
  .locator('.trash-dialog tbody tr')
  .nth(2)
  .click({ modifiers: ['Shift'] })
await shot('05-thung-rac')
// Khôi phục 3 mục.
await page.locator('.trash-footer .btn-primary').click()
await page.waitForTimeout(500)
assert.equal(await page.evaluate(async () => (await window.api.listAccounts()).length), 983)

// Xóa vĩnh viễn tài khoản đã mở tab.
const purged = await page.evaluate(async (id) => {
  if ((await window.api.listTrash()).accounts.every((a) => a.id !== id)) {
    await window.api.removeAccounts([id])
  }
  return window.api.purgeAccounts([id])
}, victim.id)
assert.equal(purged, 1)
const partDir = join(dataDir, 'Partitions', `acc-${victim.uid}`)
console.log('partition folder after purge exists:', existsSync(partDir))
await page.locator('.trash-footer .btn-danger').waitFor()
await page.locator('.trash-dialog tbody tr').nth(0).click()
await page.locator('.trash-footer .btn-danger').click()
await page.waitForTimeout(200)
await shot('06-xac-nhan-xoa-vinh-vien')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)

// Ctrl+K: chọn hết kết quả.
await page.keyboard.press('Control+K')
await page.locator('.palette-search input').fill('vip')
await page.waitForTimeout(500)
await shot('07-ctrl-k-chon-het')

// Cửa sổ nhỏ nhất.
await page.keyboard.press('Escape')
await page.evaluate(async (tid) => {
  const ids = (await window.api.listAccounts(tid)).slice(0, 4).map((a) => a.id)
  void ids
}, typeId)
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(900, 600))
await page.waitForTimeout(400)
await page
  .locator('.account-row')
  .nth(2)
  .click({ modifiers: ['Control'] })
await page
  .locator('.account-row')
  .nth(4)
  .click({ modifiers: ['Control'] })
await shot('08-chon-nhieu-900')

await app.close()
console.log(
  'partition dirs left:',
  existsSync(join(dataDir, 'Partitions')) ? readdirSync(join(dataDir, 'Partitions')) : [],
)
console.log('OK')

/* global document */
// Kiểm tra màn hình đo RAM trên app thật (đợt 5): 10 tài khoản trỏ tới trang thử trên 127.0.0.1,
// "Mở 10 tab thử", đọc số RAM, xuất CSV. Thư mục dữ liệu tạm; không đăng nhập trang thật.
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/gd1-dot5-metrics.mjs
import { _electron as electron } from 'playwright-core'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = join(repo, 'docs/screenshots')
const dataDir = mkdtempSync(join(tmpdir(), 'accmgr-dot5-'))
const csvPath = join(dataDir, 'ram.csv')
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}

// Trang thử hơi "nặng" một chút để mỗi tab có tiến trình và RAM riêng.
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>Thử ${req.url}</title><body><h1>Tab thử ${req.url}</h1>
<script>window.big = new Array(200000).fill(0).map((_, i) => 'x' + i)</script></body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const port = server.address().port

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${dataDir}`],
  env,
})
const ud = await app.evaluate(({ app }) => app.getPath('userData'))
if (!ud.startsWith(dataDir)) throw new Error('userData not isolated: ' + ud)
const page = await app.firstWindow()
await page.setViewportSize({ width: 1280, height: 800 })
await passVault(page)
await page.waitForSelector('.sidebar-content')

// 10 loại, mỗi loại 1 tài khoản: mỗi loại một origin khác (localhost vs 127.0.0.1 + path) không cần;
// partition riêng đã đủ tách tiến trình.
await page.getByRole('button', { name: 'Thêm loại tài khoản' }).first().click()
let d = page.getByRole('dialog')
await d.getByLabel('Tên loại').fill('Trang thử')
await d.getByLabel('Trang chủ').fill(`http://127.0.0.1:${port}/`)
await d.getByRole('button', { name: 'Lưu' }).click()
await d.waitFor({ state: 'detached' })
for (let i = 1; i <= 10; i++) {
  await page
    .locator('.type-row', { hasText: 'Trang thử' })
    .getByRole('button', { name: 'Thêm tài khoản vào loại' })
    .click()
  d = page.getByRole('dialog')
  await d.getByLabel('Tên hiển thị').fill(`Tài khoản ${i}`)
  await d.getByRole('button', { name: 'Lưu' }).click()
  await d.waitFor({ state: 'detached' })
}

await page.getByRole('button', { name: 'Cài đặt' }).click()
await page.getByRole('button', { name: 'Đo RAM' }).click()
await page.getByRole('button', { name: 'Mở 10 tab thử' }).click()
await page.getByText('Đã mở thêm 10 tab.').waitFor()
check('opened 10 test tabs', true)
// Chờ trang tải và 2–3 lần đo.
await page.waitForFunction(
  () => {
    const rows = document.querySelectorAll('.metrics-panel tbody tr')
    return (
      rows.length === 10 &&
      [...rows].every((r) => !/^0 MB$/.test(r.lastElementChild?.textContent ?? ''))
    )
  },
  null,
  { timeout: 40000 },
)
await page.waitForTimeout(6000)

const summary = await page.locator('.metrics-summary dd').allTextContents()
const rows = await page
  .locator('.metrics-panel tbody tr')
  .evaluateAll((trs) => trs.map((tr) => [...tr.children].map((td) => td.textContent)))
const num = (s) => Number(String(s).replace(/[^\d]/g, ''))
console.log('summary:', summary.join(' | '))
console.log('per tab:', rows.map((r) => r.join(' ')).join('; '))
const tabSum = rows.reduce((a, r) => a + num(r[1]), 0)
check('10 rows, every tab > 0 MB', rows.length === 10 && rows.every((r) => num(r[1]) > 0))
check('tab count shows 10', summary[2] === '10')
check(
  'app total >= sum of tabs',
  num(summary[0]) >= tabSum,
  `${num(summary[0])} MB vs tabs ${tabSum} MB`,
)
check('free system RAM > 0', num(summary[1]) > 0)
const pids = await app.evaluate(({ webContents }) =>
  webContents
    .getAllWebContents()
    .filter((w) => w.getURL().startsWith('http://127.0.0.1'))
    .map((w) => w.getOSProcessId()),
)
check('each tab has its own process', new Set(pids).size === 10, `${new Set(pids).size} pids`)
await page.screenshot({ path: join(shots, 'gd1-dot5-1-do-ram.png') })

// Xuất CSV (thay hộp thoại lưu bằng đường dẫn tạm).
await app.evaluate(({ dialog }, p) => {
  dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath: p })
}, csvPath)
await page.getByRole('button', { name: 'Xuất CSV' }).click()
await page.getByText(/Đã lưu:/).waitFor()
const csv = readFileSync(csvPath, 'utf8')
const lines = csv
  .replace(/^\uFEFF/, '')
  .trim()
  .split('\r\n')
check(
  'CSV has BOM, header and rows',
  csv.startsWith('\uFEFF') && lines[0].startsWith('time,tab_count,account_id') && lines.length > 10,
  `${lines.length - 1} rows`,
)
console.log('CSV sample:\n' + [lines[0], ...lines.slice(-3)].join('\n'))

// Quay lại tab: tab đang chọn hiện lại.
await page.getByRole('button', { name: 'Đóng cài đặt' }).click()
await page.getByTestId('tab-area').waitFor()
check(
  'sidebar still marks 10 open tabs after leaving RAM screen',
  (await page.locator('.account-item .status-dot').count()) === 10,
)
await page.screenshot({ path: join(shots, 'gd1-dot5-2-thanh-tab.png') })

await Promise.race([app.close(), new Promise((r) => setTimeout(r, 10000))])
server.close()
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`)

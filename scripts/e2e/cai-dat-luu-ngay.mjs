/* global window */
// Cài đặt sửa là lưu luôn, trên app thật: không còn nút Lưu; ô tick, ô chọn áp ngay; ô nhập lưu khi rời ô hoặc
// Enter; Esc trả lại giá trị đang lưu rồi mới tới lượt đóng hộp; giá trị sai không được lưu.
// Chạy: npm run build && npm i --no-save playwright-core && \
//   xvfb-run -a -s "-screen 0 2700x1900x24" node scripts/e2e/cai-dat-luu-ngay.mjs [thư mục ảnh]
// THEME=light|dark|modern. BEFORE=1: bản cũ (TABBY_REPO), chỉ chụp ảnh trước.
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const out = process.argv[2] ?? join(tmpdir(), 'cai-dat-luu-ngay')
const before = process.env.BEFORE === '1'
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
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-cai-dat-'))}`,
    '--force-device-scale-factor=2',
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
await page.evaluate(() => window.api.enablePin('246813'))
if (process.env.THEME) await page.evaluate((t) => window.api.setTheme(t), process.env.THEME)
await page.reload()
await page.waitForSelector('.sidebar-content')
const resize = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s),
    [w, h],
  )
  await sleep(500)
}
await resize(1280, 860)
const shot = async (name) => {
  await sleep(300)
  await page.screenshot({ path: join(out, `${name}.png`) })
  const problems = await checkLayout(page)
  if (!before) check(`bố cục ${name}`, problems.length === 0, problems.join('; '))
}
const dialog = page.locator('.settings-dialog')
const open = async (name) => {
  if (!(await dialog.count()))
    await page.locator('.activity-bar').getByRole('button', { name: 'Cài đặt' }).click()
  await dialog.locator('.settings-nav').getByRole('button', { name }).click()
  await sleep(200)
}
const PAGES = [
  ['Chung', 'chung'],
  ['Tab và RAM', 'tab'],
  ['Bảo mật', 'bao-mat'],
  ['MCP cho AI', 'mcp'],
]
for (const [name, file] of PAGES) {
  await open(name)
  if (!before)
    check(
      `${name}: không có nút Lưu`,
      (await dialog.getByRole('button', { name: /^Lưu/ }).count()) === 0,
    )
  await shot(before ? `truoc-${file}` : file)
}
if (before) {
  await app.close()
  process.exit(0)
}

const life = () => page.evaluate(() => window.api.getTabLifecycle())
await open('Tab và RAM')
const fields = dialog.locator('.tab-settings input')
check('Tab và RAM: không có nút nào', (await dialog.locator('.tab-settings button').count()) === 0)
await fields.nth(0).fill('25')
check('đang gõ thì chưa lưu', (await life()).sleepAfterMinutes === 20)
await fields.nth(1).focus()
await sleep(300)
check('rời ô thì lưu', (await life()).sleepAfterMinutes === 25)
await shot('tab-da-luu')
await fields.nth(1).fill('10')
await page.keyboard.press('Enter')
await sleep(300)
check('đóng ≤ ngủ thì báo lỗi, không lưu', (await life()).closeAfterMinutes === 60)
await shot('tab-sai')
await page.keyboard.press('Escape')
await sleep(200)
check('Esc trả lại giá trị cũ', (await fields.nth(1).inputValue()) === '60')
check('Esc bỏ lỗi, hộp vẫn mở', (await dialog.locator('[role="alert"]').count()) === 0)
await page.keyboard.press('Escape')
await sleep(300)
check('Esc lần nữa đóng hộp', (await dialog.count()) === 0)

await open('Bảo mật')
await dialog.locator('#security-auto-lock').fill('30')
await dialog.getByRole('checkbox').click()
await sleep(400)
const vault = await page.evaluate(() => window.api.getVaultStatus())
check('tự khóa lưu khi rời ô', vault.autoLockMinutes === 30, String(vault.autoLockMinutes))
check('ô 3 tên lưu ngay', vault.usernameUnlock === false)

await open('MCP cho AI')
const port = dialog.locator('#mcp-port')
await port.fill('48123')
await page.keyboard.press('Enter')
await sleep(1000)
const mcp = () => page.evaluate(() => window.api.getMcpStatus())
check('cổng MCP lưu bằng Enter', (await mcp()).port === 48123 && (await mcp()).running)
await port.fill('80')
await page.keyboard.press('Escape')
check('Esc trả lại cổng', (await port.inputValue()) === '48123')
await dialog.getByRole('checkbox', { name: 'Bật MCP server' }).click()
await sleep(500)
check('tắt MCP áp ngay', !(await mcp()).enabled)

await open('Tab và RAM')
await page.mouse.click(5, 5)
await sleep(300)
check('bấm ra ngoài không đóng', await dialog.isVisible())
await page.keyboard.press('Escape')
await sleep(300)
check('Esc thì đóng', (await page.locator('dialog[open]').count()) === 0)
await open('Tab và RAM')
await fields.nth(2).fill('40')
await dialog.locator('.settings-header button').click()
await sleep(300)
check('bấm X khi đang gõ thì lưu rồi đóng', (await life()).ramCapPercent === 40)
check('không hỏi lại', (await page.locator('dialog[open]').count()) === 0)

await resize(900, 600)
await open('Tab và RAM')
await shot('tab-900')
await open('Chung')
await dialog.locator('#language-select').selectOption('en')
await sleep(300)
check('đổi ngôn ngữ áp ngay', (await dialog.locator('h2').innerText()) === 'General')
await shot('chung-900-en')
await app.close()
const failed = results.filter((ok) => !ok).length
console.log(`${results.length - failed}/${results.length} đạt`)
process.exit(failed ? 1 : 0)

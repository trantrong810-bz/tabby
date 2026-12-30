/* global window */
// Kiểm tra trên app thật (pin-tuy-chon đợt 1, 2026-12-21): cài mới không dùng mã PIN (mở thẳng, không
// có nút Khóa app, kho do Windows giữ khóa), bật PIN ở Cài đặt › Bảo mật, mở lại phải nhập PIN, tắt PIN
// (sai rồi đúng), mở lại mở thẳng và mật khẩu đã lưu vẫn chép được. Có SHOTS=<thư mục> thì chụp mục Bảo
// mật vi/en.
// Thư mục dữ liệu tạm. Chạy: npm run build &&
// node scripts/e2e/pin-tuy-chon.mjs (Linux: xvfb-run -a node …)
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { electronPath, passVault, SANDBOX_ARGS, typePin } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-pin-opt-'))
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
delete env.TABBY_E2E_FORCE_PIN
// Linux (máy thử) không có kho khóa hệ thống; Windows luôn có (DPAPI).
if (process.platform === 'linux') env.TABBY_E2E_PLAIN_OS_KEY = '1'
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const PIN = '482915'
const PASSWORD = 'Mk-E2E-bi-mat-123'

async function launch(size = { width: 1280, height: 860 }) {
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: [
      repo,
      `--user-data-dir=${dataDir}`,
      ...SANDBOX_ARGS,
      ...(process.platform === 'linux' ? ['--password-store=basic'] : []),
    ],
    env,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000)
  await page.setViewportSize(size)
  return { app, page }
}

const vaultMode = () => {
  const db = new DatabaseSync(join(dataDir, 'data.db'), { readOnly: true })
  const row = db.prepare("SELECT value FROM settings WHERE key = 'vault'").get()
  db.close()
  return row ? JSON.parse(String(row.value)).mode : null
}

const openSecurity = async (page, lang = 'vi') => {
  await page.getByRole('button', { name: lang === 'vi' ? 'Cài đặt' : 'Settings' }).click()
  await page.getByRole('button', { name: lang === 'vi' ? 'Bảo mật' : 'Security' }).click()
  await page.waitForTimeout(300)
}
const closeSettings = async (page, lang = 'vi') => {
  await page
    .getByRole('button', { name: lang === 'vi' ? 'Đóng cài đặt' : 'Close settings' })
    .click()
}
const shot = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
const pinDialog = (page, name) => page.getByRole('dialog', { name })

// 1. Cài mới: mở thẳng, không có màn PIN, không có nút Khóa app.
let { app, page } = await launch()
await page.waitForSelector('.sidebar-content')
check('fresh install opens without a PIN', (await page.locator('.lock-form').count()) === 0)
check('no "Khóa app" button', (await page.getByRole('button', { name: 'Khóa app' }).count()) === 0)
check('vault key held by the OS', vaultMode() === 'os', String(vaultMode()))
const status = await page.evaluate(() => window.api.getVaultStatus())
check('status says no PIN', status.pinEnabled === false && status.state === 'unlocked')

await page.evaluate(async (password) => {
  const type = await window.api.createAccountType({
    name: 'Thu',
    homeUrl: 'http://127.0.0.1:9/',
    color: null,
  })
  const a = await window.api.createAccount({
    typeId: type.id,
    nickname: 'A',
    username: 'a@x.vn',
  })
  await window.api.setAccountSecrets(a.id, { password })
}, PASSWORD)

await openSecurity(page)
await shot(page, '01-khong-dung-pin-vi-1280')

// 2. Bật PIN: PIN mới → nhập lại.
await page.getByRole('button', { name: 'Bật mã PIN' }).click()
const enable = pinDialog(page, 'Bật mã PIN')
await typePin(page, PIN, enable)
await enable.getByRole('button', { name: 'Tiếp tục' }).click()
await typePin(page, PIN, enable)
await enable.getByRole('button', { name: 'Bật mã PIN' }).click()
await page.getByText('Đã bật mã PIN.').waitFor()
check('PIN turned on', vaultMode() === 'pin')
await shot(page, '02-dang-dung-pin-vi-1280')
await closeSettings(page)
check(
  '"Khóa app" button is back',
  (await page.getByRole('button', { name: 'Khóa app' }).count()) === 1,
)
await app.close()

// 3. Mở lại: phải nhập PIN.
;({ app, page } = await launch())
await page.locator('.lock-form').waitFor()
check(
  'restart asks for the PIN',
  (await page.locator('.lock-form h1').innerText()) === 'Nhập mã PIN',
)
await passVault(page, PIN)

// 4. Tắt PIN: mở hộp tắt, PIN sai, rồi PIN đúng.
await openSecurity(page)
await page.getByRole('button', { name: 'Tắt mã PIN' }).click()
const disable = pinDialog(page, 'Tắt mã PIN')
await shot(page, '03-tat-pin-vi-1280')
await typePin(page, '000000', disable)
await disable.getByRole('button', { name: 'Tắt mã PIN' }).click()
const alert = disable.getByRole('alert')
await alert.waitFor()
check(
  'wrong PIN refused',
  (await alert.innerText()) === 'Mã PIN không đúng.' && vaultMode() === 'pin',
)
await typePin(page, PIN, disable)
await disable.getByRole('button', { name: 'Tắt mã PIN' }).click()
await page.getByText('Đã tắt mã PIN.').waitFor()
check('PIN turned off', vaultMode() === 'os')
await closeSettings(page)
await app.close()

// 5. Mở lại: mở thẳng, mật khẩu đã lưu vẫn chép được.
;({ app, page } = await launch())
await page.waitForSelector('.sidebar-content')
check('restart without PIN opens straight away', (await page.locator('.lock-form').count()) === 0)
await page.evaluate(() => window.api.copyAccountField(1, 'password'))
check(
  'saved password still readable',
  (await app.evaluate(({ clipboard }) => clipboard.readText())) === PASSWORD,
)
const lockTry = await page.evaluate(() => window.api.lockVault())
check('lock does nothing without a PIN', lockTry.state === 'unlocked')

await closeSettings(page).catch(() => undefined)
await app.close()

// Cửa sổ nhỏ nhất (900×600), rồi tiếng Anh.
;({ app, page } = await launch({ width: 900, height: 600 }))
await page.waitForSelector('.sidebar-content')
await openSecurity(page)
await shot(page, '04-khong-dung-pin-vi-900')
await page.getByRole('button', { name: 'Bật mã PIN' }).click()
await shot(page, '05-bat-pin-buoc-1-vi-900')
// Đóng bằng nút X: Esc ở hộp PIN hiện đóng luôn cả Cài đặt (lỗi app, đã báo).
await pinDialog(page, 'Bật mã PIN').getByRole('button', { name: 'Đóng', exact: true }).click()
await pinDialog(page, 'Bật mã PIN').waitFor({ state: 'detached' })
await closeSettings(page)
await page.getByRole('button', { name: 'Cài đặt' }).click()
await page.getByRole('button', { name: 'Chung' }).click()
await page.selectOption('#language-select', 'en')
await page.waitForTimeout(300)
await closeSettings(page, 'en')
await page.setViewportSize({ width: 1280, height: 860 })
await openSecurity(page, 'en')
await shot(page, '06-khong-dung-pin-en-1280')
await closeSettings(page, 'en')
await app.close()

const failed = results.filter((ok) => !ok).length
console.log(failed ? `${failed} FAILED` : 'ALL PASS')
process.exit(failed ? 1 : 0)

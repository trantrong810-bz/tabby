/* global window, document */
// Kiểm tra trên app thật (GĐ 2 đợt 1, cập nhật 2026-12-19: mã PIN là mật khẩu duy nhất): đặt mã PIN,
// lưu mật khẩu + 2FA, chép, khóa tạm (IPC và MCP từ chối), sai 5 lần phải chờ, dữ liệu trên đĩa không
// có bí mật chữ thường, mở lại phải nhập PIN.
// Thư mục dữ liệu tạm, trang thử trên 127.0.0.1; không đăng nhập trang thật.
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/gd2-dot1-vault.mjs
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  E2E_PIN,
  electronPath,
  lockOverlayPage,
  overlayOnTop,
  passVault,
  typePin,
  waitUnlocked,
} from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const dataDir = mkdtempSync(join(tmpdir(), 'accmgr-gd2-1-'))
// Thử luồng có mã PIN: cài mới mặc định không dùng PIN (2026-12-21), nên buộc đặt PIN.
const env = { ...process.env, TABBY_E2E_FORCE_PIN: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const PASSWORD = 'Mk-E2E-bi-mat-123'
const TOTP = 'JBSWY3DPEHPK3PXP'

const site = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end('<!doctype html><title>Đăng nhập thử</title><body><h1>Đăng nhập thử</h1></body>')
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const sitePort = site.address().port

async function launch() {
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: [repo, `--user-data-dir=${dataDir}`],
    env,
  })
  const page = await app.firstWindow()
  await page.setViewportSize({ width: 1280, height: 860 })
  return { app, page }
}

let { app, page } = await launch()
const lockForm = page.locator('.lock-form')
await lockForm.waitFor()
check('first run asks to set a PIN', (await lockForm.locator('h1').innerText()) === 'Đặt mã PIN')
check(
  'PIN dialog has 6 boxes and no Cancel',
  (await lockForm.locator('.pin-box').count()) === 6 &&
    (await lockForm.getByRole('button', { name: /Hủy/ }).count()) === 0,
)
check(
  'data channels refused before setup',
  await page.evaluate(() =>
    window.api.listAccounts().then(
      () => false,
      (e) => /locked/.test(String(e)),
    ),
  ),
)
await passVault(page)
check('app opens after setting the PIN', true)

// Loại + tài khoản có mật khẩu, 2FA, ghi chú, nhãn.
await page.getByRole('button', { name: 'Thêm loại tài khoản' }).first().click()
let d = page.getByRole('dialog')
await d.getByLabel('Tên loại').fill('Thu')
await d.getByLabel('Trang chủ').fill(`http://127.0.0.1:${sitePort}/login`)
await d.getByRole('button', { name: 'Lưu' }).click()
await d.waitFor({ state: 'detached' })
await page
  .locator('.type-row', { hasText: 'Thu' })
  .getByRole('button', { name: 'Thêm tài khoản vào loại' })
  .click()
d = page.getByRole('dialog')
await d.getByLabel('Tên hiển thị').fill('Tài khoản A')
await d.getByLabel('Tên đăng nhập (không bắt buộc)').fill('a@x.vn')
await d.getByLabel('Ghi chú').fill('ghi chú thử')
await d.getByLabel('Nhãn (cách nhau bằng dấu phẩy)').fill('vip, shop')
await d.getByLabel('Mật khẩu', { exact: true }).fill(PASSWORD)
await d.getByLabel('Khóa 2FA (base32 hoặc link otpauth://)').fill(TOTP.toLowerCase())
await d.getByRole('button', { name: 'Lưu' }).click()
await d.waitFor({ state: 'detached' })
const accounts = await page.evaluate(() => window.api.listAccounts())
const acc = accounts[0]
check(
  'account saved with flags only (no secret in the UI data)',
  acc.hasPassword &&
    acc.hasTotp &&
    acc.notes === 'ghi chú thử' &&
    acc.tags.join() === 'vip,shop' &&
    !JSON.stringify(accounts).includes(PASSWORD),
)

// Mở tab: thanh chép hiện, mã 2FA 6 số, chép mật khẩu vào clipboard (main ghi).
await page.getByText('Tài khoản A').click()
const bar = page.getByRole('group', { name: 'Thông tin đăng nhập' })
await bar.waitFor()
// Một nút "Đăng nhập ▾"; mã 2FA nằm trong menu (rà soát giao diện đợt 3, mục 15A).
await bar.getByRole('button', { name: /Đăng nhập/ }).click()
const totpItem = page.getByRole('menuitem', { name: /^Chép mã 2FA: \d{6}/ })
await totpItem.waitFor()
const code = (await totpItem.innerText()).match(/\d{6}/)?.[0] ?? ''
check('2FA code shown in the sign-in menu', /^\d{6}$/.test(code), code)
await page.getByRole('menuitem', { name: 'Chép mật khẩu' }).click()
await page.getByText('Đã chép, tự xóa sau 30 giây').waitFor()
check(
  'password copied by main',
  (await app.evaluate(({ clipboard }) => clipboard.readText())) === PASSWORD,
)
await bar.getByRole('button', { name: /Đăng nhập/ }).click()
await page.getByRole('menuitem', { name: /^Chép mã 2FA/ }).click()
const copied = await app.evaluate(({ clipboard }) => clipboard.readText())
check('2FA code copied', /^\d{6}$/.test(copied), copied)

// MCP bật để thử khi khóa.
const status = await page.evaluate(() => window.api.setMcpEnabled(true))
check('MCP runs after unlock', status.running, status.error ?? '')
await page.evaluate(() => window.api.setAccountTypeMcp(1, true))
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const listed = await client.callTool({ name: 'list_accounts', arguments: {} })
check('agent works while unlocked', !listed.isError && !listed.content[0].text.includes('ghi chú'))

// Khóa: màn khóa, IPC và MCP từ chối, clipboard bị xóa.
await page.getByRole('button', { name: 'Khóa app' }).click()
// Khóa tạm: hộp PIN ở trang lớp khóa (`#lock`) phủ trên cùng, app phía sau vẫn hiện.
const lockPage = await lockOverlayPage(app)
const overlayForm = lockPage.locator('.lock-form')
check(
  'lock button shows the PIN dialog',
  (await overlayForm.locator('h1').innerText()) === 'Nhập mã PIN',
)
check(
  'IPC refused while locked',
  await page.evaluate(() =>
    window.api.copyAccountField(1, 'password').then(
      () => false,
      (e) => /locked/.test(String(e)),
    ),
  ),
)
const lockedCall = await client.callTool({ name: 'list_accounts', arguments: {} })
check('MCP refused while locked', lockedCall.isError && /locked/.test(lockedCall.content[0].text))
await new Promise((r) => setTimeout(r, 300))
check(
  'clipboard cleared on lock',
  (await app.evaluate(({ clipboard }) => clipboard.readText())) === '',
)
check('lock overlay on top, page still visible under it', await overlayOnTop(app))

// Sai 5 lần thì phải chờ 1 phút.
for (let i = 0; i < 5; i++) {
  await typePin(lockPage, '00000' + i, overlayForm)
  await lockPage.locator('.lock-form [role="alert"]').waitFor()
  await lockPage.waitForFunction(() =>
    [...document.querySelectorAll('.lock-form .pin-box')].every((b) => !b.value),
  )
}
const waitText = await lockPage.locator('.lock-form [role="alert"]').innerText()
check('5 wrong PINs → must wait', /Thử lại sau \d+ giây/.test(waitText), waitText)
check(
  'PIN boxes disabled while waiting',
  await lockPage.evaluate(() =>
    [...document.querySelectorAll('.lock-form .pin-box')].every((b) => b.disabled),
  ),
)
check(
  'no "Mở ứng dụng" button when unlocking',
  (await overlayForm.getByRole('button', { name: 'Mở ứng dụng' }).count()) === 0,
)
await lockPage.waitForFunction(
  () => !document.querySelector('.lock-form .pin-box')?.disabled,
  null,
  { timeout: 75000 },
)
await typePin(lockPage, E2E_PIN, overlayForm)
await waitUnlocked(page)
check('right PIN unlocks after the wait', true)
await client.close()

// Thoát rồi đọc data.db: không có bí mật chữ thường.
await app.close()
const dbPath = join(dataDir, 'data.db')
const db = new DatabaseSync(dbPath, { readOnly: true })
const settings = Object.fromEntries(
  db
    .prepare('SELECT key, value FROM settings')
    .all()
    .map((r) => [r.key, r.value]),
)
const row = db.prepare('SELECT password_enc, totp_enc FROM accounts').get()
db.close()
const raw = readFileSync(dbPath).toString('latin1')
check(
  'password and 2FA stored encrypted',
  String(row.password_enc).startsWith('v1.') && String(row.totp_enc).startsWith('v1.'),
)
check(
  'no plaintext password, 2FA key, PIN or MCP token on disk',
  !raw.includes(PASSWORD) &&
    !raw.includes(TOTP) &&
    !raw.includes(E2E_PIN) &&
    !raw.includes(status.token),
)
check(
  'plain MCP token for the stdio bridge removed on quit',
  !('mcp.token' in settings) && String(settings['mcp.tokenEnc']).startsWith('v1.'),
)
check('vault stores Argon2id params, not the PIN', JSON.parse(settings.vault).alg === 'argon2id')

// Mở lại: phải nhập PIN; bí mật vẫn còn.
;({ app, page } = await launch())
await page.locator('.lock-form').waitFor()
check(
  'restart asks for the PIN',
  (await page.locator('.lock-form h1').innerText()) === 'Nhập mã PIN',
)
await passVault(page)
const after = await page.evaluate(() => window.api.listAccounts())
check('secrets still there after restart', after[0].hasPassword && after[0].hasTotp)
const status2 = await page.evaluate(() => window.api.getMcpStatus())
check(
  'same MCP token after restart (agents keep working)',
  status2.token === status.token && status2.running,
)
await app.close()
site.close()

const passed = results.filter(Boolean).length
console.log(`${passed}/${results.length} passed`)
process.exit(passed === results.length ? 0 : 1)

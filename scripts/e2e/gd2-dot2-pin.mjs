/* global window, document */
// Kiểm tra trên app thật (GĐ 2 đợt 2, cập nhật 2026-12-19: mã PIN là mật khẩu duy nhất): đổi PIN ở
// Cài đặt, khóa tạm (tab vẫn chạy, IPC và MCP từ chối), mở bằng PIN, bằng 3 tên đăng nhập, tắt đường 3
// tên, sai 5 lần (PIN và 3 tên cộng dồn) phải chờ, PIN không nằm trên đĩa dạng chữ thường.
// Thư mục dữ liệu tạm, trang thử trên 127.0.0.1.
// Chạy: npm run build && node scripts/e2e/gd2-dot2-pin.mjs
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
const dataDir = mkdtempSync(join(tmpdir(), 'accmgr-gd2-2-'))
// Thử luồng có mã PIN: cài mới mặc định không dùng PIN (2026-12-21), nên buộc đặt PIN.
const env = { ...process.env, TABBY_E2E_FORCE_PIN: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`)
}
const PIN = '482915'

// Trang thử đếm mỗi 100 ms: dùng để thấy tab vẫn chạy khi khóa tạm.
const site = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(
    '<!doctype html><title>Trang thử</title><body><h1>Trang thử</h1>' +
      '<script>window.ticks=0;setInterval(()=>window.ticks++,100)</script></body>',
  )
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const sitePort = site.address().port

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${dataDir}`],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await page.setViewportSize({ width: 1280, height: 860 })
await passVault(page)

// Dữ liệu: 1 loại, 3 tài khoản có tên đăng nhập.
await page.evaluate(async (port) => {
  const type = await window.api.createAccountType({
    name: 'Thu',
    homeUrl: `http://127.0.0.1:${port}/`,
    color: null,
  })
  for (const n of ['a', 'b', 'c'])
    await window.api.createAccount({
      typeId: type.id,
      nickname: 'TK ' + n,
      username: `${n}@x.vn`,
    })
}, sitePort)
await page.reload()
await page.waitForSelector('.sidebar-content')
await page.evaluate(async () => {
  const [first] = await window.api.listAccounts()
  await window.api.openTab(first.id)
})
await page.waitForTimeout(1500)
const ticks = () =>
  app.evaluate(async ({ webContents }) => {
    const wc = webContents.getAllWebContents().find((w) => w.getURL().includes('127.0.0.1'))
    return wc ? wc.executeJavaScript('window.ticks') : -1
  })
check('test tab is running', (await ticks()) > 0)

// MCP bật để thử khi khóa tạm.
const mcp = await page.evaluate(() => window.api.setMcpEnabled(true))
await page.evaluate(() => window.api.setAccountTypeMcp(1, true))
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(mcp.url), {
    requestInit: { headers: { Authorization: `Bearer ${mcp.token}` } },
  }),
)

// Đổi PIN ở màn Bảo mật: nút mở hộp PIN, ô 6 số, 3 bước; PIN hiện tại sai thì không đổi được.
await page.getByRole('button', { name: 'Cài đặt' }).click()
await page.getByRole('button', { name: 'Bảo mật' }).click()
await page.getByRole('button', { name: 'Đổi mã PIN', exact: true }).click()
const pinForm = page.getByRole('dialog', { name: 'Đổi mã PIN' })
const changePin = async (oldPin, newPin) => {
  for (const [value, button] of [
    [oldPin, 'Tiếp tục'],
    [newPin, 'Tiếp tục'],
    [newPin, 'Đổi mã PIN'],
  ]) {
    await typePin(page, value, pinForm)
    await pinForm.getByRole('button', { name: button }).click()
  }
}
check(
  'settings has no master password anymore',
  (await page.getByText(/mật khẩu chính/i).count()) === 0,
)
await changePin('999999', PIN)
await pinForm.getByText('Mã PIN hiện tại không đúng.').waitFor()
check('wrong current PIN cannot change the PIN', true)
await changePin(E2E_PIN, PIN)
await page.getByText('Đã đổi mã PIN.').waitFor()
check('PIN changed with the current PIN', true)
await page.getByRole('button', { name: 'Đóng cài đặt' }).click()

// Khóa tạm: hộp PIN nằm ở trang lớp khóa (`#lock`) phủ trên cùng, app phía sau vẫn hiện.
let lockPage = page
let lockForm = page.locator('.lock-form')
const lock = async () => {
  await page.getByRole('button', { name: 'Khóa app' }).click()
  lockPage = await lockOverlayPage(app)
  lockForm = lockPage.locator('.lock-form')
}
const unlockedNow = () => waitUnlocked(page)
const submit = () => lockForm.getByRole('button', { name: 'Mở ứng dụng' })

// Khóa tạm: hộp thoại PIN, IPC + MCP từ chối, tab vẫn chạy.
await lock()
check('lock shows the PIN dialog', (await lockForm.locator('h1').innerText()) === 'Nhập mã PIN')
check(
  'PIN dialog has no Cancel button',
  (await lockForm.getByRole('button', { name: /Hủy/ }).count()) === 0,
)
check(
  'IPC refused while locked',
  await page.evaluate(() =>
    window.api.listAccounts().then(
      () => false,
      (e) => /locked/.test(String(e)),
    ),
  ),
)
const lockedCall = await client.callTool({ name: 'list_accounts', arguments: {} })
check('MCP refused while locked', lockedCall.isError && /locked/.test(lockedCall.content[0].text))
const t1 = await ticks()
await page.waitForTimeout(1000)
const t2 = await ticks()
check('tab keeps running while locked', t2 > t1, `${t1} → ${t2}`)
check('lock overlay on top, tab still visible under it', await overlayOnTop(app))

// Sai PIN rồi đúng PIN (PIN cũ không còn dùng được).
await typePin(lockPage, E2E_PIN, lockForm)
await lockForm.getByText('Mã PIN không đúng.').waitFor()
check('old PIN no longer works', true)
await typePin(lockPage, PIN, lockForm)
await unlockedNow()
check('new PIN unlocks', true)
const back = await client.callTool({ name: 'list_accounts', arguments: {} })
check('MCP works again after unlock', !back.isError)

// 3 tên đăng nhập (khác hoa thường, có khoảng trắng).
await lock()
await lockForm.getByRole('button', { name: 'Mở bằng 3 tên đăng nhập' }).click()
await lockForm.getByLabel('Tên đăng nhập 1').fill(' A@x.vn')
await lockForm.getByLabel('Tên đăng nhập 2').fill('b@x.vn')
await lockForm.getByLabel('Tên đăng nhập 3').fill('C@X.VN ')
await submit().click()
await unlockedNow()
check('3 saved usernames unlock', true)

// Tắt đường 3 tên → nút biến mất.
await page.evaluate(() => window.api.setUsernameUnlock(false))
await lock()
check(
  '3-username option hidden when turned off',
  (await lockForm.getByRole('button', { name: 'Mở bằng 3 tên đăng nhập' }).count()) === 0,
)
check(
  '3-username unlock refused when turned off',
  (await page.evaluate(() => window.api.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'c@x.vn'])))
    .state === 'pin',
)

// Sai 5 lần → phải chờ 1 phút; tab vẫn chạy; hết giờ thì PIN đúng mở được.
for (let i = 0; i < 5; i++) {
  await typePin(lockPage, '11111' + i, lockForm)
  await lockForm.locator('[role="alert"]').waitFor()
}
const waitText = await lockForm.locator('[role="alert"]').innerText()
check('5 wrong tries → must wait', /Thử lại sau \d+ giây/.test(waitText), waitText)
check(
  'right PIN refused while waiting',
  (await page.evaluate((p) => window.api.unlockVault(p), PIN)).state === 'pin',
)
const t3 = await ticks()
await page.waitForTimeout(1000)
check('tab still running while waiting', (await ticks()) > t3)
await lockPage.waitForFunction(
  () => !document.querySelector('.lock-form .pin-box')?.disabled,
  null,
  {
    timeout: 75000,
  },
)
await typePin(lockPage, PIN, lockForm)
await unlockedNow()
check('right PIN unlocks after the wait', true)
await client.close()

await app.close()
const raw = readFileSync(join(dataDir, 'data.db')).toString('latin1')
check('PIN not stored in plain text', !raw.includes(PIN) && !raw.includes(E2E_PIN))
site.close()

const passed = results.filter(Boolean).length
console.log(`${passed}/${results.length} passed`)
process.exit(passed === results.length ? 0 : 1)

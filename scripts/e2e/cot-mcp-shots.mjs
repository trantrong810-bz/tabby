/* global window, document */
// Cột "Cho AI sử dụng (MCP)" ở Quản lý tài khoản và bảng loại ở Cài đặt › MCP cho AI: thử trên app thật, chụp ảnh.
// Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/cot-mcp-shots.mjs [thư mục ảnh]
// BEFORE=1: chạy trên bản cũ (chỉ chụp hai màn, không thử cột mới).
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const out = process.argv[2] ?? join(tmpdir(), 'cot-mcp')
const before = process.env.BEFORE === '1'
mkdirSync(out, { recursive: true })
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-cot-mcp-'))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const check = (ok, what) => {
  if (!ok) throw new Error(`FAIL: ${what}`)
  console.log('ok', what)
}
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${dataDir}`,
    '--force-device-scale-factor=2',
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(5000)
await passVault(page)
await page.evaluate(async () => {
  const types = await window.api.listAccountTypes()
  const fb = types.find((t) => /facebook/i.test(t.name))
  const muse = types.find((t) => /muse/i.test(t.name))
  const names = ['Shop quần áo', 'Kênh phụ', 'Shop giày', 'Bán sỉ']
  for (const [i, nickname] of names.entries())
    await window.api.createAccount({
      typeId: i < 3 ? fb.id : muse.id,
      nickname,
      username: `ban${i + 1}@example.com`,
    })
  await window.api.setAccountTypeAiNotes(
    muse.id,
    'Gõ prompt rồi bấm tạo. Xong khi có thẻ video; không chờ chữ idle.\nTải về ngay khi có.',
  )
})
await page.reload()
await page.waitForSelector('.sidebar-content')
const size = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(s.w, s.h),
    { w, h },
  )
  await page.waitForTimeout(400)
}
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
const accounts = () => page.evaluate(() => window.api.listAccounts())
const openAccounts = async () => {
  await page.getByRole('button', { name: 'Quản lý tài khoản' }).first().click()
  await page.locator('.accounts-table').waitFor()
}
const name = (text) => page.locator('.accounts-table td.col-nickname', { hasText: text })
const openScope = async () => {
  await page.getByRole('button', { name: 'Cài đặt' }).click()
  await page.getByRole('button', { name: 'MCP cho AI' }).click()
  await page.getByRole('tab', { name: 'Tài khoản agent được thấy' }).click()
  await page.waitForTimeout(300)
}

for (const [w, h] of [
  [1280, 760],
  [900, 600],
]) {
  await size(w, h)
  await openAccounts()
  await page.waitForTimeout(300)
  await shot(`tai-khoan-${w}`)
  await page.keyboard.press('Escape')
  await openScope()
  await shot(`agent-${w}`)
  await page.keyboard.press('Escape')
}

if (!before) {
  await size(1280, 760)
  await openAccounts()
  const boxes = page.getByRole('checkbox', { name: /^Cho AI sử dụng \(MCP\)/ })
  check((await boxes.count()) === 4, 'mỗi tài khoản một ô tick')
  for (let i = 0; i < 4; i++) check(await boxes.nth(i).isChecked(), `hàng ${i + 1} tick sẵn`)
  await boxes.nth(1).click()
  await page.waitForTimeout(300)
  check((await accounts()).filter((a) => !a.mcpEnabled).length === 1, 'bỏ tick là lưu ngay')

  const info = page.getByRole('button', { name: 'Về cột Cho AI sử dụng (MCP)' })
  await info.hover()
  await page.getByRole('tooltip').waitFor()
  // Câu giải thích phải nằm trên cùng, không bị bảng đè hay cắt.
  const visible = await page.evaluate(() => {
    const el = document.querySelector('.info-tip-bubble')
    el.style.pointerEvents = 'auto'
    const r = el.getBoundingClientRect()
    const points = [0.05, 0.5, 0.95].flatMap((x) =>
      [0.1, 0.5, 0.9].map((y) => [r.left + r.width * x, r.top + r.height * y]),
    )
    const ok = points.every(([x, y]) => el.contains(document.elementFromPoint(x, y)))
    el.style.pointerEvents = ''
    return ok && r.right <= window.innerWidth
  })
  check(visible, 'câu giải thích hiện đủ')
  await shot('chu-i')
  await page.mouse.move(5, 5)

  await name('Shop quần áo').click()
  await name('Shop giày').click({ modifiers: ['Control'] })
  await name('Shop giày').click({ button: 'right' })
  await page.waitForTimeout(200)
  await shot('chuot-phai')
  await page.getByRole('menuitem', { name: 'Hiện thêm lựa chọn' }).click()
  await page.getByRole('menuitem', { name: 'Không cho AI sử dụng' }).click()
  await page.waitForTimeout(400)
  check((await accounts()).filter((a) => !a.mcpEnabled).length === 3, 'chuột phải đổi cả nhóm')

  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await openScope()
  await page.getByRole('button', { name: 'Ghi chú cho AI: Muse' }).click()
  await page.waitForTimeout(200)
  await shot('ghi-chu')
  await page.getByRole('checkbox', { name: 'Agent được thấy: Facebook' }).click()
  await page.waitForTimeout(400)
  await shot('loai-tat')
  await page.keyboard.press('Escape')
  await openAccounts()
  const fb = page.getByRole('checkbox', { name: /^Cho AI sử dụng.*Shop quần áo/ })
  check(await fb.isDisabled(), 'loại tắt thì khóa ô của tài khoản')
  await shot('loai-tat-tai-khoan')
}
await app.close()

/* global window */
// Chụp mọi màn để rà soát giao diện (đợt UI-1, docs/plans/ui-ux-ke-hoach.md): hai ngôn ngữ, hai cỡ cửa sổ
// (1280×860 và 900×600 nhỏ nhất). Thư mục dữ liệu tạm, trang thử trên 127.0.0.1. Ảnh: docs/screenshots/ui-audit/.
// Chạy trên Linux: npm run build && npm i --no-save playwright-core &&
//   xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/ui-audit.mjs
// Ảnh lấy cả cửa sổ trên màn hình X (ImageMagick `import`), nên có cả trang web của tab.
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { E2E_PIN, SANDBOX_ARGS, electronPath, passVault, typePin } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const outDir = join(repo, 'docs/screenshots/ui-audit')
mkdirSync(outDir, { recursive: true })
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-ui-audit-'))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const site = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(
    '<!doctype html><title>Trang thử</title><body style="font-family:sans-serif;padding:24px">' +
      '<h1>Trang thử</h1><p>Nội dung trang web của tài khoản.</p>' +
      '<form><input name="u" placeholder="Email"><input type="password" placeholder="Password"></form></body>',
  )
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const sitePort = site.address().port

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${dataDir}`, ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()

const SIZES = [
  [1280, 860],
  [900, 600],
]
let lang = 'vi'

async function setSize(w, h) {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setPosition(0, 0)
      win.setContentSize(w, h)
    },
    [w, h],
  )
  await page.waitForTimeout(400)
}

async function shot(name) {
  for (const [w, h] of SIZES) {
    await setSize(w, h)
    const b = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].getContentBounds(),
    )
    const file = join(outDir, `${name}-${lang}-${w}.png`)
    execFileSync('import', [
      '-window',
      'root',
      '-crop',
      `${b.width}x${b.height}+${b.x}+${b.y}`,
      file,
    ])
  }
  await setSize(...SIZES[0])
  console.log('shot', name, lang)
}

const T = {
  vi: {
    addType: 'Thêm loại tài khoản',
    addAccount: 'Thêm tài khoản vào loại',
    more: 'Thao tác khác',
    del: 'Xóa',
    save: 'Lưu',
    cancel: 'Hủy',
    typeName: 'Tên loại',
    home: 'Trang chủ',
    label: 'Tên hiển thị',
    search: 'Tìm tài khoản hoặc lệnh',
    settings: 'Cài đặt',
    mcp: 'MCP cho AI',
    metrics: 'Đo RAM',
    security: 'Bảo mật',
    back: 'Đóng cài đặt',
    lock: 'Khóa app',
  },
  en: {
    addType: 'Add account type',
    addAccount: 'Add account to type',
    more: 'More actions',
    del: 'Delete',
    save: 'Save',
    cancel: 'Cancel',
    typeName: 'Type name',
    home: 'Home page',
    label: 'Display name',
    search: 'Search accounts or commands',
    settings: 'Settings',
    mcp: 'MCP for AI',
    metrics: 'RAM usage',
    security: 'Security',
    back: 'Close settings',
    lock: 'Lock app',
  },
}

async function tryStep(name, fn) {
  try {
    await fn()
  } catch (e) {
    console.log(`SKIP ${name} (${lang}): ${String(e.message).split('\n')[0]}`)
    await page.keyboard.press('Escape').catch(() => {})
  }
}

// 1. Màn đặt mã PIN (lần đầu).
await setSize(...SIZES[0])
await page.locator('.lock-form').waitFor()
await shot('01-dat-ma-pin')
// Lỗi: hai lần nhập không khớp.
await tryStep('lock error', async () => {
  const form = page.locator('.lock-form')
  await typePin(page, '123456')
  await form.locator('button[type="submit"]').click()
  await typePin(page, '654321')
  await form.locator('button[type="submit"]').click()
  await page.waitForTimeout(300)
  await shot('02-dat-ma-pin-loi')
})
await passVault(page)

async function tour() {
  const t = T[lang]
  await page.waitForTimeout(300)
  await shot('03-man-chinh-chua-co-tai-khoan')

  await tryStep('add type dialog', async () => {
    await page.getByRole('button', { name: t.addType }).first().click()
    const d = page.getByRole('dialog')
    await d.waitFor()
    await shot('04-hop-thoai-them-loai')
    await d.getByLabel(t.home).fill('khong-phai-url')
    await d.getByRole('button', { name: t.save }).click()
    await page.waitForTimeout(300)
    await shot('05-hop-thoai-them-loai-loi')
    await d.getByRole('button', { name: t.cancel }).click()
  })

  await tryStep('add account dialog', async () => {
    await page.getByRole('button', { name: t.addAccount }).first().click()
    const d = page.getByRole('dialog')
    await d.waitFor()
    await shot('06-hop-thoai-them-tai-khoan')
    await d.getByRole('button', { name: t.cancel }).click()
  })

  await page.reload()
  await page.waitForSelector('.sidebar-content')
  await shot('07-danh-sach-tai-khoan')

  await tryStep('search', async () => {
    // Tìm nhanh Ctrl+K (UI-4a).
    await page.keyboard.press('Control+K')
    const box = page.getByRole('combobox', { name: t.search })
    await box.fill('Thư')
    await page.waitForTimeout(400)
    await shot('08-tim-kiem')
    await box.fill('khongcoai')
    await page.waitForTimeout(400)
    await shot('09-tim-khong-thay')
    await page.keyboard.press('Escape')
  })

  await tryStep('more menu', async () => {
    await page.locator('.account-row', { hasText: 'Thư 1' }).first().hover()
    await page.getByRole('button', { name: t.more }).nth(1).click()
    await page.waitForTimeout(200)
    await shot('10-menu-thao-tac')
    await page.getByRole('button', { name: t.del }).first().click()
    await page.getByRole('dialog').waitFor()
    await shot('11-xac-nhan-xoa')
    await page.getByRole('dialog').getByRole('button', { name: t.cancel }).click()
  })

  await tryStep('open tabs', async () => {
    for (const n of ['Thư 1', 'Thư 2', 'Bí mật 1']) {
      await page.locator('.account-row', { hasText: n }).first().click()
      await page.waitForTimeout(800)
    }
    await page.waitForTimeout(800)
    await shot('12-tab-dang-mo')
  })

  for (const [key, name] of [
    ['metrics', '13-do-ram'],
    ['mcp', '14-mcp'],
    ['security', '15-bao-mat'],
  ]) {
    await tryStep(key, async () => {
      await page.getByRole('button', { name: t.settings }).click()
      if (key === 'metrics') await shot('17-menu-cai-dat')
      await page.getByRole('button', { name: t[key] }).click()
      await page.waitForTimeout(500)
      await shot(name)
      await page.getByRole('button', { name: t.back }).click()
      await page.waitForTimeout(300)
    })
  }

  await tryStep('lock', async () => {
    await page.getByRole('button', { name: t.lock }).click()
    await page.locator('.lock-form').waitFor()
    await page.waitForTimeout(300)
    await shot('16-man-khoa')
    await typePin(page, E2E_PIN)
    await page.waitForSelector('.sidebar-content')
  })
}

// Dữ liệu mẫu: thêm vào hai loại có sẵn (Facebook, Muse) và một loại trỏ về trang thử.
await page.evaluate(async (port) => {
  const type = await window.api.createAccountType({
    name: 'Hộp thư công việc',
    homeUrl: `http://127.0.0.1:${port}/`,
    color: null,
  })
  for (const n of ['Thư 1', 'Thư 2', 'Thư 3 có tên hiển thị rất dài để xem cắt chữ'])
    await window.api.createAccount({ typeId: type.id, label: n, username: `${n.length}@x.vn` })
  const priv = await window.api.createAccountType({
    name: 'Riêng tư',
    homeUrl: `http://127.0.0.1:${port}/rieng`,
    color: null,
  })
  await window.api.createAccount({ typeId: priv.id, label: 'Bí mật 1', username: 'bm@x.vn' })
}, sitePort)

await tour()
await page.getByRole('button', { name: T.vi.settings }).click()
await page.selectOption('#language-select', 'en')
await page.keyboard.press('Escape')
lang = 'en'
await page.waitForTimeout(300)
await tour()

await app.close()
site.close()
console.log('done:', outDir)

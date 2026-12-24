// Rà soát giao diện toàn bộ app (rà soát giao diện đợt 3): chạy app thật, tạo dữ liệu mẫu, đi qua mọi màn
// chính ở 2 cỡ cửa sổ (1280×860 và 900×600), chụp ảnh và chạy kiểm tra bố cục tự động (layout-checks.mjs)
// ở mỗi bước. Dùng trước VÀ sau mỗi đợt sửa giao diện để có cặp ảnh trước/sau và bắt lỗi tràn/đè chữ.
//
// Cách chạy (Linux, máy chủ thử):
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/ui-audit-full.mjs <thư-mục-ảnh>
// Tùy chọn: LANG_UI=en (giao diện tiếng Anh), THEME=light|dark|modern, SIZES=1280x860,900x600.
// Kết quả: ảnh <bước>-<ngôn ngữ>-<bề rộng>.png và layout-report.json; có lỗi bố cục thì thoát mã 1.
/* global window */
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = resolve(import.meta.dirname, '../..')
const outDir = resolve(process.argv[2] ?? join(tmpdir(), 'tabby-ui-audit'))
mkdirSync(outDir, { recursive: true })
const SIZES = (process.env.SIZES ?? '1280x860,900x600')
  .split(',')
  .map((s) => s.split('x').map(Number))
const BIG = [SIZES[0]]
const I18N = {
  vi: JSON.parse(readFileSync(join(repo, 'src/renderer/src/i18n/vi.json'), 'utf8')),
  en: JSON.parse(readFileSync(join(repo, 'src/renderer/src/i18n/en.json'), 'utf8')),
}
let lang = 'vi'
const T = (key) => key.split('.').reduce((o, p) => o[p], I18N[lang])

const site = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(
    '<!doctype html><title>Trang thử</title><body style="font-family:sans-serif;padding:24px"><h1>Trang thử</h1></body>',
  )
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const port = site.address().port

const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  colorScheme: null,
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-audit-'))}`,
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
const report = []
const wait = (ms = 400) => page.waitForTimeout(ms)
const esc = async (n = 1) => {
  for (let i = 0; i < n; i++) {
    await page.keyboard.press('Escape')
    await wait(200)
  }
  // Bản cũ (trước đợt 3): Esc không đóng menu chuột phải của thanh địa chỉ, lớp nền của nó chặn mọi cú
  // bấm sau đó. Bấm ra ngoài để đóng, cho kịch bản chạy tiếp được trên bản cũ (lấy ảnh "trước").
  const backdrop = page.locator('.address-menu-backdrop')
  if (await backdrop.count()) await backdrop.click({ position: { x: 5, y: 5 } }).catch(() => {})
}
const btn = (key) => page.getByRole('button', { name: T(key), exact: true })

async function setSize(w, h) {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setPosition(0, 0)
      win.setContentSize(w, h)
    },
    [w, h],
  )
  await wait(450)
}

/** Chụp ở từng cỡ (ảnh cả cửa sổ, gồm trang web) và chạy kiểm tra bố cục. */
async function shot(name, sizes = SIZES) {
  for (const [w, h] of sizes) {
    await setSize(w, h)
    const file = join(outDir, `${name}-${lang}-${w}.png`)
    if (process.platform === 'linux') {
      const b = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].getContentBounds(),
      )
      execFileSync('import', [
        '-window',
        'root',
        '-crop',
        `${b.width}x${b.height}+${b.x}+${b.y}`,
        file,
      ])
    } else {
      await page.screenshot({ path: file })
    }
    const problems = await checkLayout(page)
    report.push({ step: name, lang, width: w, problems })
    for (const p of problems) console.log(`  ✗ ${name} ${lang} ${w}: ${p}`)
  }
  await setSize(...SIZES[0])
  console.log('shot', name, lang)
}

async function step(name, fn) {
  try {
    await fn()
  } catch (e) {
    console.log(`SKIP ${name}: ${String(e.message).split('\n')[0]}`)
    report.push({ step: name, lang, skipped: String(e.message).split('\n')[0] })
    await esc(3).catch(() => {})
  }
}

await setSize(...SIZES[0])
await wait(1500)
for (const n of ['Bắt đầu', 'Đóng', 'Get started', 'Close']) {
  const b = page.getByRole('button', { name: n, exact: true })
  if (await b.count()) {
    await b
      .first()
      .click()
      .catch(() => {})
    break
  }
}
await passVault(page)
if (process.env.THEME) await page.evaluate((theme) => window.api.setTheme(theme), process.env.THEME)
if (process.env.LANG_UI === 'en') {
  await btn('activity.settings').click()
  await wait(300)
  await page.selectOption('#language-select', 'en')
  await btn('common.save').last().click()
  await wait(400)
  lang = 'en'
  await esc()
}
await shot('01-man-trong')

// Dữ liệu mẫu: tên dài để lộ lỗi cắt chữ, tài khoản có mật khẩu + 2FA, 2 proxy.
await page.evaluate(async (port) => {
  const api = window.api
  const t1 = await api.createAccountType({
    name: 'Hộp thư công việc',
    homeUrl: `http://127.0.0.1:${port}/`,
    color: null,
  })
  const t2 = await api.createAccountType({
    name: 'Loại có tên rất rất dài để xem cắt chữ',
    homeUrl: `http://127.0.0.1:${port}/b`,
    color: null,
  })
  for (let i = 1; i <= 8; i++) {
    const a = await api.createAccount({
      typeId: t1.id,
      nickname: `Thư ${i}`,
      username: `user${i}@congty-rat-dai.vn`,
      notes: i % 2 ? 'Ghi chú khách hàng VIP' : '',
      tags: i % 3 ? ['ban-hang'] : ['ho-tro', 'vip'],
    })
    if (i <= 3)
      await api.setAccountSecrets(a.id, { password: 'matkhau', totpSecret: 'JBSWY3DPEHPK3PXP' })
  }
  await api.createAccount({ typeId: t2.id, nickname: 'B1', username: 'b1@x.vn' })
  const p = await api.createProxy({
    name: 'Proxy Hà Nội 1',
    protocol: 'http',
    host: '10.0.0.1',
    port: 8080,
    username: 'u',
    password: 'p',
    notes: '',
  })
  await api.createProxy({
    name: 'Proxy Sài Gòn có tên rất dài để xem cắt',
    protocol: 'socks5',
    host: '10.0.0.2',
    port: 1080,
    username: '',
    password: null,
    notes: 'ghi chú',
  })
  const accs = await api.listAccounts()
  await api.updateAccounts(
    accs.slice(0, 2).map((a) => a.id),
    { proxyId: p.id },
  )
}, port)
await page.reload()
await page.waitForSelector('.sidebar-content')
await wait(800)
await shot('02-thanh-ben')
await step('chỉ có tài khoản chạy nền', async () => {
  const id = await page.evaluate(async () => {
    const acc = (await window.api.listAccounts()).find((a) => a.nickname === 'Thư 3')
    await window.api.setAccountLifecycle(acc.id, { alwaysOn: true })
    return acc.id
  })
  await page.getByText(T('main.backgroundTitle_one'), { exact: true }).waitFor({ timeout: 5000 })
  await shot('02b-chay-nen')
  await page.evaluate(async (id) => {
    await window.api.setAccountLifecycle(id, { alwaysOn: false })
    await window.api.closeTab(id)
  }, id)
  await wait()
})

await step('menu nút +', async () => {
  await page.locator('.open-blank').first().click()
  await wait(300)
  await shot('03-menu-mo-trinh-duyet', BIG)
  await esc()
})
// Từ 0.47.0 thanh bên chỉ hiện tài khoản đang mở: mở qua API để kịch bản chạy được trên cả bản cũ.
const openAccount = (label) =>
  page.evaluate(async (label) => {
    const account = (await window.api.listAccounts()).find((a) => a.nickname === label)
    await window.api.openTab(account.id)
  }, label)
await step('mở tab', async () => {
  for (const n of ['Thư 1', 'Thư 2', 'B1', 'Thư 1']) {
    await openAccount(n)
    await wait(900)
  }
  await shot('05-tab-dang-mo')
})
await step('menu tài khoản', async () => {
  await page.locator('.account-row', { hasText: 'Thư 2' }).first().click({ button: 'right' })
  await wait(300)
  await shot('04-menu-tai-khoan', BIG)
  await esc()
})
await step('ô chọn tài khoản', async () => {
  await page.locator('.picker:not(.proxy-picker) .picker-button').click({ timeout: 2000 })
  await wait(300)
  await shot('05b-chon-tai-khoan')
  await esc()
})
await step('menu đăng nhập', async () => {
  await page
    .getByRole('group', { name: T('credentials.label') })
    .getByRole('button')
    .click()
  await wait(1300)
  await shot('06-menu-dang-nhap', BIG)
  await esc()
})
await step('menu chuột phải thanh địa chỉ', async () => {
  await page.getByLabel(T('address.label')).click({ button: 'right' })
  await wait(300)
  await shot('07-menu-dia-chi', BIG)
  await esc()
  await wait(300)
  await shot('08-sau-khi-dong-menu-dia-chi', BIG)
})
await step('nhiều trang', async () => {
  for (let i = 0; i < 2; i++) {
    await page
      .getByRole('button', { name: T('pages.new') })
      .first()
      .click()
    await wait(800)
  }
  await shot('09-nhieu-trang')
})
await step('hỏi trước khi đổi tài khoản', async () => {
  await page.locator('.picker:not(.proxy-picker) .picker-button').click({ timeout: 2000 })
  await page.locator('.picker-option', { hasText: 'Thư 4' }).click()
  await wait(300)
  await shot('09b-hoi-doi-tai-khoan')
  await esc()
})
await step('trình duyệt trống', async () => {
  await page.locator('.open-blank').first().click()
  await page.getByRole('menuitem').first().click()
  await wait(900)
  await shot('09c-trinh-duyet-trong')
  await page.locator('.account-item.viewing').click({ button: 'right' })
  await page.getByRole('menuitem', { name: T('sidebar.menu.close') }).click()
  await wait(300)
  await shot('09d-hoi-khi-chua-luu')
  await page.getByRole('button', { name: T('unsavedTabs.close') }).click()
  await wait(400)
})
await step('cookie', async () => {
  await page
    .getByRole('button', { name: T('cookies.button') })
    .first()
    .click()
  await wait(600)
  await shot('10-cookie')
  await esc()
})
await step('ctrl k', async () => {
  await page.keyboard.press('Control+K')
  await wait(300)
  await shot('11-ctrl-k')
  await esc()
})
await step('loại tài khoản', async () => {
  await btn('activity.accounts').click()
  await page.getByRole('button', { name: T('accountTypes.title'), exact: true }).click()
  await wait(300)
  await shot('12a-loai-tai-khoan')
  await page.locator('.type-manager-menu .btn').first().click()
  await wait(200)
  await shot('12b-menu-loai')
  await esc()
  await page.getByRole('button', { name: T('sidebar.addType'), exact: true }).click()
  await wait(300)
  await page
    .locator('.dialog-footer button[type="submit"]')
    .click()
    .catch(() => {})
  await wait(300)
  await shot('12-them-loai-loi')
  await esc(2)
  await btn('activity.accounts').click()
})
await step('quản lý tài khoản', async () => {
  await btn('activity.accounts').click()
  await wait(700)
  await shot('14-quan-ly-tai-khoan')
  await page
    .locator('.accounts-screen')
    .getByRole('button', { name: T('accounts.add'), exact: true })
    .click()
  await wait(300)
  await shot('13-them-tai-khoan')
  await esc()
  // Bản mới: bấm, Ctrl+bấm vào hàng. Bản cũ (tới 0.40.0): cột ô chọn.
  const old = page.locator('.accounts-table td.col-select input')
  if (await old.count()) {
    await old.nth(3).check()
    await old.nth(4).check()
  } else {
    const ids = page.locator('.accounts-table td.col-id')
    await ids.nth(3).click()
    await ids.nth(4).click({ modifiers: ['Control'] })
  }
  await wait(300)
  await shot('15-chon-nhieu')
  await page
    .locator('.table-status-bar, .accounts-bulk')
    .getByRole('button', { name: T('common.edit'), exact: true })
    .click()
  await wait(400)
  await shot('16-sua-hang-loat')
  await esc(3)
})
await step('quản lý proxy', async () => {
  await btn('activity.proxies').click()
  await wait(600)
  await shot('17-quan-ly-proxy')
  await btn('proxies.add').click()
  await wait(300)
  await page
    .locator('.dialog-footer button[type="submit"]')
    .click()
    .catch(() => {})
  await wait(300)
  await shot('18-them-proxy-loi')
  await esc(3)
})
const nav = [
  ['settings.general', '19'],
  ['tabSettings.open', '20'],
  ['security.open', '21'],
  ['mcp.open', '22'],
  ['metrics.open', '23'],
  ['updates.open', '24'],
]
for (const [key, n] of nav) {
  await step(`cài đặt ${key}`, async () => {
    await btn('activity.settings').click()
    await wait(400)
    await page
      .locator('.settings-nav')
      .getByRole('button', { name: T(key), exact: true })
      .click()
    await wait(600)
    await shot(`${n}-cai-dat-${key.split('.')[0]}`)
    if (key === 'mcp.open') {
      const tabs = page.locator('.settings-content').getByRole('tab')
      for (let i = 1; i < (await tabs.count()); i++) {
        await tabs.nth(i).click()
        await wait(500)
        await shot(`${n}${String.fromCharCode(97 + i)}-mcp-tab${i}`)
      }
    }
    await esc()
  })
}

await step('đổi mã PIN', async () => {
  await page.evaluate(() => window.api.enablePin('246813'))
  await page.reload()
  await page.waitForSelector('.sidebar-content')
  await btn('activity.settings').click()
  await wait(400)
  await page
    .locator('.settings-nav')
    .getByRole('button', { name: T('security.open'), exact: true })
    .click()
  await wait(400)
  await btn('security.pinChange').click()
  await wait(500)
  await shot('25-doi-ma-pin')
  await esc(2)
})

writeFileSync(join(outDir, 'layout-report.json'), JSON.stringify(report, null, 2))
const failed = report.filter((r) => r.problems?.length)
console.log(
  failed.length ? `${failed.length} ảnh có lỗi bố cục (xem layout-report.json)` : 'Bố cục: đạt',
)
await app.close()
site.close()
process.exit(failed.length ? 1 : 0)

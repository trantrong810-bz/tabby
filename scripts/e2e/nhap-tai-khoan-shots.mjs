// Ảnh trước/sau cho đợt nhập tài khoản (docs/plans/nhap-tai-khoan.md): màn Quản lý tài khoản, hộp sửa
// loại (mục "Nâng cao: cookie nhận dạng"), hộp nhập tài khoản qua mọi bước (dán, danh sách, xem cookie,
// nhập thật qua main, tổng kết, lọc "vừa nhập"). Chạy cả trên bản cũ: bước chưa có thì bỏ qua.
//
// Cách chạy (Linux):
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/nhap-tai-khoan-shots.mjs <thư-mục-ảnh>
// Tùy chọn: LANG_UI=en, SIZES=1280x860,900x600. Có lỗi bố cục (layout-checks.mjs) thì thoát mã 1.
/* global window */
import { _electron as electron } from 'playwright-core'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = resolve(process.env.REPO ?? resolve(import.meta.dirname, '../..'))
const outDir = resolve(process.argv[2] ?? join(tmpdir(), 'tabby-nhap-tai-khoan'))
mkdirSync(outDir, { recursive: true })
const SIZES = (process.env.SIZES ?? '1280x860,900x600')
  .split(',')
  .map((s) => s.split('x').map(Number))
const I18N = {
  vi: JSON.parse(
    readFileSync(
      join(resolve(import.meta.dirname, '../..'), 'src/renderer/src/i18n/vi.json'),
      'utf8',
    ),
  ),
  en: JSON.parse(
    readFileSync(
      join(resolve(import.meta.dirname, '../..'), 'src/renderer/src/i18n/en.json'),
      'utf8',
    ),
  ),
}
let lang = 'vi'
const T = (key, vars = {}) => {
  const raw = key.split('.').reduce((o, p) => o?.[p], I18N[lang]) ?? ''
  return raw.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k]))
}

const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(resolve(import.meta.dirname, '../..')),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-import-'))}`,
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
const report = []
const wait = (ms = 400) => page.waitForTimeout(ms)
const btn = (name) => page.getByRole('button', { name, exact: true })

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

async function shot(name) {
  for (const [w, h] of SIZES) {
    await setSize(w, h)
    await page.screenshot({ path: join(outDir, `${name}-${lang}-${w}.png`) })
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
    for (let i = 0; i < 3; i++) await page.keyboard.press('Escape').catch(() => {})
  }
}

await setSize(...SIZES[0])
await wait(1500)
for (const n of ['Bắt đầu', 'Đóng', 'Get started', 'Close']) {
  const b = btn(n)
  if (await b.count()) {
    await b
      .first()
      .click()
      .catch(() => {})
    break
  }
}
await passVault(page)
if (process.env.LANG_UI === 'en') {
  await btn(T('activity.settings')).click()
  await wait(300)
  await page.selectOption('#language-select', 'en')
  await btn(T('common.save')).last().click()
  await wait(400)
  lang = 'en'
  await page.keyboard.press('Escape')
}

// Dữ liệu mẫu: dùng loại có sẵn (Facebook, Muse), thêm hai tài khoản (một để bắt trùng theo tên).
await page.evaluate(async () => {
  const api = window.api
  const types = await api.listAccountTypes()
  const fb = types.find((t) => t.name === 'Facebook')
  const muse = types.find((t) => t.name === 'Muse')
  await api.createAccount({
    typeId: fb.id,
    nickname: 'Lan',
    username: 'lan@example.com',
    tags: [],
  })
  await api.createAccount({
    typeId: muse.id,
    nickname: 'Muse 1',
    username: 'm1@example.com',
    tags: [],
  })
})
await page.reload()
await page.waitForSelector('.sidebar-content')
await wait(800)

await step('hộp thêm loại', async () => {
  await page
    .getByRole('button', { name: T('sidebar.addType') })
    .first()
    .click()
  await wait(400)
  await shot('02-them-loai')
  await page.getByText(T('type.identityTitle')).click()
  await wait(300)
  await shot('03-them-loai-nang-cao')
  await page.keyboard.press('Escape')
  await wait(300)
})

await btn(T('activity.accounts')).click()
await wait(600)
await shot('01-quan-ly-tai-khoan')

const cookies = (domain, user) =>
  JSON.stringify([
    {
      domain,
      name: 'c_user',
      value: user,
      path: '/',
      secure: true,
      httpOnly: false,
      session: true,
    },
    {
      domain,
      name: 'xs',
      value: `phien-${user}-0123456789abcdef`,
      path: '/',
      secure: true,
      httpOnly: true,
      expirationDate: 1893456000,
    },
  ]).replace(/"/g, '""')
const csv = [
  'Stt,Tên gợi nhớ,Loại,Tên đăng nhập,Mật khẩu,Ghi chú,Cookies',
  `1,Hoa,facebook,hoa@example.com,matkhau1,Khách hàng VIP có ghi chú rất dài để xem cắt chữ trong bảng,"${cookies('.facebook.com', '1001')}"`,
  '2,,Zalo,z@example.com,pw,,',
  '3,Lan 2,Facebook,LAN@example.com,pw,,',
  `4,,Muse,,,,"${cookies('.muse.ai', '2002')}"`,
  '5,Thiếu mật khẩu,Muse,m5@example.com,,,',
  `6,Hoa bản chép,Facebook,,,,"${cookies('.facebook.com', '1001')}"`,
].join('\n')

await step('hộp nhập: dán', async () => {
  await btn(T('accounts.importExport')).click()
  await page.getByRole('menuitem', { name: T('accountImport.button') }).click()
  await wait(400)
  await shot('04-nhap-dan')
  await page.getByLabel(T('accountImport.pasteLabel')).fill(csv)
  await btn(T('accountImport.check')).click()
  await page.locator('.account-import-table').waitFor()
  await wait(300)
  await shot('05-nhap-danh-sach')
})

await step('hộp nhập: xem cookie', async () => {
  await btn(T('accountImport.viewCookies', { stt: '1' })).click()
  await wait(400)
  await shot('06-nhap-xem-cookie')
  await btn(T('accountImport.close')).last().click()
  await wait(300)
})

await step('hộp nhập: tìm và lọc', async () => {
  await page.getByRole('searchbox', { name: T('accountImport.searchLabel') }).fill('hoa')
  await wait(300)
  await shot('07-nhap-tim')
  await page.getByRole('searchbox', { name: T('accountImport.searchLabel') }).fill('')
  await btn(T('accountImport.filterMenu')).click()
  await wait(300)
  await btn(T('accountImport.filter.error')).click()
  await btn(T('accountImport.filter.duplicate')).click()
  await wait(300)
  await shot('07b-nhap-bang-loc')
  await page.keyboard.press('Escape')
  await wait(300)
  await shot('07c-nhap-chip-loc')
  await page.locator('.dialog-body .chips-clear').click()
  await wait(300)
})

await step('hộp nhập: nhập và tổng kết', async () => {
  await page
    .getByRole('button', {
      name: new RegExp(`^${T('accountImport.importButton_other', { count: '\\d+' })}$`),
    })
    .click()
  await page.getByText(T('accountImport.doneTitle')).waitFor({ timeout: 30000 })
  await wait(300)
  await shot('08-nhap-xong')
  await page
    .locator('.dialog-body')
    .last()
    .evaluate((el) => el.scrollTo(0, el.scrollHeight))
  await wait(200)
  await shot('09-nhap-tong-ket')
  await btn(T('accountImport.viewImported')).click()
  await wait(500)
  await shot('10-vua-nhap')
})

await step('cột Cookie mở hộp Cookie', async () => {
  await page
    .getByRole('button', { name: new RegExp(`^${T('accounts.openCookies', { name: '.*Hoa' })}`) })
    .first()
    .click()
  await wait(600)
  await shot('11-hop-cookie-tu-bang')
  await page.keyboard.press('Escape')
})

const accounts = await page.evaluate(() => window.api.listAccounts())
writeFileSync(
  join(outDir, `report-${lang}.json`),
  JSON.stringify(
    {
      report,
      accounts: accounts.map((a) => ({
        id: a.id,
        nickname: a.nickname,
        username: a.username,
        hasPassword: a.hasPassword,
      })),
    },
    null,
    2,
  ),
)
console.log(
  'accounts',
  accounts.map((a) => `${a.id}:${a.nickname}:${a.username}:${a.hasPassword}`).join(' | '),
)
await app.close()
const bad = report.filter((r) => r.problems?.length)
process.exit(bad.length > 0 ? 1 : 0)

// Theme Sáng, Tối, Hiện đại (docs/plans/theme.md): đổi theme ở Cài đặt trong app thật, chụp các màn chính,
// kiểm trang web có tối theo không, góc trang có bo không, theme có được nhớ khi mở lại không.
//
// Cách chạy (Linux, máy chủ thử):
//   npm run build && xvfb-run -a -s "-screen 0 2560x1720x24" node scripts/e2e/theme.mjs <thư-mục-ảnh>
// Tùy chọn: LANG_UI=en, THEMES=dark,light.
/* global window, document */
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const outDir = resolve(process.argv[2] ?? join(tmpdir(), 'tabby-theme'))
mkdirSync(outDir, { recursive: true })
const lang = process.env.LANG_UI === 'en' ? 'en' : 'vi'
const themes = (process.env.THEMES ?? 'modern,light,dark').split(',')
const words = JSON.parse(readFileSync(join(repo, `src/renderer/src/i18n/${lang}.json`), 'utf8'))
const T = (key) => key.split('.').reduce((o, p) => o[p], words)

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
}

const line = '<p style="height:14px;border-radius:7px;background:currentColor;opacity:.16;width:'
const site = createServer((_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>Trang thử</title><meta name="color-scheme" content="light dark">
<body style="font:16px sans-serif;margin:0;padding:48px 64px"><h1>Trang thử</h1>${line}70%">${line}84%">${line}56%">`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const home = `http://127.0.0.1:${site.address().port}/`

const userData = mkdtempSync(join(tmpdir(), 'tabby-theme-'))
const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const launch = async () => {
  const app = await electron.launch({
    // Playwright mặc định ép trang về sáng; null thì theo app.
    colorScheme: null,
    executablePath: electronPath(repo),
    args: [
      repo,
      `--user-data-dir=${userData}`,
      '--force-device-scale-factor=2',
      '--disable-gpu',
      '--password-store=basic',
      ...SANDBOX_ARGS,
    ],
    env,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(10_000)
  await passVault(page)
  return { app, page }
}

let { app, page } = await launch()
const wait = (ms) => page.waitForTimeout(ms)
const size = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, [w, h]) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setPosition(0, 0)
      win.setContentSize(w, h)
    },
    [w, h],
  )
  await wait(400)
}
let theme = 'modern'
const shot = (name, w = 1280, h = 800) =>
  execFileSync('import', [
    '-window',
    'root',
    '-crop',
    `${w * 2}x${h * 2}+0+0`,
    '+repage',
    join(outDir, `${name}-${theme}-${lang}.png`),
  ])
const pixel = (x, y) =>
  execFileSync('import', [
    '-window',
    'root',
    '-crop',
    `1x1+${Math.round(x * 2)}+${Math.round(y * 2)}`,
    '+repage',
    '-depth',
    '8',
    'rgb:-',
  ]).toString('hex')

const shownTheme = () => page.evaluate(() => document.documentElement.dataset.theme)
check('a new install starts with modern', (await shownTheme()) === 'modern')

const ids = await page.evaluate(
  async ({ home, names }) => {
    const kinds = [
      ['store', '#1677e0'],
      ['message-circle', '#1a8f4c'],
      ['clapperboard', '#e0457b'],
      ['mail', '#d98200'],
    ]
    const types = []
    for (const [i, [icon, color]] of kinds.entries()) {
      const type = await window.api.createAccountType({ name: names[i], homeUrl: home, color })
      await window.api.setAccountTypeIcon(type.id, `lucide:${icon}`)
      await window.api.setAccountTypeIconBg(type.id, color)
      types.push(type.id)
    }
    const labels = ['Shop quần áo', 'Shop giày', 'Kênh phụ', 'Bán sỉ', 'Chăm sóc khách', 'Kho hàng']
    const out = []
    for (const [i, nickname] of labels.entries())
      out.push(
        (
          await window.api.createAccount({
            typeId: types[i % 4],
            nickname,
            username: `ban${i + 1}@example.com`,
          })
        ).id,
      )
    return out
  },
  { home, names: ['Cửa hàng', 'Tin nhắn', 'Video', 'Thư'] },
)
if (lang === 'en') await page.evaluate(() => window.localStorage.setItem('tabby.language', 'en'))
await page.reload()
await page.waitForSelector('.sidebar-content')
await size(1280, 800)
for (const id of ids.slice(0, 5))
  await page.evaluate((id) => window.api.openTabInBackground(id), id)
await wait(1200)

const button = (key) => page.getByRole('button', { name: T(key), exact: true }).first()
const area = () =>
  page.locator('[data-testid="tab-area"]').evaluate((el) => {
    const r = el.getBoundingClientRect()
    return { x: r.x, y: r.y, width: r.width, height: r.height }
  })

for (theme of themes) {
  await button('activity.settings').click()
  await page.getByRole('radio', { name: T(`theme.${theme}`), exact: true }).click()
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, theme)
  await wait(300)
  shot('settings')
  await size(900, 600)
  shot('settings-small', 900, 600)
  await size(1280, 800)
  await page.keyboard.press('Escape')
  await wait(300)
  shot('intro')

  await page.evaluate((id) => window.api.openTab(id), ids[4])
  await page.locator('[data-testid="tab-area"]').waitFor()
  await wait(700)
  shot('page')
  const box = await area()
  const middle = pixel(box.x + box.width / 2, box.y + box.height - 40)
  const corner = pixel(box.x + 1, box.y + 1)
  check(`${theme}: the page corner is rounded`, corner !== middle, `${corner} ${middle}`)
  const dark = Number.parseInt(middle.slice(0, 2), 16) < 0x80
  check(
    `${theme}: web pages are ${theme === 'dark' ? 'dark' : 'light'}`,
    dark === (theme === 'dark'),
  )
  await size(900, 600)
  shot('page-small', 900, 600)
  await size(1280, 800)

  await page.keyboard.press('Control+k')
  await page.locator('dialog.palette').waitFor()
  await page.keyboard.type('shop')
  await wait(300)
  shot('palette')
  await page.keyboard.press('Escape')

  await page.locator('.picker-button').first().click()
  await wait(300)
  shot('picker')
  await page.keyboard.press('Escape')
  await page.locator('.account-row').nth(1).click({ button: 'right' })
  await wait(300)
  shot('sidebar-menu')
  await page.keyboard.press('Escape')

  await button('activity.accounts').click()
  await page.locator('.accounts-table').waitFor()
  await page.locator('.accounts-table tbody tr').nth(1).click()
  await page.locator('.accounts-table tbody tr').nth(2).click({ button: 'right' })
  await wait(300)
  shot('accounts')
  await page.keyboard.press('Escape')
  await size(900, 600)
  shot('accounts-small', 900, 600)
  await size(1280, 800)
  await button('activity.accounts').click()
  // Theme sau lại bắt đầu ở màn chào: đóng hết rồi mở lại ở nền.
  await page.evaluate(
    async (list) => {
      for (const id of list) await window.api.closeTab(id)
      for (const id of list) await window.api.openTabInBackground(id)
    },
    ids.slice(0, 5),
  )
  await wait(300)
}

await app.close()
;({ app, page } = await launch())
check('the theme is remembered', (await shownTheme()) === themes.at(-1), await shownTheme())
await app.close()
site.close()
console.log(failed === 0 ? `all good, screenshots in ${outDir}` : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

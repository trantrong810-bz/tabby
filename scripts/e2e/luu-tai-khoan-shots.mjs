// Ảnh của "Lưu tài khoản ở mọi tab": nút Lưu, ô tài khoản sau khi lưu, các hộp hỏi, Thùng rác; chạy kiểm
// tra bố cục ở mỗi ảnh.
//   xvfb-run -a -s "-screen 0 2800x2000x24" node scripts/e2e/luu-tai-khoan-shots.mjs <thư-mục-ảnh>
// Tùy chọn: LANG_UI=en, THEMES=modern,light,dark, SIZES=1280x860,900x600, SCALE=2,
// BEFORE=1 với TABBY_REPO=<bản cũ>: chỉ chụp những chỗ bản cũ có.
/* global window, document */
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { startFakeSites } from './fake-sites.mjs'
import { SANDBOX_ARGS, electronPath, passVault, mainWindow } from './helpers.mjs'
import { checkLayout } from './layout-checks.mjs'

const repo = resolve(process.env.TABBY_REPO ?? join(import.meta.dirname, '../..'))
const out = resolve(process.argv[2] ?? join(tmpdir(), 'luu-tai-khoan'))
mkdirSync(out, { recursive: true })
const before = process.env.BEFORE === '1'
const lang = process.env.LANG_UI === 'en' ? 'en' : 'vi'
const scale = Number(process.env.SCALE ?? 2)
const themes = (process.env.THEMES ?? 'modern').split(',')
const sizes = (process.env.SIZES ?? '1280x860,900x600')
  .split(',')
  .map((s) => s.split('x').map(Number))
const work = mkdtempSync(join(tmpdir(), 'tabby-luu-anh-'))
const site = await startFakeSites(work)
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${join(work, 'data')}`,
    '--disable-gpu',
    `--force-device-scale-factor=${scale}`,
    ...site.args,
    ...SANDBOX_ARGS,
  ],
  env: site.env,
})
const page = await mainWindow(app)
page.setDefaultTimeout(8000)
await passVault(page)
let problems = 0
const call = (method, ...args) =>
  page.evaluate(([method, args]) => window.api[method](...args), [method, args])
const tab = async (id) => (await call('listTabs')).tabs.find((t) => t.id === id)
const until = async (fn, ms = 9000) => {
  const end = Date.now() + ms
  while (!(await fn()) && Date.now() < end) await page.waitForTimeout(100)
}
const settled = (id) => until(async () => (await tab(id))?.pages.every((p) => !p.loading))
const openPage = async (id, url) => {
  await call('openPageFromInput', id, url)
  await until(async () => (await tab(id)).url === url)
  await settled(id)
}
const go = async (id, url) => {
  await call('navigateTab', id, url)
  await until(async () => (await tab(id)).url === url)
  await settled(id)
}
async function shot(name) {
  // Chuột ở lại chỗ vừa bấm sẽ làm nút khác đổi màu.
  await page.mouse.move(640, 1)
  for (const [w, h] of sizes) {
    await app.evaluate(
      ({ BrowserWindow }, [w, h]) => {
        const win = BrowserWindow.getAllWindows()[0]
        win.setPosition(0, 0)
        win.setContentSize(w, h)
      },
      [w, h],
    )
    await page.waitForTimeout(500)
    for (const theme of themes) {
      await call('setTheme', theme)
      await page.waitForTimeout(450)
      const size = `${w * scale}x${h * scale}+0+0`
      const file = join(out, `${name}-${lang}-${theme}-${w}.png`)
      execFileSync('import', ['-window', 'root', '-crop', size, '+repage', file])
      for (const problem of await checkLayout(page)) {
        problems++
        console.log(`✗ ${name} ${lang} ${theme} ${w}: ${problem}`)
      }
    }
  }
}
const save = () => page.locator('.save-account > button')
const confirm = () => page.locator('dialog[open] .dialog-footer button').last()
/** Bấm Lưu, chờ hộp hỏi, chụp; `then` là việc làm tiếp (mặc định đóng hộp). */
const ask = async (name, then = () => page.keyboard.press('Escape')) => {
  await save().click()
  await page.locator('dialog[open]').waitFor()
  await shot(name)
  await then()
  await until(async () => (await page.locator('dialog[open]').count()) === 0)
}

if (lang === 'en') await page.evaluate(() => localStorage.setItem('tabby.language', 'en'))
const types = await call('listAccountTypes')
const typeId = (name) => types.find((t) => t.name === name).id
const FB = 'https://www.facebook.com/'
const muse = await call('createAccount', { typeId: typeId('Muse'), nickname: 'Mèo' })
const old = await call('createAccount', { typeId: typeId('Facebook'), nickname: 'Cáo' })
await page.reload()
await page.waitForSelector('.open-blank')
await call('openTab', muse.id)
await until(async () => (await tab(muse.id))?.url === 'https://muse.ai/')
await settled(muse.id)
await openPage(muse.id, `${FB}groups`)
if (!before) await ask('12-chua-dang-nhap')
await go(muse.id, `${FB}groups?u=an`)
await shot('9-nut-luu')
if (!before) {
  await save().click()
  await until(async () => (await save().count()) === 0)
  await shot('24-da-luu')
  await openPage(muse.id, `${FB}shop`)
  await go(muse.id, `${FB}shop?u=binh`)
  await ask('18-canh-bao-chuyen', async () => {
    await confirm().click()
    await until(async () => (await call('listTabs')).activeId !== muse.id)
  })
  await shot('19-da-chuyen')
  await call('activateTab', muse.id)
  await settled(muse.id)
  await ask('14-dang-mo-noi-khac')
  const { tabs } = await call('listTabs')
  await call('closeTab', tabs.find((t) => t.id !== muse.id).id)
  await page.waitForTimeout(500)
  await ask('14a-da-co')
  await call('createAccountType', { name: 'Facebook Shop', homeUrl: FB })
  await page.reload()
  await page.waitForSelector('.open-blank')
  await call('activateTab', muse.id)
  await ask('8-chon-loai')
  await openPage(muse.id, 'https://thu.test/hop-thu')
  await ask('7-loai-moi', async () => {
    await confirm().click()
    await page.waitForFunction(() => document.querySelectorAll('dialog[open] select').length === 0)
    await shot('11-co-ve-chua')
    await page.keyboard.press('Escape')
  })
}
await call('removeAccount', old.id)
await call('removeAccountType', typeId('ChatGPT'))
await page.reload()
await page.waitForSelector('.open-blank')
await page.getByRole('button', { name: /^(Trash|Thùng rác)$/ }).click()
await page.locator('dialog[open]').waitFor()
await shot('thung-rac')
await app.close()
site.close()
console.log(problems ? `${problems} layout problems` : 'OK')
process.exit(problems ? 1 : 0)

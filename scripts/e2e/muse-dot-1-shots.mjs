/* global window */
// Ảnh màn Cài đặt › MCP cho AI có ô "Cho AI thao tác trên trang" (Muse đợt 1), vi/en, 1280×860 và
// 900×600, độ nét 2x. Chạy: npm run build && npm i --no-save playwright-core && node scripts/e2e/muse-dot-1-shots.mjs
import { _electron as electron } from 'playwright-core'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const out = join(repo, 'docs/screenshots/muse-dot-1')
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-muse1-shots-'))
const env = { ...process.env }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [repo, `--user-data-dir=${dataDir}`, '--force-device-scale-factor=2', ...SANDBOX_ARGS],
  env,
})
const page = await app.firstWindow()
await passVault(page)
await page.evaluate(async () => {
  const types = await window.api.listAccountTypes()
  const muse = types.find((t) => /muse/i.test(t.name))
  await window.api.createAccount({
    typeId: muse.id,
    nickname: 'Muse 1',
    username: 'muse1@x.vn',
  })
  await window.api.createAccount({ typeId: muse.id, nickname: 'Muse 2', username: null })
  await window.api.setAccountTypeMcp(muse.id, true)
  await window.api.setAccountTypePageControl(muse.id, true)
})
await page.reload()
await page.waitForSelector('.sidebar-content')

for (const lang of ['vi', 'en']) {
  if (lang === 'en') {
    await page.getByRole('button', { name: 'Cài đặt' }).click()
    await page.getByRole('button', { name: 'Chung' }).click()
    await page.selectOption('#language-select', 'en')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(300)
  }
  for (const [w, h] of [
    [1280, 860],
    [900, 600],
  ]) {
    await app.evaluate(
      ({ BrowserWindow }, size) => {
        BrowserWindow.getAllWindows()[0].setContentSize(size.w, size.h)
      },
      { w, h },
    )
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: lang === 'vi' ? 'Cài đặt' : 'Settings' }).click()
    await page.getByRole('button', { name: /MCP cho AI|MCP for AI/ }).click()
    await page.getByRole('tab', { name: /Tài khoản agent|Accounts the agent/ }).click()
    await page.locator('.mcp-scope').scrollIntoViewIfNeeded()
    await page.locator('.mcp-scope').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(out, `mcp-scope-${lang}-${w}.png`) })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
  }
}
await app.close()

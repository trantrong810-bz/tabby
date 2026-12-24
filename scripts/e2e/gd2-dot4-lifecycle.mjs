/* global window */
// GĐ 2 đợt 4: tab ngủ (đóng băng thật), đóng để trả RAM rồi tải lại khi bấm, ghim "luôn chạy",
// trần RAM và chế độ luân phiên. Trang thử chạy trên máy chủ http cục bộ; thư mục dữ liệu tạm.
// "Một phút" rút còn 2 giây, kiểm tra mỗi 0,5 giây, và RAM máy giả 1000 MB (chỉ khi chạy từ mã nguồn).
// Chạy trên Linux: npm run build && npm i --no-save playwright-core &&
//   xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/gd2-dot4-lifecycle.mjs /tmp/shots [vi|en]
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const outDir = process.argv[2] ?? tmpdir()
const lang = process.argv[3] ?? 'vi'
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-dot4-'))

// Trang thử: mỗi đường dẫn một trang.
const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(`<!doctype html><title>Trang ${req.url}</title><body><h1>Trang ${req.url}</h1>`)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`

const env = {
  ...process.env,
  TABBY_E2E_MINUTE_MS: '2000',
  TABBY_E2E_TICK_MS: '500',
  TABBY_E2E_TOTAL_MB: '100000',
  NO_PROXY: '127.0.0.1,localhost',
  no_proxy: '127.0.0.1,localhost',
}
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

let failures = 0
const check = async (name, fn) => {
  try {
    await fn()
    console.log(`PASS ${name}`)
  } catch (err) {
    failures++
    console.log(`FAIL ${name}: ${err.message}`)
  }
}

async function launch(totalMb) {
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: [repo, `--user-data-dir=${dataDir}`, '--force-device-scale-factor=2', ...SANDBOX_ARGS],
    env: { ...env, TABBY_E2E_TOTAL_MB: String(totalMb) },
  })
  app.process().stderr.on('data', (d) => {
    if (String(d).includes('[tabs]')) process.stderr.write(`main: ${d}`)
  })
  const page = await app.firstWindow()
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setPosition(0, 0)
    win.setContentSize(1280, 860)
  })
  await passVault(page)
  if (lang === 'en') {
    await page.evaluate(() => window.localStorage.setItem('tabby.language', 'en'))
    await page.reload()
    await page.waitForSelector('.sidebar-content')
  }
  return { app, page }
}

const statusOf = (page) =>
  page.evaluate(async () =>
    Object.fromEntries((await window.api.listTabs()).tabs.map((t) => [t.id, t.status])),
  )
const waitFor = async (page, predicate, timeout = 15_000) => {
  const start = Date.now()
  for (;;) {
    const s = await statusOf(page)
    if (predicate(s)) return s
    if (Date.now() - start > timeout) throw new Error(`timeout, last: ${JSON.stringify(s)}`)
    await page.waitForTimeout(250)
  }
}
/** Đọc biến của trang thử theo đường dẫn (main chạy JS trong trang). */
const pageVar = (app, path, expr) =>
  app.evaluate(
    ({ webContents }, { path, expr }) => {
      const wc = webContents.getAllWebContents().find((w) => w.getURL().endsWith(path))
      return wc ? wc.executeJavaScript(expr) : null
    },
    { path, expr },
  )

// --- Lần 1: ngủ, đóng, tải lại, ghim -------------------------------------------------------------
let { app, page } = await launch(100_000)
const shot = (name) => page.screenshot({ path: join(outDir, `${name}-${lang}.png`) })
const ids = await page.evaluate(async (base) => {
  const type = await window.api.createAccountType({ name: 'Trang thử', homeUrl: `${base}/` })
  const out = []
  for (const n of ['a', 'b', 'c', 'd']) {
    const acc = await window.api.createAccount({ typeId: type.id, nickname: `Tài khoản ${n}` })
    await window.api.updateAccountType(type.id, { homeUrl: `${base}/${n}` })
    out.push(acc.id)
  }
  // Ngủ sau 1 "phút" (2 giây), đóng sau 3 (6 giây).
  await window.api.setTabLifecycle({
    sleepAfterMinutes: 1,
    closeAfterMinutes: 3,
    ramCapPercent: 50,
    rotationMinutes: 1,
  })
  return out
}, base)
const [A, B, C, D] = ids
// Mỗi tài khoản mở trang riêng: sửa trang chủ loại trước mỗi lần mở.
for (const [id, n] of [
  [A, 'a'],
  [B, 'b'],
  [C, 'c'],
]) {
  await page.evaluate(
    async ({ base, n }) => {
      const type = (await window.api.listAccountTypes()).find((t) => t.name === 'Trang thử')
      await window.api.updateAccountType(type.id, { homeUrl: `${base}/${n}` })
    },
    { base, n },
  )
  await page.evaluate((id) => window.api.openTab(id), id)
  await page.waitForTimeout(400)
}

await check('background tabs fall asleep after X and the viewed tab stays active', async () => {
  const s = await waitFor(page, (s) => s[A] === 'sleeping' && s[B] === 'sleeping')
  assert.equal(s[C], 'active')
})
await shot('01-tab-ngu')

// Đóng băng thật được kiểm ở gd2-dot4-freeze.mjs (Playwright giả lập trang luôn "visible" nên
// Chromium không đóng băng trang khi chạy qua Playwright).
await check('a sleeping tab wakes and runs again when clicked', async () => {
  await page.evaluate((id) => window.api.activateTab(id), B)
  await waitFor(page, (s) => s[B] === 'active')
  assert.equal(await pageVar(app, '/b', 'location.pathname'), '/b')
})

await check('idle tabs close after Y but stay in the list, and reload on click', async () => {
  const s = await waitFor(page, (s) => s[A] === 'unloaded')
  assert.equal(s[B], 'active')
  await page.waitForTimeout(5_500) // lần đo RAM kế tiếp
  const procs = await page.evaluate(async () => (await window.api.getMetrics())?.tabs.length)
  assert.ok(procs <= 2, `closed tab should not keep a process (tabs measured: ${procs})`)
  await shot('02-tab-dong')
  await page.evaluate((id) => window.api.activateTab(id), A)
  await waitFor(page, (s) => s[A] === 'active')
  await page.waitForTimeout(500)
  assert.equal(await pageVar(app, '/a', 'location.pathname'), '/a')
})

await check('pinning wakes an account and it never sleeps or closes', async () => {
  assert.notEqual((await statusOf(page))[C], 'running')
  await page.evaluate((id) => window.api.setAccountLifecycle(id, { alwaysOn: true }), C)
  await page.waitForTimeout(8_000)
  const s = await statusOf(page)
  assert.equal(s[C], 'running')
})

await check('pinning an account without a tab opens it in the background', async () => {
  await page.evaluate(
    async ({ base }) => {
      const type = (await window.api.listAccountTypes()).find((t) => t.name === 'Trang thử')
      await window.api.updateAccountType(type.id, { homeUrl: `${base}/d` })
    },
    { base },
  )
  await page.evaluate((id) => window.api.setAccountLifecycle(id, { alwaysOn: true }), D)
  const s = await waitFor(page, (s) => s[D] === 'running')
  assert.equal(s[A], 'active')
})
await page.reload()
await page.waitForSelector('.sidebar-content')
await shot('03-luon-chay')

// Ảnh: Cài đặt > Tab và RAM; hộp sửa tài khoản.
await page.getByRole('button', { name: lang === 'en' ? 'Settings' : 'Cài đặt' }).click()
await page.getByRole('button', { name: lang === 'en' ? 'Tabs and RAM' : 'Tab và RAM' }).click()
await page.waitForSelector('.tab-settings-form')
await shot('04-cai-dat-tab')
await page.keyboard.press('Escape')
// Màn khóa của lần mở sau phải là tiếng Việt (passVault tìm theo chữ tiếng Việt).
await page.evaluate(() => window.localStorage.setItem('tabby.language', 'vi'))
await app.close()

// --- Lần 2: trần RAM nhỏ (RAM máy giả 1000 MB, trần 10%) → luân phiên -----------------------------
;({ app, page } = await launch(1000))
await check('always-on accounts open by themselves after unlock', async () => {
  await waitFor(page, (s) => s[C] !== undefined && s[D] !== undefined)
})
await page.evaluate(() =>
  window.api.setTabLifecycle({
    sleepAfterMinutes: 1,
    closeAfterMinutes: 3,
    ramCapPercent: 10,
    rotationMinutes: 1,
  }),
)
await page.evaluate((id) => window.api.openTab(id), A)

await check('over the RAM cap, always-on accounts take turns (rotation)', async () => {
  const seen = { [C]: new Set(), [D]: new Set() }
  const start = Date.now()
  while (Date.now() - start < 20_000) {
    const s = await statusOf(page)
    seen[C].add(s[C])
    seen[D].add(s[D])
    await page.waitForTimeout(200)
  }
  for (const id of [C, D]) {
    assert.ok(seen[id].has('unloaded'), `${id} should wait its turn: ${[...seen[id]]}`)
    assert.ok(seen[id].has('running'), `${id} should get a turn: ${[...seen[id]]}`)
  }
  assert.equal((await statusOf(page))[A], 'active')
})
await page.getByRole('button', { name: lang === 'en' ? 'Settings' : 'Cài đặt' }).click()
await page.getByRole('button', { name: lang === 'en' ? 'RAM usage' : 'Đo RAM' }).click()
await page.waitForTimeout(6_000)
await check('the RAM screen shows the limit and that rotation is on', async () => {
  assert.ok(await page.locator('.metrics-panel .notice-warning').isVisible())
})
await shot('05-do-ram-luan-phien')
await page.keyboard.press('Escape')
await page.waitForTimeout(300)
await shot('06-cho-luot')

await app.close()
server.close()
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)

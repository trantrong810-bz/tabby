/* global window */
// GĐ 2 đợt 6: tải file. Mọi tab tự lưu vào thư mục Tabby (ở đây là thư mục tạm qua
// TABBY_E2E_DOWNLOADS_DIR, chỉ khi chạy từ mã nguồn), tên `ID_tên gốc`, trùng thì thêm (1);
// danh sách tải chung: tạm dừng/tiếp tục/hủy, file chạy được phải xác nhận, lượt dở khi tắt app = lỗi.
// Chạy trên Linux: npm run build &&
//   xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/gd2-dot6-downloads.mjs [vi|en]
// Có SHOTS=<thư mục> thì chụp ảnh.
import { _electron as electron } from 'playwright-core'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const lang = process.argv[2] ?? 'vi'
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-dot6-'))
const dlDir = mkdtempSync(join(tmpdir(), 'tabby-dot6-dl-'))

const SLOW_SIZE = 4 * 1024 * 1024
const server = createServer((req, res) => {
  const attach = (name, type, body) => {
    res.writeHead(200, {
      'content-type': type,
      'content-disposition': `attachment; filename="${name}"`,
      'content-length': String(body.length),
    })
    res.end(body)
  }
  if (req.url === '/f/hoadon.pdf') return attach('hoadon.pdf', 'application/pdf', '%PDF-1.4 thu')
  if (req.url === '/f/setup.exe')
    return attach('setup.exe', 'application/octet-stream', 'MZ not a real program')
  if (req.url === '/slow') {
    // 4 MB, 32 KB mỗi 100 ms (~13 giây): đủ lâu để tạm dừng, tiếp tục, hủy.
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="lon.bin"',
      'content-length': String(SLOW_SIZE),
    })
    let sent = 0
    const timer = setInterval(() => {
      if (res.destroyed || sent >= SLOW_SIZE) {
        clearInterval(timer)
        if (!res.destroyed) res.end()
        return
      }
      const chunk = Buffer.alloc(Math.min(32 * 1024, SLOW_SIZE - sent), 1)
      sent += chunk.length
      res.write(chunk)
    }, 100)
    req.on('close', () => clearInterval(timer))
    return
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end('<!doctype html><title>Trang tải</title><body><h1>Trang tải file</h1>')
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`

const env = {
  ...process.env,
  TABBY_E2E_DOWNLOADS_DIR: dlDir,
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

async function launch() {
  const app = await electron.launch({
    executablePath: electronPath(repo),
    args: [repo, `--user-data-dir=${dataDir}`, '--force-device-scale-factor=2', ...SANDBOX_ARGS],
    env,
  })
  const page = await app.firstWindow()
  page.setDefaultTimeout(8000)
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

const T =
  lang === 'en'
    ? {
        button: /^Downloads/,
        open: 'Open file',
        pause: 'Pause',
        resume: 'Resume',
        cancel: 'Cancel download',
        confirmTitle: 'Open an executable file?',
        cancelBtn: 'Cancel',
        close: 'Close downloads',
      }
    : {
        button: /^Tải về/,
        open: 'Mở file',
        pause: 'Tạm dừng',
        resume: 'Tiếp tục',
        cancel: 'Hủy tải',
        confirmTitle: 'Mở file chạy được?',
        cancelBtn: 'Hủy',
        close: 'Đóng danh sách tải',
      }

/** Bấm một link tải trong trang web của tab (như người dùng bấm). */
const clickLink = (app, path) =>
  app.evaluate(
    ({ webContents }, { path }) => {
      const wc = webContents.getAllWebContents().find((w) => w.getURL().includes('/trang'))
      return wc.executeJavaScript(
        `(() => { const a = document.createElement('a'); a.href = ${JSON.stringify(path)}; document.body.append(a); a.click(); return true })()`,
      )
    },
    { path },
  )
const list = (page) => page.evaluate(() => window.api.listDownloads())
const waitList = async (page, predicate, timeout = 15_000) => {
  const start = Date.now()
  for (;;) {
    const l = await list(page)
    if (predicate(l)) return l
    if (Date.now() - start > timeout) throw new Error(`timeout, last: ${JSON.stringify(l)}`)
    await page.waitForTimeout(200)
  }
}
const byName = (l, name) => l.find((d) => d.fileName === name)

// --- Lần 1 -----------------------------------------------------------------------------------
let { app, page } = await launch()
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}-${lang}.png`) })
}
const id = await page.evaluate(async (base) => {
  const type = await window.api.createAccountType({ name: 'Trang tải', homeUrl: `${base}/trang` })
  const acc = await window.api.createAccount({
    typeId: type.id,
    nickname: 'Shop',
    username: 'a@x.vn',
  })
  await window.api.openTab(acc.id)
  return acc.id
}, base)
await page.waitForTimeout(1000)

await check('a download is saved to the Tabby folder as ID_name without a dialog', async () => {
  await clickLink(app, '/f/hoadon.pdf')
  const l = await waitList(page, (l) => byName(l, `${id}_hoadon.pdf`)?.state === 'completed')
  const d = byName(l, `${id}_hoadon.pdf`)
  assert.equal(d.accountId, id)
  assert.match(d.accountLabel, new RegExp(`^#${id} \\(Shop\\) - a@x.vn$`))
  assert.equal(d.host, new URL(base).host)
  assert.equal(readFileSync(join(dlDir, `${id}_hoadon.pdf`), 'utf8'), '%PDF-1.4 thu')
})

await check('the same file again gets " (1)"', async () => {
  await clickLink(app, '/f/hoadon.pdf')
  await waitList(page, (l) => byName(l, `${id}_hoadon (1).pdf`)?.state === 'completed')
  assert.ok(existsSync(join(dlDir, `${id}_hoadon (1).pdf`)))
})

await check(
  'a running download shows in the sidebar and can be paused, resumed and cancelled',
  async () => {
    await clickLink(app, '/slow')
    await waitList(page, (l) => byName(l, `${id}_lon.bin`)?.receivedBytes > 0)
    const button = page.locator('.activity-bar').getByRole('button', { name: T.button })
    assert.equal(await page.locator('.activity-badge').textContent(), '1')
    await button.click()
    const row = page.locator('.downloads-row', { hasText: `${id}_lon.bin` })
    await row.getByRole('button', { name: T.pause }).click()
    await waitList(page, (l) => byName(l, `${id}_lon.bin`)?.state === 'paused')
    const paused = byName(await list(page), `${id}_lon.bin`).receivedBytes
    await page.waitForTimeout(800)
    assert.equal(byName(await list(page), `${id}_lon.bin`).receivedBytes, paused, 'paused')
    await shot('01-danh-sach-tai')
    await row.getByRole('button', { name: T.resume }).click()
    await waitList(page, (l) => byName(l, `${id}_lon.bin`)?.receivedBytes > paused)
    await row.getByRole('button', { name: T.cancel }).click()
    await waitList(page, (l) => byName(l, `${id}_lon.bin`)?.state === 'cancelled')
    await page.locator('.activity-badge').waitFor({ state: 'detached', timeout: 3000 })
    assert.ok(
      !readdirSync(dlDir).some((f) => f.startsWith(`${id}_lon.bin`)),
      'partial file removed',
    )
  },
)

await check('an executable file needs confirmation before opening', async () => {
  await clickLink(app, '/f/setup.exe')
  await waitList(page, (l) => byName(l, `${id}_setup.exe`)?.state === 'completed')
  const row = page.locator('.downloads-row', { hasText: `${id}_setup.exe` })
  await row.getByRole('button', { name: T.open }).click()
  const confirm = page.getByRole('dialog', { name: T.confirmTitle })
  await confirm.waitFor()
  await shot('02-xac-nhan-file-chay-duoc')
  await confirm.getByRole('button', { name: T.cancelBtn }).click()
  // Gọi thẳng mà không xác nhận thì main từ chối.
  const err = await page.evaluate(async (name) => {
    const d = (await window.api.listDownloads()).find((x) => x.fileName === name)
    try {
      await window.api.openDownload(d.id)
      return null
    } catch (e) {
      return String(e)
    }
  }, `${id}_setup.exe`)
  assert.match(err ?? '', /confirmation/)
})

await check('closing the app mid-download leaves it as failed after restart', async () => {
  await clickLink(app, '/slow')
  await waitList(page, (l) => l[0]?.fileName === `${id}_lon.bin` && l[0].state === 'progressing')
  await page.getByRole('button', { name: T.close }).click()
  // Màn khóa lần sau phải là tiếng Việt (passVault tìm nhãn tiếng Việt); launch() đặt lại en.
  await page.evaluate(() => window.localStorage.setItem('tabby.language', 'vi'))
  await app.close()
  ;({ app, page } = await launch())
  const l = await list(page)
  assert.equal(l[0].fileName, `${id}_lon.bin`)
  assert.equal(l[0].state, 'interrupted')
  assert.equal(l.length, 5)
  await page.locator('.activity-bar').getByRole('button', { name: T.button }).click()
  await page.locator('.downloads-row').first().waitFor()
  await shot('03-sau-khi-mo-lai')
})

await app.close()
server.close()
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)

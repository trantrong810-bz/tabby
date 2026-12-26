// Trang phía sau vẫn chạy khi mở bảng chọn, hộp thoại; bảng lọc thanh bên nền đặc (docs/plans/trang-phia-sau.md).
//   npm run build && xvfb-run -a -s "-screen 0 1400x1000x24" node scripts/e2e/trang-phia-sau.mjs
// SHOTS=<thư mục> để chụp cả cửa sổ (cần `import` của ImageMagick), gồm cả trang web.
/* global window, document, getComputedStyle */
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
let failed = 0
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${ok || detail === '' ? '' : `: ${detail}`}`)
  if (!ok) failed++
}

// Nền trang nói đang xem trang nào; ô đếm chạy theo từng khung hình.
const COLORS = { a: [37, 88, 184], b: [200, 60, 60] }
const site = createServer((req, res) => {
  const c = COLORS[req.url[1]] ?? COLORS.a
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>Trang ${req.url}</title>
<style>body{margin:0;background:rgb(${c});color:#fff;font:24px sans-serif;padding:40px}</style>
<h1>Trang web đang mở</h1><p>Khung hình <b id="n">0</b></p>
<script>let n=0;(function f(){document.getElementById('n').textContent=++n;requestAnimationFrame(f)})();window.count=()=>n</script>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${site.address().port}/`

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-phia-sau-'))}`,
    '--disable-gpu',
    '--password-store=basic',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
const size = async (w, h) => {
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
let width = 1280
let height = 800
const shot = (name) => {
  if (!shots) return
  const crop = `${width}x${height}+0+0`
  const file = join(shots, `${name}.png`)
  execFileSync('import', ['-window', 'root', '-crop', crop, '+repage', file])
}
await size(width, height)
const [a, b] = await page.evaluate(async (base) => {
  const type = await window.api.createAccountType({ name: 'Trang thử', homeUrl: `${base}a` })
  const other = await window.api.createAccountType({ name: 'Trang khác', homeUrl: `${base}b` })
  const one = await window.api.createAccount({ typeId: type.id, nickname: 'Shop A' })
  const two = await window.api.createAccount({ typeId: other.id, nickname: 'Shop B' })
  // Có mật khẩu thì thanh địa chỉ mới có nút Đăng nhập.
  await window.api.setAccountSecrets(one.id, { password: 'mat-khau-gia' })
  return [one.id, two.id]
}, base)
await page.reload()
await page.waitForSelector('.open-blank')
await page.evaluate((id) => window.api.openTab(id), a)
await page.waitForTimeout(2000)

/** Trang web đang hiện thật (WebContentsView) hay không, và số khung hình nó đã chạy. */
const view = (path = 'a') =>
  app.evaluate(async ({ BrowserWindow }, url) => {
    const views = BrowserWindow.getAllWindows()[0].contentView.children
    const v = views.find((c) => c.webContents?.getURL() === url)
    return { visible: v.getVisible(), n: await v.webContents.executeJavaScript('count()') }
  }, base + path)
/** Hình đang chiếu: có hình không, màu góc dưới trái, số khung hình trong nửa giây. */
const mirror = () =>
  page.evaluate(async () => {
    const video = document.querySelector('.page-mirror')
    if (!video?.srcObject) return { on: false }
    let frames = 0
    let going = true
    const tick = () => {
      frames++
      if (going) video.requestVideoFrameCallback(tick)
    }
    video.requestVideoFrameCallback(tick)
    await new Promise((r) => setTimeout(r, 500))
    going = false
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0)
    const color = [...ctx.getImageData(20, canvas.height - 40, 1, 1).data].slice(0, 3)
    const box = video.getBoundingClientRect()
    return {
      on: true,
      frames,
      color,
      size: [canvas.width, canvas.height],
      box: [box.width, box.height],
    }
  })
// Hình chiếu đi qua bộ đổi màu của video nên màu lệch vài đơn vị.
const near = (color, want) => color?.every((c, i) => Math.abs(c - want[i]) < 24) === true

const toolbar = page.locator('.toolbar')
const covers = {
  'tai-khoan': () => page.locator('.picker-button').first().click(),
  proxy: () => page.getByRole('button', { name: /^Proxy của trình duyệt này/ }).click(),
  cookie: () => toolbar.getByRole('button', { name: /cookie/i }).click(),
  'dang-nhap': () => page.locator('.credential-button').click(),
  'tim-nhanh': () => page.locator('.sidebar').getByText('Tìm nhanh').click(),
  'cai-dat': () => page.getByRole('button', { name: 'Cài đặt' }).click(),
}
shot('0-binh-thuong')
for (const [name, open] of Object.entries(covers)) {
  await open()
  // Từ lúc bấm tới lúc bảng hiện ra (trang thật ẩn đi).
  const since = Date.now()
  while ((await view()).visible && Date.now() - since < 2000) await page.waitForTimeout(10)
  const waited = Date.now() - since
  const before = await view()
  const m = await mirror()
  const after = await view()
  check(
    `${name}: the page behind is shown live`,
    m.on && near(m.color, COLORS.a),
    JSON.stringify(m),
  )
  check(`${name}: it keeps moving`, m.frames >= 8 && after.n > before.n + 10, JSON.stringify(m))
  check(`${name}: opens without a wait`, !before.visible && waited < 400, `${waited} ms`)
  check(
    `${name}: the picture fits the page area`,
    m.on && m.size.every((v, i) => Math.abs(v - m.box[i]) <= 2),
    JSON.stringify(m),
  )
  shot(`2-${name}`)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  check(`${name}: closing brings the real page back`, (await view()).visible)
  check(`${name}: and stops the picture`, !(await mirror()).on)
}

// Đổi trình duyệt lúc đang có hộp thoại (AI, phím tắt): hình đi theo trang mới.
await page.evaluate((id) => window.api.openTab(id), b)
await page.waitForTimeout(1500)
await covers.cookie()
await page.waitForTimeout(500)
const other = await mirror()
check('another account shows its own page', near(other.color, COLORS.b), JSON.stringify(other))
await page.keyboard.press('Escape')
await page.waitForTimeout(500)
// Hộp Cookie tự đóng khi đổi trình duyệt; Cài đặt thì không.
await covers['cai-dat']()
await page.waitForTimeout(500)
await page.evaluate((id) => window.api.openTab(id), a)
await page.waitForTimeout(800)
const followed = await mirror()
check(
  'the picture follows the page viewed',
  near(followed.color, COLORS.a),
  JSON.stringify(followed),
)
await page.keyboard.press('Escape')
await page.waitForTimeout(500)

// Đóng mở thật nhanh: không kẹt ở trạng thái ẩn hay còn hình cũ.
for (let i = 0; i < 6; i++) {
  await covers['tai-khoan']()
  await page.waitForTimeout(i * 25)
  await page.keyboard.press('Escape')
}
await page.waitForTimeout(700)
check('opening and closing fast leaves the real page', (await view()).visible)
check('and no picture running', !(await mirror()).on)

// Trang của tài khoản không xin được hình của trang khác.
const asked = await app.evaluate(async ({ BrowserWindow }, url) => {
  const views = BrowserWindow.getAllWindows()[0].contentView.children
  const wc = views.find((c) => c.webContents?.getURL() === url).webContents
  return wc.executeJavaScript(
    `navigator.mediaDevices.getDisplayMedia({video:true}).then(()=>'ok',(e)=>e.name)`,
    true,
  )
}, `${base}a`)
check('a web page cannot capture anything', asked !== 'ok', asked)

// Bảng lọc thanh bên: nền đặc ở cả ba theme.
for (const theme of ['modern', 'light', 'dark']) {
  await page.evaluate((t) => window.api.setTheme(t), theme)
  await page.waitForTimeout(300)
  await page.locator('.filter-button').click()
  await page.waitForTimeout(200)
  const bg = await page
    .locator('.filter-panel')
    .evaluate((e) => getComputedStyle(e).backgroundColor)
  check(`${theme}: the filter panel is opaque`, /^rgb\(/.test(bg), bg)
  shot(`1-loc-${theme}`)
  await page.getByRole('button', { name: 'Luôn chạy' }).click()
  shot(`1-loc-chon-${theme}`)
  await page.getByRole('button', { name: 'Luôn chạy', pressed: true }).click()
  await page.keyboard.press('Escape')
}
await page.evaluate(() => window.api.setTheme('modern'))
width = 900
height = 600
await size(width, height)
await covers.proxy()
await page.waitForTimeout(500)
check('small window: live page too', near((await mirror()).color, COLORS.a))
shot('3-cua-so-nho-proxy')
await page.keyboard.press('Escape')

await app.close()
site.close()
console.log(failed === 0 ? 'ok' : `${failed} failed`)
process.exit(failed === 0 ? 0 : 1)

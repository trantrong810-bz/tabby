/* global window */
// Menu chuột phải trong trang web trên app thật (docs/plans/menu-chuot-phai-trong-trang.md): chuột và phím
// thật bằng xdotool, chọn mục bằng phím mũi tên. Chỉ chạy trên Linux: npm run build, cài xdotool, openbox,
// imagemagick, rồi
//   xvfb-run -a -s "-screen 0 1280x860x24" node scripts/e2e/menu-chuot-phai.mjs
// SHOTS=<thư mục> để lưu ảnh, THEME=light|dark|modern, LANG_UI=en, SIZE=900x600.
import { _electron as electron } from 'playwright-core'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const dlDir = mkdtempSync(join(tmpdir(), 'tabby-menu-dl-'))
const env = {
  ...process.env,
  TABBY_E2E_PLAIN_OS_KEY: '1',
  TABBY_E2E_FORCE_PIN: '1',
  TABBY_E2E_DOWNLOADS_DIR: dlDir,
}
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE

const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` ${JSON.stringify(detail)}`}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function waitFor(fn, ms = 6000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await fn()) return true
  return false
}

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="140"><rect width="240" height="140" rx="12" fill="#2f6fed"/><text x="60" y="80" font-size="24" fill="white">Ảnh thử</text></svg>`
// Đầu trang, thực đơn, quảng cáo phải mất đi ở chế độ đọc. Trang chặn Trusted Types như Google, Facebook.
const ARTICLE = `<!doctype html><html lang="vi"><title>Chợ nổi Cái Răng vào mùa Tết</title>
<meta http-equiv="Content-Security-Policy" content="require-trusted-types-for 'script'">
<meta name="author" content="Lan Anh"><meta property="og:site_name" content="Báo Miền Tây">
<body style="font:15px/1.5 sans-serif;margin:0"><nav style="background:#b91c1c;color:#fff;padding:12px"><a href="/a">Trang chủ</a> <a href="/b">Thể thao</a> <a href="/c">Giải trí</a></nav>
<div style="display:flex;gap:24px;padding:24px"><article style="flex:1"><h1 id="tieu-de">Chợ nổi Cái Răng vào mùa Tết</h1>
<p>${'Từ tờ mờ sáng, hàng trăm chiếc ghe chở đầy hoa, trái cây và bánh tét đã neo kín một khúc sông Cần Thơ. Người mua gọi, người bán đáp, tiếng máy nổ hòa cùng tiếng cười. '.repeat(2)}</p>
<figure><img src="/anh.svg" width="480" height="280"><figcaption>Ghe hoa cập bến lúc năm giờ sáng</figcaption></figure>
<p>${'Theo các tiểu thương, năm nay lượng khách tăng rõ so với năm trước, nhất là khách đi theo gia đình. Nhiều ghe bán hết hàng trước tám giờ. '.repeat(3)}</p>
<p>Xem thêm <a href="/lich-cho">lịch họp chợ trong tháng</a> để sắp xếp chuyến đi.</p>
<p>${'Chính quyền thành phố cho biết sẽ thêm bến đỗ và đèn chiếu sáng để khách lên xuống ghe an toàn hơn. '.repeat(3)}</p></article>
<aside style="width:220px;background:#fde68a;padding:16px">QUẢNG CÁO<br>Giảm giá 50%</aside></div>
<script>window.xong = 1</script></body>`
const server = createServer((req, res) => {
  if (req.url === '/anh.svg') {
    res.setHeader('Content-Type', 'image/svg+xml')
    return res.end(SVG)
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  if (req.url === '/bai-viet') return res.end(ARTICLE)
  // /rieng tự dùng Ctrl+S như Google Docs.
  const own =
    req.url === '/rieng'
      ? `<script>addEventListener('keydown', (e) => { if (e.ctrlKey && e.key === 's') { e.preventDefault(); document.title = 'lưu riêng' } })</script>`
      : ''
  res.end(`<!doctype html><title>Trang ${req.url.slice(1) || 'chủ'}</title>${own}
<body style="font:16px/1.7 sans-serif;margin:32px;max-width:640px"><h1>Đơn hàng hôm nay</h1>
<p id="text">Khách đã <span id="word">thanh toán</span> và chờ giao hàng.</p>
<p><a id="link" href="/chi-tiet">Xem chi tiết đơn hàng</a></p>
<p><img id="image" src="/anh.svg" width="240" height="140"></p>
<p><input id="box" value="Ghi chú cho shipper" style="font:inherit;padding:8px;width:300px"></p></body>`)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}/`

const wm = spawn('openbox', { stdio: 'ignore' })
await sleep(500)
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-menu-'))}`,
    '--disable-gpu',
    '--password-store=basic',
    ...SANDBOX_ARGS,
  ],
  env,
  // Playwright mặc định ép mọi trang sang giao diện sáng.
  colorScheme: null,
})
const page = await app.firstWindow()
await passVault(page)
const [width, height] = (process.env.SIZE ?? '1280x860').split('x').map(Number)
await app.evaluate(
  ({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows()[0]
    win.setBounds({ x: 0, y: 0, ...size })
    win.focus()
  },
  { width, height },
)
await page.evaluate(
  async ([homeUrl, theme]) => {
    const { id } = await window.api.createAccountType({ name: 'Shop', homeUrl, color: '#1877f2' })
    await window.api.createAccount({ typeId: id, nickname: 'Shop A' })
    if (theme) await window.api.setTheme(theme)
  },
  [base, process.env.THEME ?? null],
)
if (process.env.LANG_UI === 'en')
  await page.evaluate(() => localStorage.setItem('tabby.language', 'en'))
await page.reload()
await page.waitForSelector('.sidebar-content')
const id = await page.evaluate(async () => {
  const [account] = await window.api.listAccounts()
  await window.api.openTab(account.id)
  return account.id
})
const tab = () =>
  page.evaluate(async () => {
    const { tabs, activeId } = await window.api.listTabs()
    return tabs.find((t) => t.id === activeId) ?? null
  })
const paths = async () => (await tab()).pages.map((p) => p.url.replace(base, '/'))
await waitFor(async () => (await tab())?.url === base && !(await tab()).loading)
await sleep(500)

const xdo = async (...args) => {
  execFileSync('xdotool', args.map(String))
  await sleep(250)
}
const key = (...combos) => xdo('key', '--clearmodifiers', '--delay', '60', ...combos)
const shot = async (name) => {
  if (!shots) return
  await sleep(400)
  execFileSync('import', ['-window', 'root', join(shots, name)])
}
/** Chạy script trong trang đang hiện. */
const inPage = (code, url = base) =>
  app.evaluate(
    ({ webContents }, [script, at]) =>
      webContents
        .getAllWebContents()
        .find((wc) => wc.getURL() === at)
        .executeJavaScript(script),
    [code, url],
  )
/** Chuột phải vào giữa phần tử, như người dùng. */
const rightClick = async (selector, url = base) => {
  const rect = await inPage(
    `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`,
    url,
  )
  const origin = await app.evaluate(({ BrowserWindow }, at) => {
    // Cửa sổ mã nguồn không chứa trang con nào.
    const win = BrowserWindow.getAllWindows().find((w) => w.contentView.children.length > 0)
    const view = win.contentView.children.find((v) => v.webContents?.getURL() === at)
    const content = win.getContentBounds()
    const area = view.getBounds()
    return [content.x + area.x, content.y + area.y]
  }, url)
  await xdo('mousemove', Math.round(origin[0] + rect[0]), Math.round(origin[1] + rect[1]))
  await xdo('click', 3)
  await sleep(300)
}
/** Chọn mục thứ n (đếm cả mục mờ? không: phím mũi tên bỏ qua mục mờ). */
const choose = (n) => key(...Array(n).fill('Down'), 'Return')
const saved = () => readdirSync(dlDir).sort()

// 1. Chỗ trống: menu của trang, chọn "Lưu trang".
await rightClick('h1')
await shot('1-trang.png')
await key('Escape')
await rightClick('h1')
await choose(2)
const FILE = `${id}_Trang chủ.mhtml`
check(
  '1 saves the page into the Tabby folder',
  await waitFor(() => existsSync(join(dlDir, FILE))),
  saved(),
)
const entry = () => page.evaluate(async () => (await window.api.listDownloads())[0])
check(
  '1 lists it as a finished download',
  await waitFor(async () => (await entry())?.state === 'completed'),
  await entry(),
)
check(
  '1 the file holds the page with its picture',
  /anh\.svg/.test(readFileSync(join(dlDir, FILE), 'latin1')),
)

// 2. Link: tab nền, cùng tài khoản.
await rightClick('#link')
await shot('2-link.png')
await choose(1)
check(
  '2 opens the link behind the page',
  await waitFor(async () => (await paths()).includes('/chi-tiet')),
  await paths(),
)
check('2 stays on the page', (await tab()).url === base)

// 3. Ảnh: lưu.
await rightClick('#image')
await shot('3-anh.png')
await choose(2)
check('3 saves the image', await waitFor(() => existsSync(join(dlDir, `${id}_anh.svg`))), saved())

// 4. Chữ đang chọn (chỉ xem menu: tìm và dịch cần mạng).
await inPage(`getSelection().selectAllChildren(document.querySelector('#word'))`)
await rightClick('#word')
await shot('4-chu.png')
await choose(1)
const copied = () => app.evaluate(({ clipboard }) => clipboard.readText())
check(
  '4 copies the selected text',
  await waitFor(async () => (await copied()) === 'thanh toán'),
  await copied(),
)

// 5. Ô nhập: dán.
await inPage(`document.querySelector('#box').select()`)
await rightClick('#box')
await shot('5-o-nhap.png')
await key('Escape')
await key('ctrl+a')
await rightClick('#box')
// Không có gì để hoàn tác: Cắt, Chép, Dán.
await choose(3)
const box = () => inPage(`document.querySelector('#box').value`)
check(
  '5 pastes over the selected text',
  await waitFor(async () => (await box()).includes('thanh toán')),
  await box(),
)

// Trang có Ctrl+S riêng thì trang dùng, Tabby không lưu.
const own = `${base}rieng`
await page.evaluate(([to, url]) => window.api.openPageFromInput(to, url), [id, own])
await waitFor(async () => (await tab()).url === own && !(await tab()).loading)
await inPage('window.focus()', own)
const before = saved().length
await key('ctrl+s')
await sleep(1000)
check(
  '5 a page with its own Ctrl+S keeps it',
  (await inPage('document.title', own)) === 'lưu riêng' && saved().length === before,
  saved(),
)
await page.evaluate(([to, url]) => window.api.openPageFromInput(to, url), [id, base])
await waitFor(async () => (await tab()).url === base && !(await tab()).loading)

// 7. Mã QR, chế độ đọc, Gemini, Lens. Mục đếm từ Tải lại (Quay lại, Tiến tới có thể sáng).
const chooseUp = (n) => key(...Array(n).fill('Up'), 'Return')
const article = `${base}bai-viet`
const windowUrls = () =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((win) => win.webContents.getURL()),
  )
const goTo = async (url) => {
  await page.evaluate(([to, at]) => window.api.openPageFromInput(to, at), [id, url])
  await waitFor(async () => (await tab()).url === url && !(await tab()).loading)
  await sleep(300)
}
await goTo(article)
await rightClick('#tieu-de', article)
await shot('8-menu-bai-viet.png')
// Từ dưới lên: Kiểm tra, Mã nguồn, Gemini, Chế độ đọc, Mã QR.
await chooseUp(5)
const qr = page.locator('.qr-image')
await qr.waitFor({ timeout: 6000 }).catch(() => undefined)
check('7 shows the QR code', await qr.isVisible())
await page.locator('.dialog-footer .btn-primary').click()
const hasPng = () => app.evaluate(({ clipboard }) => clipboard.has('image/png'))
check('7 copies the code as an image', await waitFor(hasPng))
await page.locator('.dialog-footer .btn').first().click()
const QR_FILE = `${id}_QR Chợ nổi Cái Răng vào mùa Tết.png`
check('7 saves the code', await waitFor(() => existsSync(join(dlDir, QR_FILE))), saved())
await sleep(300)
await shot('9-ma-qr.png')
await key('Escape')
await sleep(600)

await rightClick('#tieu-de', article)
await chooseUp(4)
const readerUrl = async () => (await windowUrls()).find((url) => url.startsWith('data:'))
check('7 opens the reader', await waitFor(readerUrl), await windowUrls())
await sleep(800)
await shot('10-che-do-doc.png')
const readerHtml = Buffer.from(((await readerUrl()) ?? ',').split(',')[1], 'base64').toString(
  'utf8',
)
check(
  '7 the reader keeps the article and drops the rest',
  /lịch họp chợ/.test(readerHtml) &&
    /Lan Anh/.test(readerHtml) &&
    !/QUẢNG CÁO|Thể thao/.test(readerHtml),
  readerHtml.slice(0, 300),
)
const image = await app.evaluate(async ({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('data:'))
  const shotOf = await win.webContents.capturePage()
  const { width, height } = shotOf.getSize()
  const pixels = shotOf.toBitmap()
  // Màu xanh của ảnh thử (#2f6fed), BGRA.
  let blue = 0
  for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 220 && pixels[i + 2] < 70) blue++
  return blue / (width * height)
})
check('7 the reader shows the picture', image > 0.02, image)
await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()
    .find((w) => w.contentView.children.length > 0)
    .focus(),
)

await goTo(base)
await rightClick('h1')
await chooseUp(4)
const notice = page.locator('.page-notice-text')
await notice.waitFor({ timeout: 6000 }).catch(() => undefined)
check('7 says when the page is not an article', await notice.isVisible())
await sleep(300)
await shot('11-khong-phai-bai-viet.png')

await rightClick('h1')
await chooseUp(3)
const opened = (start) => async () => (await tab()).pages.some((p) => p.url.startsWith(start))
check(
  '7 opens Gemini in front, with the address copied',
  (await waitFor(opened('https://gemini.google.com'))) && (await copied()) === base,
  [await copied(), (await tab()).pages],
)
await sleep(500)
await shot('12-gemini.png')

await goTo(base)
await app.evaluate(({ clipboard }) => clipboard.writeText('trống'))
await rightClick('#image')
await choose(5)
check(
  '7 an image on a private address is copied, then Google opens to paste it',
  (await waitFor(opened('https://www.google.com/?olud'))) && (await waitFor(hasPng)),
  (await tab()).pages,
)
await sleep(500)
await shot('13-lens.png')
await goTo(base)

// 6. Mã nguồn bằng Ctrl+U, DevTools, rồi khóa app: cả hai đóng.
const windows = () =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((win) => win.webContents.getURL()),
  )
const devTools = () =>
  app.evaluate(
    ({ webContents }, url) =>
      webContents.getAllWebContents().some((wc) => wc.getURL() === url && wc.isDevToolsOpened()),
    base,
  )
await inPage(`document.activeElement.blur(); getSelection().empty()`)
await key('ctrl+u')
check(
  '6 Ctrl+U shows the source in its own window',
  await waitFor(async () => (await windows()).includes(`view-source:${base}`)),
  await windows(),
)
await sleep(800)
await shot('6-ma-nguon.png')
await app.evaluate(({ BrowserWindow }) =>
  BrowserWindow.getAllWindows()
    .find((win) => win.contentView.children.length > 0)
    .focus(),
)
await sleep(400)
await rightClick('#image')
await key('Up', 'Return')
check('6 Inspect opens DevTools', await waitFor(devTools))
await sleep(2000)
await shot('7-kiem-tra.png')
await page.evaluate(() => window.api.lockVault())
check(
  '6 locking closes the source window, the reader and DevTools',
  await waitFor(async () => (await windows()).length === 1 && !(await devTools())),
  await windows(),
)

const failed = results.filter((ok) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
await app.evaluate(({ app: electronApp }) => electronApp.exit())
wm.kill()
server.close()
process.exit(failed ? 1 : 0)

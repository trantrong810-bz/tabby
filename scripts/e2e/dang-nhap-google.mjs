// Đăng nhập Google (docs/plans/dang-nhap-google.md): app thật với máy chủ giả đứng thay google.com. Mọi đường
// vào trang đăng nhập đều phải thấy Firefox trọn vẹn; rời trang thì trở lại Chrome.
//   npm run build && xvfb-run -a node scripts/e2e/dang-nhap-google.mjs   (cần openssl)
/* global window */
import { _electron as electron } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { SANDBOX_ARGS, electronPath, passVault } from './helpers.mjs'

const repo = resolve(import.meta.dirname, '../..')
const dir = mkdtempSync(join(tmpdir(), 'tabby-google-'))
const key = join(dir, 'key.pem')
const cert = join(dir, 'cert.pem')
execFileSync(
  'openssl',
  `req -x509 -newkey rsa:2048 -nodes -keyout ${key} -out ${cert} -days 2 -subj /CN=test`.split(' '),
  { stdio: 'ignore' },
)

let failed = 0
const check = (name, got, want) => {
  const ok = got.endsWith(want)
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `: ${got}`}`)
  if (!ok) failed++
}

// Trang ghi vào tiêu đề: header gửi đi | navigator.userAgent | có navigator.userAgentData không |
// trang có window.opener (cửa sổ bật lên) hay không.
const browser = (ua) => (/Firefox\//.test(ua) ? 'Firefox' : 'Chrome')
const SEEN = `(/Firefox\\//.test(navigator.userAgent) ? 'Firefox' : 'Chrome') + '|' + (navigator.userAgentData ? 'hints' : 'no-hints') + '|' + (window.opener ? 'opener' : 'no-opener')`
const site = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'https://x')
  const to = searchParams.get('to')
  if (pathname === '/redirect') return res.writeHead(302, { location: to }).end()
  res.setHeader('Content-Type', 'text/html')
  const popup =
    pathname === '/popup' ? `window.open('${to}', 'signin', 'width=500,height=600');` : ''
  const sent = `${browser(req.headers['user-agent'])}${req.headers['sec-ch-ua'] ? '+hints' : ''}`
  res.end(`<!doctype html><script>document.title = '${sent}|' + ${SEEN};${popup}</script>`)
})
await new Promise((r) => site.listen(0, r))

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${join(dir, 'data')}`,
    '--disable-gpu',
    '--no-proxy-server',
    '--ignore-certificate-errors',
    `--host-resolver-rules=MAP * 127.0.0.1:${site.address().port}, EXCLUDE 127.0.0.1`,
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
await passVault(page)

const SIGN_IN = 'https://accounts.google.com/signin'
const via = (host, path) => `https://${host}${path}?to=${encodeURIComponent(SIGN_IN)}`
const FIREFOX = 'Firefox|Firefox|no-hints|no-opener'
// Yêu cầu đầu sau khi rời trang bằng chuyển hướng còn mang header cũ; phần trang thấy thì đã là Chrome.
const CHROME = 'Chrome|hints|no-opener'
// Trang đăng nhập mở trong cửa sổ bật lên (window.open) thấy window.opener.
const POPUP = 'Firefox|Firefox|no-hints|opener'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const titleOf = (url, popup = false) =>
  app.evaluate(
    ({ BrowserWindow, webContents }, [url, popup]) => {
      if (!popup) {
        return (
          webContents
            .getAllWebContents()
            .find((w) => w.getURL() === url && !w.isLoading())
            ?.getTitle() ?? ''
        )
      }
      // Chỉ tìm trong webContents của các cửa sổ bật lên (cửa sổ chính của app có id nhỏ nhất).
      const windows = BrowserWindow.getAllWindows()
      const mainId = Math.min(...windows.map((w) => w.id))
      return (
        windows
          .filter((w) => w.id !== mainId && !w.isDestroyed())
          .flatMap((w) => [
            w.webContents,
            ...(w.contentView?.children ?? []).map((v) => v.webContents),
          ])
          .filter((w) => w && !w.isDestroyed())
          .find((w) => w.getURL() === url && !w.isLoading())
          ?.getTitle() ?? ''
      )
    },
    [url, popup],
  )
/** Đóng mọi cửa sổ bật lên còn mở, không đóng cửa sổ chính của app. */
const closePopups = () =>
  app.evaluate(({ BrowserWindow }) => {
    const windows = BrowserWindow.getAllWindows()
    const mainId = Math.min(...windows.map((w) => w.id))
    for (const w of windows) if (w.id !== mainId && !w.isDestroyed()) w.destroy()
  })
/** Tiêu đề khi trang `url` đã tải xong; popup tải lại một lần nên chờ tới khi đúng hoặc hết giờ. */
const waitTitle = async (url, want, popup = false) => {
  let title = ''
  for (let i = 0; i < 40; i++) {
    title = await titleOf(url, popup)
    if (title.endsWith(want)) break
    await sleep(100)
  }
  return title
}

const types = await page.evaluate(() => window.api.listAccountTypes())
for (const type of types) {
  const id = await page.evaluate(
    async (typeId) =>
      (await window.api.createAccount({ typeId, nickname: 'e2e', notes: '', tags: [] })).id,
    type.id,
  )
  await page.evaluate((id) => window.api.openTab(id), id)
  const go = (url) =>
    page.evaluate(([id, url]) => window.api.navigateTab(id, url), [id, url]).catch(() => undefined)
  const host = new URL(type.homeUrl).host
  const home = `https://${host}/home`
  await go(SIGN_IN)
  check(`${type.name}: opened directly`, await waitTitle(SIGN_IN, FIREFOX), FIREFOX)
  await go(home)
  check(`${type.name}: Chrome again after leaving`, await waitTitle(home, CHROME), CHROME)
  await go(via(host, '/redirect'))
  check(`${type.name}: redirected by the site`, await waitTitle(SIGN_IN, FIREFOX), FIREFOX)
  await go(`https://accounts.google.com/redirect?to=${encodeURIComponent(home)}`)
  check(`${type.name}: Chrome after redirecting back`, await waitTitle(home, CHROME), CHROME)
  await closePopups()
  await go(via(host, '/popup'))
  check(`${type.name}: "Sign in with Google" popup`, await waitTitle(SIGN_IN, POPUP, true), POPUP)
  await closePopups()
  await go(`https://${host}/popup?to=${encodeURIComponent(via(host, '/redirect'))}`)
  check(`${type.name}: popup redirected to Google`, await waitTitle(SIGN_IN, POPUP, true), POPUP)
  await closePopups()
  await page.evaluate((id) => window.api.closeTab(id), id)
}

await app.close()
site.close()
console.log(failed ? `${failed} FAILED` : 'ALL OK')
process.exit(failed ? 1 : 0)

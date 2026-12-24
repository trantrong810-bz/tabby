/* global window, document */
// Dấu hiệu AI và nút Dừng AI trên app thật, qua client MCP thật: bảng nổi, thanh bên, khoanh tab trang,
// viền và dòng báo trên trang, trang không bị đổi cỡ, ảnh cho AI không dính viền, dừng / cho tiếp tục.
// Chạy: npm run build && npm i --no-save playwright-core && \
//   xvfb-run -a -s "-screen 0 2700x1900x24" node scripts/e2e/dau-hieu-ai.mjs [thư mục ảnh]
// LANG_UI=en: giao diện tiếng Anh. BEFORE=1: chạy trên bản cũ (TABBY_REPO), chỉ chụp ảnh trước.
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const out = process.argv[2] ?? join(tmpdir(), 'dau-hieu-ai')
const before = process.env.BEFORE === '1'
const en = process.env.LANG_UI === 'en'
mkdirSync(out, { recursive: true })
const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok || !detail ? '' : ' — ' + detail}`)
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const site = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  const library = req.url.startsWith('/thu-vien')
  res.end(`<!doctype html><meta charset="utf-8"><title>${library ? 'Thư viện' : 'Tạo video'}</title>
<style>body{font:15px system-ui;margin:48px 40px;color:#222}textarea{width:min(640px,90%);height:90px;padding:12px;font:inherit;border:1px solid #cfd4da;border-radius:8px;display:block;margin-bottom:12px}
button{padding:9px 18px;border:0;border-radius:6px;background:#222;color:#fff;font:600 14px system-ui}i{display:inline-block;width:150px;height:90px;margin:24px 12px 0 0;border-radius:6px;background:#e3e7eb}</style>
<h1>Trang minh họa${library ? ': thư viện' : ''}</h1>
${library ? '' : '<textarea aria-label="Mô tả video"></textarea><button>Tạo video</button><div>'}<i></i><i></i><i></i>
<script>window.sizes=0;addEventListener('resize',()=>window.sizes++)</script>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const origin = `http://127.0.0.1:${site.address().port}`

const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-dau-hieu-ai-'))}`,
    '--force-device-scale-factor=2',
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
if (en) await page.evaluate(() => localStorage.setItem('tabby.language', 'en'))
const ids = await page.evaluate(async (home) => {
  const type = await window.api.createAccountType({ name: 'Muse', homeUrl: home, color: null })
  const made = []
  for (const [i, nickname] of ['Video 1', 'Video 2', 'Video 3', 'Dự phòng'].entries())
    made.push(
      await window.api.createAccount({
        typeId: type.id,
        nickname,
        username: `video${i + 1}@example.com`,
      }),
    )
  return made.map((a) => a.id)
}, `${origin}/`)
await page.reload()
await page.waitForSelector('.sidebar-content')
if (process.env.THEME) await page.evaluate((theme) => window.api.setTheme(theme), process.env.THEME)
const resize = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, s) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setPosition(0, 0)
      win.setContentSize(s.w, s.h)
    },
    { w, h },
  )
  await sleep(500)
}
await resize(1280, 760)
for (const id of ids) await page.evaluate((x) => window.api.openTab(x), id)
await page.evaluate((x) => window.api.activateTab(x), ids[0])
await sleep(1000)
/** Chụp cả cửa sổ, gồm trang web và các lớp nổi (page.screenshot không có các phần đó). */
const shot = async (name) => {
  await sleep(350)
  const s = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].getContentBounds(),
  )
  const crop = `${s.width * 2}x${s.height * 2}+${s.x * 2}+${s.y * 2}`
  execFileSync('import', ['-window', 'root', '-crop', crop, '+repage', join(out, `${name}.png`)])
}
await shot('truoc-1280')
if (before) {
  await resize(900, 600)
  await shot('truoc-900')
  await app.close()
  site.close()
  process.exit(0)
}

/** Các lớp nổi đang gắn vào cửa sổ, từ dưới lên: [tên, vùng]. */
const layers = () =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].contentView.children.map((v) => {
      const url = v.webContents?.getURL() ?? 'border'
      const name = /#(ai-\w+|lock)$/.exec(url)?.[1] ?? (url === 'border' ? url : 'page')
      return { name, ...v.getBounds(), visible: v.getVisible() }
    }),
  )
const has = async (name) => (await layers()).some((l) => l.name === name)
const overlay = async (part) => {
  for (let i = 0; i < 60; i++) {
    const found = app
      .context()
      .pages()
      .find((p) => p.url().endsWith(`#ai-${part}`))
    if (found) return found
    await sleep(100)
  }
  throw new Error(`no ai-${part}`)
}

await page.evaluate(() => window.api.setMcpEnabled(true))
const status = await page.evaluate(() => window.api.getMcpStatus())
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 60000 })
  const text = r.content.find((c) => c.type === 'text')?.text ?? ''
  return { error: r.isError === true, text, image: r.content.find((c) => c.type === 'image')?.data }
}
const tab = (i) => ({ account_id: ids[i] })
/** Màu thật trên màn hình ở giữa cạnh trái, cạnh phải và cạnh dưới của trang đang xem. */
const frameColors = async () => {
  const a = (await layers()).find((x) => x.name === 'page' && x.visible)
  const win = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].getContentBounds(),
  )
  const at = [
    [a.x - 1.5, a.y + a.height / 2],
    [a.x + a.width + 1, a.y + a.height / 2],
    [a.x + 40, a.y + a.height + 1],
  ].map(([x, y]) => `%[hex:p{${Math.round((win.x + x) * 2)},${Math.round((win.y + y) * 2)}}]`)
  const file = join(out, 'man-hinh.png')
  execFileSync('import', ['-window', 'root', file])
  const colors = execFileSync('convert', [file, '-format', at.join(' '), 'info:']).toString()
  rmSync(file)
  return colors.toLowerCase()
}
const inPage = (code) =>
  app.evaluate(
    ({ webContents }, [url, js]) =>
      webContents
        .getAllWebContents()
        .find((w) => w.getURL() === url)
        .executeJavaScript(js),
    [`${origin}/`, code],
  )

const ram = () =>
  app.evaluate(({ app }) =>
    Math.round(app.getAppMetrics().reduce((sum, m) => sum + m.memory.workingSetSize, 0) / 1024),
  )
const ramBefore = await ram()
check('nothing is created before the AI works', !(await has('ai-panel')))
const plain = (await call('get_tab_screenshot', tab(3))).image
// Chờ dấu hiệu của lần chụp này tắt, để các ảnh sau chỉ có tab #1 và #3.
await sleep(10_500)

// AI chỉ xem.
await call('get_tab_text', tab(0))
await sleep(1500)
const pill = await overlay('pill')
const panel = await overlay('panel')
const t = (vi, english) => (en ? english : vi)
check('pill says viewing', /AI đang xem|AI is viewing/.test(await pill.innerText('.ai-pill')))
check('frame on the page tab', (await page.locator('.page-tab.ai-view').count()) === 1)
console.log(`RAM: ${ramBefore} MB before the AI works, ${await ram()} MB with the AI layers`)
check('border is really painted when viewing', /^(e08a00 ?){3}$/.test(await frameColors()))
await shot('sau-chi-xem')

// AI điều khiển.
const found = await call('find_element', { ...tab(0), role: 'textbox' })
const ref = JSON.parse(found.text).elements[0].ref
const typed = 'Một chú mèo ngồi bên cửa sổ, trời mưa, ánh sáng ấm'
const focusBefore = await page.evaluate(() => document.hasFocus())
await call('type_text', { ...tab(0), ref, text: typed })
void call('wait_for_element', { ...tab(2), selector: 'video', timeout_seconds: 50 }).then((r) => {
  results.push(r.error && /user stopped AI/.test(r.text))
  console.log(`${results.at(-1) ? 'PASS' : 'FAIL'} the running wait was interrupted — ${r.text}`)
})
await sleep(600)
check('focus is not stolen', (await page.evaluate(() => document.hasFocus())) === focusBefore)
const pillText = await pill.innerText('.ai-pill')
check(
  'pill names the field, never the typed text',
  /“Mô tả video”/.test(pillText) && !pillText.includes('mèo'),
)
check('panel lists 2 tabs', (await panel.locator('.ai-panel-row').count()) === 2)
check(
  '2 sidebar marks',
  (await page.locator('.account-row .ai-mark.control, .account-row .ai-mark.view').count()) === 2,
)
check('page was never resized', (await inPage('window.sizes')) === 0)
const l = await layers()
const order = l.map((x) => x.name)
// Khung là một lớp bo góc nằm dưới mọi trang, lộ ra quanh mép trang; dòng báo và bảng ở trên cùng.
check(
  'frame sits under every page, pill and panel on top',
  order.at(0) === 'border' && order.slice(-2).join() === 'ai-pill,ai-panel',
  order.join(),
)
const area = l.find((x) => x.name === 'page' && x.visible)
const p = l.find((x) => x.name === 'ai-pill')
check(
  'pill is centered at the top of the page',
  Math.abs(p.x + p.width / 2 - area.x - area.width / 2) <= 1 && p.y === area.y,
)
const painted = await frameColors()
check('orange border is really painted', /^(e08a00 ?){3}$/.test(painted), painted)
await shot('sau-dieu-khien-1280')
await resize(900, 600)
await call('type_text', { ...tab(0), ref, text: '.' })
await shot('sau-dieu-khien-900')
await resize(1280, 760)

// Xem trang khác của cùng tài khoản: tab AI dùng vẫn được khoanh, trang đang xem không có viền.
await call('type_text', { ...tab(0), ref, text: '.' })
await page.evaluate(async (x) => window.api.openPageFromInput(x.id, x.url), {
  id: ids[0],
  url: `${origin}/thu-vien`,
})
await sleep(700)
check('the page in front has no pill', !(await has('ai-pill')))
check(
  'the AI page tab stays framed',
  (await page.locator('.page-tab.ai-control:not(.active)').count()) === 1,
)
await panel.locator('.ai-panel-toggle').click()
await shot('sau-trang-khac-thu-nho')
await panel.locator('.ai-panel-toggle').click()
const pages = await page.evaluate(
  async (id) => (await window.api.listTabs()).tabs.find((x) => x.id === id).pages,
  ids[0],
)
await page.evaluate((x) => window.api.closePage(x[0], x[1]), [ids[0], pages.at(-1).id])

// Kéo bảng rồi kéo về.
const place = async () => (await layers()).find((x) => x.name === 'ai-panel')
const from = await place()
await panel.evaluate(() => window.api.moveAiPanel(-200, -100))
const moved = await place()
check('panel can be dragged', from.x - moved.x === 200 && from.y - moved.y === 100)
await panel.evaluate(() => window.api.moveAiPanel(900, 900))
check('panel stays inside the window', JSON.stringify(await place()) === JSON.stringify(from))

// Màn Quản lý tài khoản: bảng nằm trên thanh đáy; bấm tên thì về tab.
await page.locator('.activity-bar button').first().click()
await page.locator('.table-status-bar').waitFor()
await call('scroll_page', { ...tab(0), direction: 'down' })
await shot('sau-quan-ly-tai-khoan')
const bar = await page.locator('.table-status-bar').boundingBox()
const above = await place()
check(
  'panel does not cover the bottom bar',
  above.y + above.height - 12 <= bar.y,
  `${above.y + above.height} ${bar.y}`,
)
check('no pill outside the page area', !(await has('ai-pill')))
await panel.getByText('#1 (Video 1)').click()
await page.locator('.page-strip').waitFor()
await sleep(400)
check(
  'clicking a name goes to the tab',
  (await page.evaluate(() => window.api.listTabs())).activeId === ids[0],
)

// Dừng một tab.
await call('type_text', { ...tab(0), ref, text: '.' })
await pill.getByRole('button').click()
await sleep(200)
const refused = await call('get_tab_text', tab(0))
check(
  'a stopped tab refuses even reading',
  refused.error && /user stopped AI/.test(refused.text),
  refused.text,
)
check('no frame once stopped, pill stays', !(await has('border')) && (await has('ai-pill')))
await shot('sau-dung-mot-tab')
// Dừng mọi tab (ngắt luôn lệnh chờ ở tab #3).
await panel.locator('.ai-panel-all').click()
await sleep(300)
check('stop everywhere also blocks tabs not used yet', (await call('get_tab_text', tab(1))).error)
check('panel turns grey', (await panel.locator('.ai-panel.stopped').count()) === 1)
await shot('sau-dung-moi-tab')
await sleep(1000)
check('stays while something is stopped', await has('ai-panel'))
await panel.locator('.ai-panel-all').click()
await sleep(300)
check('resume lets the AI back in', !(await call('get_tab_text', tab(0))).error)

// Ảnh cho AI không dính viền hay bảng.
await call('get_tab_screenshot', tab(3))
await page.evaluate((x) => window.api.activateTab(x), ids[3])
await sleep(400)
const framed = (await call('get_tab_screenshot', tab(3))).image
check(
  'screenshots for the AI have no frame',
  Math.abs(framed.length - plain.length) < plain.length * 0.02,
)
await page.evaluate((x) => window.api.activateTab(x), ids[0])

// Đổi ngôn ngữ ở cửa sổ chính: lớp nổi đổi theo.
await page.evaluate((x) => localStorage.setItem('tabby.language', x), en ? 'vi' : 'en')
await sleep(300)
check(
  'language follows the main window',
  (await panel.innerText('.ai-panel-title')).includes(t('AI is using', 'AI đang dùng')),
)
await sleep(10500)
check(
  'everything disappears 10 seconds after the last command',
  !(await has('ai-panel')) && !(await has('border')),
)
check('sidebar marks are gone', (await page.locator('.ai-mark').count()) === 0)

// IDLE=1: chờ thêm hơn 1 phút để thử việc trả RAM khi AI nghỉ.
if (process.env.IDLE === '1') {
  await page.evaluate(() => localStorage.setItem('aiPanelCollapsed', '1'))
  await sleep(62_000)
  const pages = () =>
    app.evaluate(
      ({ webContents }) =>
        webContents.getAllWebContents().filter((wc) => wc.getURL().includes('#ai-')).length,
    )
  check('overlay pages are closed after a minute', (await pages()) === 0, `${await ram()} MB`)
  await call('scroll_page', { ...tab(0), direction: 'down' })
  await sleep(1500)
  check(
    'they come back, still collapsed',
    (await (await overlay('panel')).locator('.ai-panel.collapsed').count()) === 1,
  )
  check('the border comes back', /^(e08a00 ?){3}$/.test(await frameColors()))
}

await client.close()
await app.close()
site.close()
const failed = results.filter((ok) => !ok).length
console.log(failed === 0 ? `ALL ${results.length} PASS` : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)

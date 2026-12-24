/* global window, document */
// Theo dõi tài khoản Muse trên app thật với trang muse.ai giả (chặn https://muse.ai trong phiên của từng
// tài khoản, không ra mạng): đọc hạn mức, đếm video, hết đăng nhập, không đọc được, hộp Cookie, MCP.
// Chạy: npm run build && npm i --no-save playwright-core && xvfb-run -a node scripts/e2e/theo-doi-muse.mjs [thư mục ảnh]
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const before = process.env.BEFORE === '1'
const out = process.argv[2] ?? join(tmpdir(), 'theo-doi-muse')
mkdirSync(out, { recursive: true })
const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
let failed = 0
const check = (ok, what, detail = '') => {
  if (!ok) failed += 1
  console.log(ok ? 'ok' : 'FAIL', what, ok ? '' : detail)
}
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-muse-'))}`,
    '--force-device-scale-factor=2',
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
const size = async (w, h) => {
  await app.evaluate(
    ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(s.w, s.h),
    { w, h },
  )
  await page.waitForTimeout(400)
}

const accounts = await page.evaluate(async () => {
  const types = await window.api.listAccountTypes()
  const by = (n) => types.find((t) => t.name.startsWith(n)).id
  const out = []
  for (const [type, nickname, user] of [
    ['Muse', 'Video 1', 'video1'],
    ['Muse', 'Video 2', 'video2'],
    ['Muse', 'Video 3', 'video3'],
    ['Muse', 'Dự phòng', 'duphong'],
    ['Muse', 'Trang lạ', 'trangla'],
    ['Facebook', 'Shop A', 'shopa'],
  ])
    out.push(
      await window.api.createAccount({
        typeId: by(type),
        nickname,
        username: `${user}@example.com`,
      }),
    )
  return out
})
const [v1, v2, v3, spare, odd] = accounts

/** Trang muse.ai giả của từng tài khoản: `week`/`extra` là phần trăm đã dùng, `videos` mới nhất trước. */
await app.evaluate(
  ({ session }, states) => {
    globalThis.muse = states
    globalThis.requests = []
    for (const uid of Object.keys(states)) {
      const ses = session.fromPartition(`persist:acc-${uid}`)
      ses.protocol.handle('https', (request) => {
        const s = globalThis.muse[uid]
        globalThis.requests.push(`${uid} ${request.method} ${request.url}`)
        const url = new URL(request.url)
        if (url.pathname.includes('favicon')) return new Response('', { status: 404 })
        const settings = `<button id="s" aria-haspopup="menu">Settings</button><div id="m"></div><div id="d"></div>
<script>
s.onclick = () => setTimeout(() => {
  m.innerHTML = '<div role="menu"><div role="menuitem" tabindex="-1">Settings Ctrl+,</div><div role="menuitem" tabindex="-1">Log out</div></div>'
  m.querySelectorAll('[role=menuitem]')[1].onclick = () => fetch('/logout', { method: 'POST' })
  m.querySelector('[role=menuitem]').onclick = () => { m.innerHTML = ''; setTimeout(() => { d.innerHTML = ${JSON.stringify(
    `<div role="dialog"><h2>Usage</h2><section><h3 id="a">Free plan</h3><p>${s.week}% used</p><div role="progressbar" aria-labelledby="a" aria-valuenow="${s.week}" aria-valuemax="100"></div><p>Weekly limit resets on ${s.reset}</p></section>
<section><h3 id="b">Additional tokens</h3><p>${s.extra}% used${s.left ? ` (${s.left} tokens left)` : ''}</p><div role="progressbar" aria-labelledby="b" aria-valuenow="${s.extra}" aria-valuemax="100"></div><p>Never expires</p></section><button>Buy tokens</button></div>`,
  )} }, 200) }
}, 200)
</script>`
        const body = s.out
          ? '<h1>Welcome</h1><button>Log in</button>'
          : s.odd
            ? '<h1>New design</h1><button>Create</button>'
            : url.pathname.startsWith('/library')
              ? `<main id="lib"><h1>All Media</h1><button data-testid="media-0"></button></main><script>
const names = ${JSON.stringify(s.videos)}
const strip = () => { lib.innerHTML = names.map((n) => '<button aria-label="View ' + n + '">x</button>').join('') }
setTimeout(() => {
  lib.innerHTML = names.length ? '<h1>Videos</h1>' + names.map((n, i) => '<button data-testid="media-' + i + '" style="width:200px;height:120px"><img width="80" height="80"></button>').join('') : '<p>No videos yet</p>'
  lib.querySelectorAll('button').forEach((b) => (b.onclick = () => setTimeout(strip, 200)))
}, 600)</script>`
              : settings
        // Như muse.ai thật: chỉ dựng trang khi trình duyệt có vẽ (cửa sổ bị che thì trang trống mãi).
        const lazy = `<div id="root"></div><script>requestAnimationFrame(() => requestAnimationFrame(() => {
if (document.visibilityState !== 'visible') return
root.append(document.createRange().createContextualFragment(${JSON.stringify(body).replaceAll('</script', '<\\/script')}))
}))</script>`
        return new Response(`<!doctype html><meta charset="utf-8"><title>Muse</title>${lazy}`, {
          headers: { 'content-type': 'text/html; charset=utf-8' },
        })
      })
    }
  },
  Object.fromEntries([
    [
      v1.uid,
      { week: 100, extra: 43, left: '570.2M', reset: 'Dec 31', videos: ['a1.mp4', 'a0.mp4'] },
    ],
    [v2.uid, { week: 36, extra: 2, left: '1.9B', reset: 'Dec 31', videos: ['b0.mp4'] }],
    [v3.uid, { week: 100, extra: 100, left: '0', reset: 'Dec 30', videos: [] }],
    [spare.uid, { week: 12, extra: 2, left: '1.9B', reset: 'Dec 31', videos: ['d0.mp4'] }],
    [odd.uid, { odd: true, videos: [] }],
  ]),
)
const setMuse = (uid, patch) =>
  app.evaluate((_e, a) => Object.assign(globalThis.muse[a.uid], a.patch), { uid, patch })
await page.evaluate(
  async (ids) => {
    for (const id of ids)
      for (let i = 0; i < 14; i++)
        await window.api
          .saveCookie?.(
            id,
            {
              name: `c${i}`,
              value: 'x',
              domain: 'muse.ai',
              path: '/',
              secure: true,
              httpOnly: false,
            },
            null,
          )
          .catch(() => undefined)
  },
  [v1.id, v2.id, v3.id, spare.id],
)
await page.reload()
await page.waitForSelector('.sidebar-content')
if (process.env.THEME) await page.evaluate((theme) => window.api.setTheme(theme), process.env.THEME)
await size(1280, 760)
const openAccounts = async () => {
  await page
    .getByRole('button', { name: /Quản lý tài khoản|Manage accounts/ })
    .first()
    .click()
  await page.locator('.accounts-table').waitFor()
  await page.waitForTimeout(400)
}
const shot = (name) => page.screenshot({ path: join(out, `${name}.png`) })
await openAccounts()
if (before) {
  await shot('truoc-1280')
  await size(900, 640)
  await shot('truoc-900')
  await app.close()
  process.exit(0)
}

const usage = () => page.evaluate(() => window.api.listMuseUsage())
const settled = async () => {
  for (let i = 0; i < 300; i++) {
    const list = await usage()
    if (list.every((u) => !u.reading)) return Object.fromEntries(list.map((u) => [u.accountId, u]))
    await page.waitForTimeout(200)
  }
  throw new Error('still reading')
}
const row = (name) => page.locator('.accounts-table tbody tr', { hasText: name })
const readAgain = async (first, last) => {
  await row(first).locator('td.col-id').click()
  if (last)
    await row(last)
      .locator('td.col-id')
      .click({ modifiers: ['Shift'] })
  await row(first).locator('td.col-id').click({ button: 'right' })
  await page.getByRole('menuitem', { name: /Đọc lại hạn mức/ }).click()
}

await shot('chua-doc')
await readAgain('Video 1', 'Trang lạ')
await page.waitForTimeout(300)
await shot('dang-doc')
let u = await settled()
check(
  u[v1.id].quota?.weekUsed === 100 && u[v1.id].quota.extraLeft === 570200000,
  'đọc hạn mức',
  JSON.stringify(u[v1.id]),
)
check(/-12-31$/.test(u[v1.id].quota?.weekResetsOn ?? ''), 'ngày đặt lại')
check(u[v1.id].videosToday === 0 && u[v1.id].countingSince !== null, 'video có sẵn không tính')
check(u[v3.id].countingSince !== null, 'Library trống vẫn bắt đầu đếm')
check(u[odd.id].error === 'unreadable' && u[odd.id].quota === null, 'trang lạ: không đoán')
const hidden = await app.evaluate(
  ({ webContents }) =>
    webContents.getAllWebContents().filter((w) => w.getURL().includes('muse.ai')).length,
)
check(hidden === 0, 'trang ẩn đã đóng', String(hidden))

await setMuse(v1.uid, { videos: ['a4.mp4', 'a3.mp4', 'a2.mp4', 'a1.mp4', 'a0.mp4'] })
await setMuse(v3.uid, { videos: ['c1.mp4'] })
await setMuse(spare.uid, { out: true })
await readAgain('Video 1', 'Dự phòng')
u = await settled()
check(
  u[v1.id].videosToday === 3 && u[v1.id].videosDay === 3,
  'đếm video mới',
  JSON.stringify(u[v1.id]),
)
check(u[v3.id].videosToday === 1, 'video đầu tiên của tài khoản trống')
check(
  u[spare.id].error === 'signedOut' && u[spare.id].quota?.weekUsed === 12,
  'hết đăng nhập giữ số cũ',
)

// AI báo kết quả qua MCP thật.
await page.evaluate(() => window.api.setMcpEnabled(true))
const status = await page.evaluate(() => window.api.getMcpStatus())
const client = new Client({ name: 'e2e-agent', version: '1.0' })
await client.connect(
  new StreamableHTTPClientTransport(new URL(status.url), {
    requestInit: { headers: { Authorization: `Bearer ${status.token}` } },
  }),
)
const call = async (name, args = {}) => {
  const r = await client.callTool({ name, arguments: args }, undefined, { timeout: 120000 })
  const text = r.content.find((c) => c.type === 'text')?.text ?? ''
  return { error: r.isError === true, text }
}
for (const [id, done, bad] of [
  [v1.id, 50, 6],
  [v2.id, 28, 1],
  [v3.id, 26, 2],
])
  await call('report_muse_result', { account_id: id, done, failed: bad })
const listed = await call('get_muse_usage')
check(
  (!listed.text.includes('@example.com') && listed.text.includes('"reported_done":50')) ||
    /"reported_done": 50/.test(listed.text),
  'AI báo và xem số',
  listed.text,
)
await setMuse(v2.uid, { week: 40 })
const fresh = await call('refresh_muse_usage', { account_id: v2.id })
check(/"week_left_percent": ?60/.test(fresh.text), 'AI đọc lại ngay', fresh.text)
await settled()
await client.close()

// Mở tab thì tự đọc lại (nhịp 30 giây): tài khoản mở lần đầu trong phiên này đã đọc nên không đọc nữa.
const posts = await app.evaluate(() =>
  globalThis.requests.filter((r) => / (POST|PUT|DELETE) /.test(r)),
)
check(posts.length === 0, 'chỉ xem, không gửi gì lên trang', posts.join())

await page.mouse.move(5, 700)
await row('Shop A').locator('td.col-id').click()
await page.keyboard.press('Escape')
if (!(await page.locator('.accounts-table').isVisible())) await openAccounts()
await page.waitForTimeout(400)
await page.evaluate(() => document.activeElement?.blur())
await shot('sau-1280')
const heights = await page.evaluate(() =>
  [...document.querySelectorAll('.accounts-table tbody tr')].map(
    (r) => r.getBoundingClientRect().height,
  ),
)
check(
  heights.filter((h) => Math.abs(h - 92) < 0.6).length === 5,
  'hàng Muse cao 92',
  heights.join(),
)
check(
  heights.filter((h) => Math.abs(h - 40) < 0.6).length === 1,
  'hàng khác cao 40',
  heights.join(),
)
const noCut = async (what) => {
  const cut = await page.evaluate(() =>
    [...document.querySelectorAll('.muse-line, .muse-note, .muse-cell strong')]
      .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)
      .map((e) => e.textContent),
  )
  check(cut.length === 0, `không chữ nào bị cắt (${what})`, cut.join(' | '))
}
await noCut('vi')

await row('Video 1').locator('.table-cookies button').first().click()
await page.locator('.cookie-body').waitFor()
check(true, 'bấm số cookie mở hộp Cookie')
await page.waitForTimeout(300)
await shot('hop-cookie')
await page.keyboard.press('Escape')
await row('Video 1').locator('td.col-id').click({ button: 'right' })
await page.waitForTimeout(200)
await shot('chuot-phai')
await page.keyboard.press('Escape')
await size(900, 640)
await shot('sau-900')
await size(1280, 760)
await page.evaluate(() => window.localStorage.setItem('tabby.language', 'en'))
await page.reload()
await page.waitForSelector('.sidebar-content')
await openAccounts()
await noCut('en')
await shot('sau-en')
await app.close()
console.log(failed === 0 ? 'ALL OK' : `${failed} FAILED`, out)
process.exit(failed === 0 ? 0 : 1)

/* global window, document */
// Theo dõi tài khoản Muse trên app thật với trang muse.ai giả (chặn https://muse.ai trong phiên của từng
// tài khoản, không ra mạng): đọc hạn mức, đếm video và yêu cầu theo khung chat, menu chuột phải, hết đăng nhập, không đọc
// được, hộp Cookie, MCP, mở lại app thì tự đọc.
// Chạy: npm run build && npm i --no-save playwright-core && xvfb-run -a node scripts/e2e/theo-doi-muse.mjs [thư mục ảnh]
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { electronPath, passVault, SANDBOX_ARGS } from './helpers.mjs'

const repo = process.env.TABBY_REPO ?? join(import.meta.dirname, '../..')
const out = process.argv[2] ?? join(tmpdir(), 'theo-doi-muse')
mkdirSync(out, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'tabby-muse-'))
/** `tick`: nhịp tự đọc. Lần chạy đầu để rất dài: chỉ đọc khi kịch bản bấm. */
const launch = (tick) =>
  electron.launch({
    executablePath: electronPath(repo),
    args: [
      repo,
      `--user-data-dir=${profile}`,
      '--force-device-scale-factor=2',
      '--disable-gpu',
      ...SANDBOX_ARGS,
    ],
    env: { ...env, TABBY_E2E_MUSE_TICK_MS: String(tick) },
  })
const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
let failed = 0
const check = (ok, what, detail = '') => {
  if (!ok) failed += 1
  console.log(ok ? 'ok' : 'FAIL', what, ok ? '' : detail)
}
let app = await launch(3_600_000)
let page = await app.firstWindow()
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

/**
 * Trang muse.ai giả của từng tài khoản: `week`/`extra` là phần trăm đã dùng, `chats` là các khung chat,
 * Main chat đầu tiên. `vi`: trang tiếng Việt. Mỗi dòng: chuỗi = mốc giờ; [id, 'you' | 'muse', chữ, tên video…] = tin nhắn. Video dài
 * bằng số chữ của tên (6 giây), tên bắt đầu bằng `x` thì trang không ghi độ dài.
 */
const install = (target, states) =>
  target.evaluate(({ session }, all) => {
    globalThis.muse = all
    globalThis.requests = []
    for (const uid of Object.keys(all)) {
      const ses = session.fromPartition(`persist:acc-${uid}`)
      ses.protocol.handle('https', (request) => {
        const s = globalThis.muse[uid]
        globalThis.requests.push(`${uid} ${request.method} ${request.url}`)
        const url = new URL(request.url)
        if (url.pathname.includes('favicon')) return new Response('', { status: 404 })
        // Chữ trên trang theo ngôn ngữ của tài khoản (chữ tiếng Việt chép từ trang thật, 2026-12-26).
        const t = s.vi
          ? {
              settings: 'Cài đặt',
              list: 'Đoạn chat Mở đoạn chat và các đoạn chat phụ',
              you: 'Bạn',
              user: 'Tin nhắn của người dùng',
              muse: 'Tin nhắn của Assistant',
              duration: 'Thời lượng video',
              open: 'Mở video có hoạt ảnh',
              side: 'Đoạn chat phụ mới',
              week: 'Gói miễn phí',
              resets: 'Giới hạn hàng tuần sẽ đặt lại vào',
              extra: 'Token bổ sung',
              used: `Đã dùng ${s.extra}% (còn ${s.left} token)`,
              weekUsed: `Đã dùng ${s.week}%`,
            }
          : {
              settings: 'Settings',
              list: 'Main chat Open chat and side chats',
              you: 'You',
              user: 'User message',
              muse: 'Assistant message',
              duration: 'Video duration',
              open: 'Open animated video',
              side: 'New side chat',
              week: 'Free plan',
              resets: 'Weekly limit resets on',
              extra: 'Additional tokens',
              used: `${s.extra}% used${s.left ? ` (${s.left} tokens left)` : ''}`,
              weekUsed: `${s.week}% used`,
            }
        const settings = `<button id="s" aria-haspopup="menu" style="position:fixed;left:14px;bottom:20px;width:44px;overflow:hidden">${t.settings}</button><div id="m"></div><div id="d"></div>
<script>
s.onclick = () => setTimeout(() => {
  m.innerHTML = '<div role="menu"><div role="menuitem" tabindex="-1">${t.settings} Ctrl+,</div><div role="menuitem" tabindex="-1">Log out</div></div>'
  m.querySelectorAll('[role=menuitem]')[1].onclick = () => fetch('/logout', { method: 'POST' })
  m.querySelector('[role=menuitem]').onclick = () => { m.innerHTML = ''; setTimeout(() => { d.innerHTML = ${JSON.stringify(
    `<div role="dialog"><h2>Usage</h2><section><h3 id="a">${t.week}</h3><p>${t.weekUsed}</p><div role="progressbar" aria-labelledby="a" aria-valuenow="${s.week}" aria-valuemax="100"></div><p>${t.resets} ${s.reset}</p></section>
<section><h3 id="b">${t.extra}</h3><p>${t.used}</p><div role="progressbar" aria-labelledby="b" aria-valuenow="${s.extra}" aria-valuemax="100"></div><p>Never expires</p></section><button>Buy tokens</button></div>`,
  )} }, 200) }
}, 200)
</script>`
        // Khung chat như trang thật: chỉ tải 6 dòng cuối, cuộn lên đầu mới tải thêm; tin ngoài tầm nhìn bị
        // thu gọn (không còn nút video); danh sách chat mở bằng nút tròn, bấm một chat thì danh sách đóng.
        const chat = `<div id="list"></div><button id="o" style="position:fixed;top:12px;right:12px">${t.list}</button>
<div id="box"></div><textarea aria-label="Message"></textarea><script>
const chats = ${JSON.stringify(s.chats ?? null)}
const T = ${JSON.stringify(t)}
const show = (i) => {
  const items = chats[i].items
  let from = Math.max(0, items.length - 6)
  box.innerHTML = '<div role="log" style="height:260px;overflow:auto;padding-bottom:40px"></div>'
  const log = box.firstChild
  const full = (el, [id, who, text, ...videos]) => {
    el.innerHTML = '<div style="min-height:90px">' + (who === 'you' ? T.you + ': ' : '') + text + videos.map((v) =>
      (v.startsWith('x') ? '' : '<div>' + T.duration + ': 0:0' + v.length % 10 + '</div>') + '<div role="button" aria-label="' + T.open + ' ' + v + '">play</div>').join('') + '</div>'
  }
  const fold = (el, [id, who, text]) => {
    el.innerHTML = '<div style="min-height:90px">' + (who === 'you' ? T.user : T.muse) + ': ' + text + '</div>'
  }
  const seen = new IntersectionObserver((list) => list.forEach((e) => {
    if (e.target.item) (e.isIntersecting ? full : fold)(e.target, e.target.item)
  }), { root: log })
  const make = (item) => {
    const el = document.createElement('div')
    if (typeof item === 'string') el.textContent = item
    else { el.dataset.messageId = item[0]; el.item = item; fold(el, item); seen.observe(el) }
    return el
  }
  log.append(...items.slice(from).map(make))
  log.scrollTop = 1e6
  log.onscroll = () => {
    if (log.scrollTop > 40 || from === 0) return
    const more = items.slice(Math.max(0, from - 6), from)
    from = Math.max(0, from - 6)
    setTimeout(() => log.prepend(...more.map(make)), 300)
  }
}
// Dòng chat là div role=button. docked: danh sách ghim sẵn, không có nút mở, dòng chat hiện sau; tài khoản
// chưa có chat phụ thì chỉ có nút New side chat, không có cả dòng Main chat.
const docked = ${JSON.stringify(s.docked === true)}
const fill = () => {
  list.innerHTML = (chats.length > 1 ? chats.map((c, i) => '<div role="button" tabindex="0" data-testid="' + (i ? 'side-thread-' + i : 'main-thread') + '">' + c.name + '</div>').join('') : '<h4>Start a side chat</h4>') + '<button>' + T.side + '</button>'
  ;[...list.querySelectorAll('[data-testid]')].forEach((b, i) => (b.onclick = () => {
    if (!docked) list.innerHTML = ''
    history.pushState(null, '', i ? '/thread/' + chats[i].id : '/')
    setTimeout(() => show(i), 300)
  }))
}
if (docked) { o.remove(); setTimeout(fill, 7000) }
else o.onclick = () => setTimeout(fill, 300)
if (chats) setTimeout(() => show(0), 400)
</script>`
        const body = s.out
          ? '<h1>Welcome</h1><button>Log in</button>'
          : s.odd
            ? '<h1>New design</h1><button>Create</button>'
            : settings + (s.chats ? chat : '')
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
  }, states)

const yesterday = `${new Date(Date.now() - 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, 8:12 PM`
const yesterdayVi = `17:31 ${new Date(Date.now() - 86_400_000).getDate()} thg ${new Date(Date.now() - 86_400_000).getMonth() + 1}`
/** Một yêu cầu tạo video và câu trả lời của Muse. */
const made = (id, ...videos) => [
  [`${id}-q`, 'you', 'Tạo video con mèo 1 giây'],
  [`${id}-a`, 'muse', 'Here is your video', ...videos],
]
const old = [...made('old', 'old.mp4')]
const v1Main = [
  yesterday,
  ...old,
  '9:05 AM',
  ...made('m1', 'a1.mp4'),
  ...made('m2', 'a2.mp4', 'a3.mp4'),
  '10:30 AM',
  ['m3-q', 'you', 'Make a dog video'],
  ['m3-a', 'muse', 'Which breed would you like?'],
  ['m3-q2', 'you', 'corgi'],
  ['m3-b', 'muse', 'Done!', 'a4.mp4'],
  '1:15 PM',
  ['m4-q', 'you', 'Tạo video có người nổi tiếng'],
  ['m4-a', 'muse', 'Video generation was blocked by the safety system.'],
  ['m5-a', 'muse', 'I also made this one for you', 'a5.mp4'],
]
const side = (id, name, ...items) => ({ id, name, items })
const states = {
  [v1.uid]: {
    week: 100,
    extra: 43,
    left: '570.2M',
    reset: 'Dec 31',
    docked: true,
    chats: [
      side('main', 'Main chat', ...v1Main),
      side('5f1c-01', 'Ideas', yesterday, ...old, '11:00 AM', ...made('s1', 's1.mp4')),
      side('5f1c-02', 'Old one', yesterday, ...old),
    ],
  },
  [v2.uid]: {
    week: 36,
    extra: 2,
    left: '1,9 tỷ',
    reset: '31 tháng 12',
    vi: true,
    chats: [
      side(
        'main',
        'Main chat',
        yesterdayVi,
        ...old,
        '08:00',
        ...made('b1', 'b1.mp4'),
        ...made('b2', 'xb2.mp4'),
      ),
    ],
  },
  [v3.uid]: {
    week: 100,
    extra: 100,
    left: '0',
    reset: 'Dec 30',
    chats: [side('main', 'Main chat')],
  },
  [spare.uid]: { week: 12, extra: 2, left: '1.9B', reset: 'Dec 31' },
  [odd.uid]: { odd: true },
}
await install(app, states)
const setMuse = (uid, patch) => {
  Object.assign(states[uid], patch)
  return app.evaluate((_e, a) => Object.assign(globalThis.muse[a.uid], a.patch), { uid, patch })
}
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

const usage = () => page.evaluate(() => window.api.listMuseUsage())
const settled = async () => {
  for (let i = 0; i < 300; i++) {
    const list = await usage()
    if (list.every((u) => !u.reading && !u.chatsReading))
      return Object.fromEntries(list.map((u) => [u.accountId, u]))
    await page.waitForTimeout(200)
  }
  throw new Error('still reading')
}
const row = (name) => page.locator('.accounts-table tbody tr', { hasText: name })
const MORE = /Hiện thêm lựa chọn|Show more options/
const READ = /^Đọc lại số liệu Muse/
/** Chọn các hàng rồi bấm "Đọc lại số liệu Muse" trong menu chuột phải. */
const readAgain = async (first, last) => {
  await row(first).locator('td.col-id').click()
  if (last)
    await row(last)
      .locator('td.col-id')
      .click({ modifiers: ['Shift'] })
  await row(first).locator('td.col-id').click({ button: 'right' })
  await page.getByRole('menuitem', { name: READ }).click()
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const counts = (x) => [x.videosToday, x.requestsToday, x.requestsWithVideo]
const lengths = (x) => [x.videoSecondsToday, x.videosWithoutLength]

await shot('chua-doc')
// Ghi lại từng lần số liệu đổi để biết phần nào đọc xong trước.
await page.evaluate(() => {
  window.museLog = []
  window.api.onMuseUsage((x) => window.museLog.push([x.accountId, x.reading, x.chatsReading]))
})
await readAgain('Video 1', 'Trang lạ')
await page.waitForTimeout(300)
await shot('dang-doc')
let u = await settled()
const log = await page.evaluate(() => window.museLog)
const chatsDone = log.findIndex(([, , chats]) => !chats)
const quotaDone = log.findLastIndex(([, quota, chats]) => !quota && chats)
check(
  chatsDone > quotaDone && log.filter(([, quota, chats]) => !quota && chats).length === 5,
  'đọc hạn mức của cả 5 tài khoản rồi mới tới khung chat',
  JSON.stringify(log),
)
check(
  u[v1.id].quota?.weekUsed === 100 && u[v1.id].quota.extraLeft === 570200000,
  'đọc hạn mức',
  JSON.stringify(u[v1.id]),
)
check(/-12-31$/.test(u[v1.id].quota?.weekResetsOn ?? ''), 'ngày đặt lại')
check(u[odd.id].error === 'unreadable' && u[odd.id].quota === null, 'trang lạ: không đoán')

// Main: 1 + 2 + 1 + 1 (Muse tự gửi) video, 4 yêu cầu, 3 có video; chat phụ: 1 video, 1 yêu cầu.
check(
  same(counts(u[v1.id]), [6, 5, 4]),
  'đếm hôm nay ở Main chat và chat phụ, không tính hôm qua',
  JSON.stringify(u[v1.id]),
)
check(
  same(counts(u[v2.id]), [2, 2, 2]) && u[v2.id].chatsError === null,
  'chưa có chat phụ: đọc đủ, không phải lỗi',
  JSON.stringify(u[v2.id]),
)
check(
  same(counts(u[v3.id]), [0, 0, 0]) && u[v3.id].chatsReadAt !== null,
  'chat trống là 0, không phải lỗi',
  JSON.stringify(u[v3.id]),
)
check(
  u[spare.id].chatsError === 'unreadable' && u[spare.id].quota?.weekUsed === 12,
  'không thấy khung chat thì báo, hạn mức vẫn còn',
  JSON.stringify(u[spare.id]),
)
const hidden = await app.evaluate(
  ({ webContents }) =>
    webContents.getAllWebContents().filter((w) => w.getURL().includes('muse.ai')).length,
)
check(hidden === 0, 'trang ẩn đã đóng', String(hidden))

// Có tin mới, và hết đăng nhập.
states[v1.uid].chats[0].items.push(...made('m6', 'a6.mp4'))
await setMuse(v1.uid, { chats: states[v1.uid].chats })
await setMuse(v2.uid, { out: true })
await readAgain('Video 1', 'Video 2')
u = await settled()
check(same(counts(u[v1.id]), [7, 6, 5]), 'đếm thêm tin mới', JSON.stringify(u[v1.id]))
check(same(lengths(u[v1.id]), [42, 0]), 'tổng độ dài 7 video', JSON.stringify(u[v1.id]))
check(
  same(lengths(u[v2.id]), [6, 1]),
  'trang tiếng Việt: có độ dài, biết video nào thiếu',
  JSON.stringify(u[v2.id]),
)
check(
  u[v2.id].chatsError === 'signedOut' && same(counts(u[v2.id]), [2, 2, 2]),
  'hết đăng nhập giữ số cũ',
  JSON.stringify(u[v2.id]),
)

// MCP thật.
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
const listed = await call('get_muse_usage')
check(
  !listed.text.includes('@example.com') &&
    /"videos_today": ?7/.test(listed.text) &&
    /"video_seconds_today": ?42/.test(listed.text) &&
    /"videos_without_length": ?1/.test(listed.text) &&
    /"video_requests_with_video": ?5/.test(listed.text),
  'AI xem số',
  listed.text,
)
check(!/con mèo|corgi|a1\.mp4/.test(listed.text), 'AI không thấy chữ trong chat', listed.text)
await setMuse(v2.uid, { week: 85, out: false })
const fresh = await call('refresh_muse_usage', { account_id: v2.id })
check(/"week_left_percent": ?15/.test(fresh.text), 'AI đọc lại ngay', fresh.text)
await settled()
await client.close()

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
const videoCells = await page.locator('.muse-cell strong', { hasText: ' / ' }).allInnerTexts()
check(same(videoCells, ['7 / 0:42', '2 / 0:06+', '0 / 0:00']), 'số / độ dài', videoCells.join())
const videoHead = page.getByRole('columnheader', { name: /^Video hôm nay/ })
await videoHead.hover()
const tip = page.getByRole('tooltip')
check(
  (await tip.innerText()) === 'Số video hôm nay / Tổng độ dài các video',
  'rê vào tiêu đề hiện chú thích',
)
const tipBox = await tip.boundingBox()
check(tipBox.x >= 0 && tipBox.x + tipBox.width <= 1280, 'chú thích không tràn cửa sổ')
await shot('re-chuot')
await page.mouse.move(5, 700)
const quotaTexts = await row('Video 1').locator('.muse-value').allInnerTexts()
check(
  same(quotaTexts, ['đã dùng 100%', 'còn 570,2 triệu token']),
  'hạn mức ghi đã dùng, số token còn',
  quotaTexts.join(),
)
await row('Video 1').locator('.muse-extra').hover()
check((await tip.innerText()) === 'Đã dùng 43% (còn 570,2 triệu token)', 'rê vào Bổ sung hiện đủ')
await shot('re-bo-sung')
await page.mouse.move(5, 700)

await row('Video 1').locator('.table-cookies button').first().click()
await page.locator('.cookie-body').waitFor()
check(true, 'bấm số cookie mở hộp Cookie')
await page.waitForTimeout(300)
await shot('hop-cookie')
await page.keyboard.press('Escape')
await row('Video 1').locator('td.col-id').click({ button: 'right' })
await page.waitForTimeout(200)
const texts = (scope) =>
  scope.locator(':scope > button, :scope > .menu-row > .menu-item').allInnerTexts()
const menu = page.locator('.menu-list:not(.submenu)')
const sub = page.locator('.submenu')
check(
  same(
    (await texts(menu)).map((x) => x.trim()),
    ['Bật', 'Đi tới', 'Sửa', 'Đọc lại số liệu Muse', 'Hiện thêm lựa chọn', 'Xóa'],
  ),
  'menu ngắn, đúng thứ tự',
  (await texts(menu)).join(),
)
await shot('chuot-phai')
/** Chữ (i): rê chuột hoặc bấm thì hiện chú thích có mũi nhọn trỏ vào (i), không đọc, menu vẫn mở. */
const info = menu.locator('.info-tip-button')
const pointed = async (what, target = info) => {
  const [t, a, i] = await Promise.all([
    tip.boundingBox(),
    tip.locator('.tooltip-arrow').boundingBox(),
    target.boundingBox(),
  ])
  const win = await page.evaluate(() => window.innerWidth)
  const middle = Math.abs(a.x + a.width / 2 - (i.x + i.width / 2)) < 1.5
  const apart = t.y + t.height <= i.y || t.y >= i.y + i.height
  check(
    middle && apart && t.x >= 0 && t.x + t.width <= win,
    `mũi nhọn trỏ đúng chỗ, chú thích không đè (${what})`,
    JSON.stringify({ t, a, i }),
  )
}
await info.hover()
check((await tip.innerText()) === 'Đọc hạn mức, video, tác vụ', 'rê vào (i) hiện chú thích')
await pointed('rê chuột')
await shot('chu-i')
await info.click()
await page.mouse.move(5, 700)
check(await tip.isVisible(), 'bấm (i) thì chú thích ở lại')
check(
  (await usage()).every((x) => !x.reading && !x.chatsReading),
  'bấm (i) không đọc',
)
await page.keyboard.press('Escape')
check((await tip.count()) === 0 && (await menu.isVisible()), 'Esc chỉ tắt chú thích')
/** Bảng con nằm trọn trong cửa sổ, không đè chữ của menu lớn (chỉ chồng mép vài px như Windows). */
const beside = async (what) => {
  const [a, b] = [await menu.boundingBox(), await sub.boundingBox()]
  const win = await page.evaluate(() => [window.innerWidth, window.innerHeight])
  const inside = b.x >= 0 && b.y >= 0 && b.x + b.width <= win[0] && b.y + b.height <= win[1]
  const apart = b.x >= a.x + a.width - 4 || b.x + b.width <= a.x + 4
  check(inside && apart, `bảng con nằm cạnh menu (${what})`, JSON.stringify({ a, b, win }))
}
await page.getByRole('menuitem', { name: MORE }).hover()
await sub.waitFor()
await beside('rê chuột')
await shot('chuot-phai-them')
const second = await sub.locator('button').nth(1).boundingBox()
await page.mouse.move(second.x + 20, second.y + 10, { steps: 8 })
await page.waitForTimeout(500)
check(await sub.isVisible(), 'rê sang bảng con thì bảng con vẫn mở')
await page.getByRole('menuitem', { name: 'Sửa', exact: true }).hover()
await page.waitForTimeout(500)
check((await sub.count()) === 0, 'rê sang mục khác thì bảng con đóng')
await page.getByRole('menuitem', { name: MORE }).focus()
await page.keyboard.press('ArrowRight')
await sub.waitFor()
await page.keyboard.press('Escape')
check((await sub.count()) === 0 && (await menu.isVisible()), 'Esc lần đầu chỉ đóng bảng con')
await page.keyboard.press('Escape')
check((await menu.count()) === 0, 'Esc lần hai đóng menu')
// Nhiều tài khoản.
await row('Video 1').locator('td.col-id').click()
await row('Video 3')
  .locator('td.col-id')
  .click({ modifiers: ['Shift'] })
await row('Video 2').locator('td.col-id').click({ button: 'right' })
await page.getByRole('menuitem', { name: MORE }).click()
await sub.waitFor()
await shot('chuot-phai-nhieu')
await page.keyboard.press('Escape')
await info.hover()
await shot('chu-i-nhieu')
for (const theme of ['light', 'dark', 'modern']) {
  await page.evaluate((x) => window.api.setTheme(x), theme)
  await page.waitForTimeout(250)
  await shot(`chu-i-${theme}`)
}
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
if (!(await page.locator('.accounts-table').isVisible())) await openAccounts()
await size(900, 640)
await shot('sau-900')
// Bấm chuột phải sát mép phải: bảng con mở sang trái.
const table = await page.locator('.accounts-table-scroll').boundingBox()
await page.mouse.click(table.x + table.width - 30, table.y + 120, { button: 'right' })
await info.hover()
await pointed('sát mép phải')
await shot('chu-i-900')
await page.getByRole('menuitem', { name: MORE }).hover()
await sub.waitFor()
await beside('sát mép phải')
await shot('chuot-phai-900')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await size(1280, 760)
await page.evaluate(() => window.localStorage.setItem('tabby.language', 'en'))
await page.reload()
await page.waitForSelector('.sidebar-content')
await openAccounts()
await noCut('en')
await shot('sau-en')
await row('Video 1').locator('td.col-id').click({ button: 'right' })
await page.getByRole('menuitem', { name: MORE }).hover()
await sub.waitFor()
await beside('en')
await shot('chuot-phai-en')
await info.hover()
await pointed('en')
await shot('chu-i-en')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
const mcpInfo = page.locator('.accounts-table th .info-tip-button')
await mcpInfo.scrollIntoViewIfNeeded()
await mcpInfo.hover()
await pointed('cột MCP', mcpInfo)
await shot('chu-i-cot-mcp')
await app.close()

// Mở lại app: tự đọc mọi tài khoản Muse, không cần bấm; số cũ vẫn còn trong lúc chờ.
app = await launch(4000)
await install(app, states)
page = await app.firstWindow()
await passVault(page)
const kept = Object.fromEntries((await usage()).map((x) => [x.accountId, x]))
check(same(counts(kept[v1.id]), [7, 6, 5]), 'mở lại app vẫn còn số', JSON.stringify(kept[v1.id]))
for (let i = 0; i < 100; i++) {
  if (
    (await usage()).every(
      (x) => x.reading || x.chatsReading || x.readAt !== kept[x.accountId].readAt,
    )
  )
    break
  await page.waitForTimeout(100)
}
u = await settled()
check(
  [v1, v2, v3].every(
    (a) =>
      u[a.id].readAt > kept[a.id].readAt &&
      u[a.id].chatsReadAt > kept[a.id].chatsReadAt &&
      u[a.id].chatsError === null,
  ),
  'mở app thì tự đọc hết',
  JSON.stringify(u),
)
check(same(counts(u[v1.id]), [7, 6, 5]), 'đọc lại không đếm hai lần', JSON.stringify(u[v1.id]))
await app.close()
console.log(failed === 0 ? 'ALL OK' : `${failed} FAILED`, out)
process.exit(failed === 0 ? 0 : 1)

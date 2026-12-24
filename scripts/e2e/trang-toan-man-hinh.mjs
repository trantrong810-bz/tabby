// Trang web toàn màn hình (docs/plans/trang-toan-man-hinh.md): chạy app thật với một trang có video giả,
// kiểm tra trang phủ kín cửa sổ, thoát về đúng chỗ, và trang nền không tự chiếm màn hình.
// Trên Linux cần một trình quản lý cửa sổ (openbox) thì cửa sổ mới toàn màn hình được:
//   npm run build && xvfb-run -a -s "-screen 0 1600x900x24" \
//     sh -c 'openbox & sleep 1; node scripts/e2e/trang-toan-man-hinh.mjs'
// SHOTS=<thư mục> để lưu ảnh cả màn hình (cần lệnh `import` của ImageMagick).
/* global window */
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

const site = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><title>${req.url}</title>
<style>body{margin:0;font:18px sans-serif;background:#fff}
#v{width:640px;height:360px;margin:24px;background:linear-gradient(135deg,#1d3557,#e76f51);color:#fff;
display:flex;align-items:center;justify-content:center;font-size:40px}
#v:fullscreen{width:100%;height:100%;margin:0}</style>
<div id=v onclick="v.requestFullscreen()">▶ Video</div>
<p style="margin:24px">Trang thử ${req.url}</p>`)
})
await new Promise((r) => site.listen(0, '127.0.0.1', r))
const home = `http://127.0.0.1:${site.address().port}/`

const env = { ...process.env, TABBY_E2E_PLAIN_OS_KEY: '1' }
delete env.ELECTRON_RENDERER_URL
delete env.ELECTRON_RUN_AS_NODE
const app = await electron.launch({
  executablePath: electronPath(repo),
  args: [
    repo,
    `--user-data-dir=${mkdtempSync(join(tmpdir(), 'tabby-full-'))}`,
    '--disable-gpu',
    ...SANDBOX_ARGS,
  ],
  env,
})
const page = await app.firstWindow()
page.setDefaultTimeout(8000)
await passVault(page)
const [one, two] = await page.evaluate(async (home) => {
  const type = await window.api.createAccountType({ name: 'Xem phim', homeUrl: home, color: null })
  const make = (label) =>
    window.api.createAccount({ typeId: type.id, nickname: label, username: null })
  return [(await make('Một')).id, (await make('Hai')).id]
}, home)
await page.reload()
await page.waitForSelector('.sidebar-content')

/** Cửa sổ và các view trang web (thứ tự mở). */
const state = () =>
  app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    const [width, height] = win.getContentSize()
    const views = win.contentView.children
      .filter((v) => v.webContents?.getURL().startsWith('http://127.0.0.1'))
      .map((v) => ({ ...v.getBounds(), visible: v.getVisible(), title: v.webContents.getTitle() }))
    return { full: win.isFullScreen(), width, height, views }
  })
const until = async (test, ms = 5000) => {
  const end = Date.now() + ms
  for (;;) {
    const now = await state()
    if (test(now) || Date.now() > end) return now
    await page.waitForTimeout(100)
  }
}
/** Gửi chuột hoặc phím thẳng vào trang thứ `index`. */
const send = (index, ...events) =>
  app.evaluate(
    ({ BrowserWindow }, { index, events }) => {
      const wc = BrowserWindow.getAllWindows()[0].contentView.children.filter((v) =>
        v.webContents?.getURL().startsWith('http://127.0.0.1'),
      )[index].webContents
      wc.focus()
      for (const event of events) wc.sendInputEvent(event)
    },
    { index, events },
  )
const at = { x: 200, y: 150, button: 'left', clickCount: 1 }
const clickVideo = (index) => send(index, { type: 'mouseDown', ...at }, { type: 'mouseUp', ...at })
const press = (index, keyCode, modifiers = []) =>
  send(index, { type: 'keyDown', keyCode, modifiers })
const covers = (s, i) =>
  s.full &&
  s.views[i]?.visible &&
  s.views[i].x === 0 &&
  s.views[i].y === 0 &&
  s.views[i].width === s.width &&
  s.views[i].height === s.height
const enter = async (index) => {
  await clickVideo(index)
  const s = await until((now) => covers(now, index))
  await page.waitForTimeout(300)
  return s
}
const shot = async (name) => {
  if (!shots) return
  await page.waitForTimeout(500)
  execFileSync('import', ['-window', 'root', join(shots, `${name}.png`)])
}
const box = (v) => JSON.stringify([v?.x, v?.y, v?.width, v?.height])

await page.evaluate((id) => window.api.openTab(id), one)
const before = await until(
  (s) => s.views[0]?.visible && s.views[0].x > 0 && s.views[0].title === '/',
)
await page.waitForTimeout(500)
await shot('1-binh-thuong')
let s = await enter(0)
await shot('2-toan-man-hinh')
check('page covers the whole screen', covers(s, 0), JSON.stringify(s))
if (process.env.ONLY_SHOTS) {
  await app.close()
  site.close()
  process.exit(0)
}
s = await state()
check('it still covers the screen after the window settles', covers(s, 0), JSON.stringify(s))

const restored = (now) => !now.full && box(now.views[0]) === box(before.views[0])
await press(0, 'Escape')
s = await until(restored)
check('Escape puts the page back where it was', restored(s), JSON.stringify(s))
await shot('3-sau-esc')

await enter(0)
await press(0, 'k', ['control'])
s = await until((now) => !now.full && !now.views[0].visible)
check('Ctrl+K leaves full screen and shows the palette', !s.full && !s.views[0].visible)
await page.keyboard.press('Escape')
s = await until((now) => restored(now) && now.views[0].visible)
check('the page is back after the palette closes', restored(s) && s.views[0].visible)

await enter(0)
await press(0, 'l', ['control'])
s = await until(restored)
check('Ctrl+L leaves full screen', restored(s), JSON.stringify(s))

await enter(0)
await page.evaluate((id) => window.api.openTab(id), two)
s = await until((now) => !now.full && now.views[1]?.visible && now.views[1].title === '/')
check(
  'opening another account leaves full screen',
  !s.full && s.views[1]?.visible && box(s.views[1]) === box(before.views[0]),
  JSON.stringify(s),
)

// Trang ẩn không nhận chuột: xin toàn màn hình bằng lệnh có kèm thao tác người dùng.
const taken = await app.evaluate(async ({ BrowserWindow }) => {
  const win = BrowserWindow.getAllWindows()[0]
  const wc = win.contentView.children.find((v) =>
    v.webContents?.getURL().startsWith('http://127.0.0.1'),
  ).webContents
  const events = []
  win.on('enter-full-screen', () => events.push('window'))
  wc.on('enter-html-full-screen', () => events.push('page'))
  wc.executeJavaScript('v.click()', true).catch(() => undefined)
  await new Promise((r) => setTimeout(r, 1000))
  return events
})
check('a background page cannot take the screen', taken.length === 0, taken.join())

await enter(1)
await page.evaluate((id) => window.api.closeTab(id), two)
s = await until(restored)
check(
  'closing the full screen tab shrinks the window',
  restored(s) && s.views.length === 1,
  JSON.stringify(s),
)

await app.close()
site.close()
console.log(failed === 0 ? 'OK' : `${failed} FAILED`)
process.exit(failed === 0 ? 0 : 1)

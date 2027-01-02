/* global window, document */
// Tiện ích Tải video trên app thật, với yt-dlp giả (fake-yt-dlp.mjs) và máy chủ bộ công cụ giả trên 127.0.0.1:
// bảng tiện ích, tải bộ công cụ lần đầu (hủy, lỗi mã kiểm tra, xong), dán link, tải, playlist, lỗi, chuông,
// hộp Tải về, MCP, mở lại app.
// Chạy: npm run build && npm run e2e -- tai-video
// Có SHOTS=<thư mục> thì chụp ảnh.
import { _electron as electron } from 'playwright-core'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32 } from 'node:zlib'
import { SANDBOX_ARGS, electronPath, mainWindow, passVault } from './helpers.mjs'

const repo = join(import.meta.dirname, '../..')
const shots = process.env.SHOTS
if (shots) mkdirSync(shots, { recursive: true })
const dataDir = mkdtempSync(join(tmpdir(), 'tabby-video-'))
const dlDir = mkdtempSync(join(tmpdir(), 'tabby-video-dl-'))

/** File zip không nén. */
function zip(files) {
  const parts = []
  const index = []
  let at = 0
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text)
    const title = Buffer.from(name)
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0)
    common.writeUInt32LE(crc32(data), 10)
    common.writeUInt32LE(data.length, 14)
    common.writeUInt32LE(data.length, 18)
    common.writeUInt16LE(title.length, 22)
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), common, title, data)
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(at, 10)
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, title)
    at += 30 + title.length + data.length
  }
  const list = Buffer.concat(index)
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06', 0, 'latin1')
  const count = Object.keys(files).length
  end.writeUInt16LE(count, 8)
  end.writeUInt16LE(count, 10)
  end.writeUInt32LE(list.length, 12)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, list, end])
}

const DENO = 'deno-x86_64-pc-windows-msvc.zip'
const FFMPEG = 'ffmpeg-master-latest-win64-gpl-shared.zip'
const program = '#!/bin/sh\nexit 0\n'
// File "rac" không phải video, còn lại là video tốt.
const probe = `#!/bin/sh
for f; do :; done
grep -q rac "$f" && exit 1
echo '{"streams":[{"codec_type":"video"}]}'
`
const kit = {
  'yt-dlp.exe': readFileSync(join(import.meta.dirname, 'fake-yt-dlp.mjs')),
  [DENO]: zip({ deno: program }),
  [FFMPEG]: zip({ 'ffmpeg-x/bin/ffmpeg': program, 'ffmpeg-x/bin/ffprobe': probe }),
}
const sha = (file) => createHash('sha256').update(kit[file]).digest('hex')
let wrongSum = false
/** Máy chủ giữ các file zip lại tới khi được mở, để xem màn đang tải. */
let holding = true
let held = []
const letGo = () => {
  holding = false
  for (const send of held) send()
  held = []
}
const server = createServer((req, res) => {
  const file = req.url.slice(1)
  if (file === 'SHA2-256SUMS') return res.end(`${sha('yt-dlp.exe')}  yt-dlp.exe\n`)
  if (file === `${DENO}.sha256sum`)
    return res.end(`${wrongSum ? '0'.repeat(64) : sha(DENO)}  ${DENO}\n`)
  if (file === 'checksums.sha256') return res.end(`${sha(FFMPEG)}  ${FFMPEG}\n`)
  if (!kit[file]) return res.writeHead(404).end()
  res.setHeader('content-length', kit[file].length)
  const send = () => res.end(kit[file])
  if (holding && file === DENO) {
    res.flushHeaders()
    held.push(send)
  } else send()
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const origin = `http://127.0.0.1:${server.address().port}`

const env = {
  ...process.env,
  TABBY_E2E_DOWNLOADS_DIR: dlDir,
  TABBY_E2E_VIDEO_LOCAL: '1',
  TABBY_E2E_VIDEO_KIT_URL: origin,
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
    console.log(`FAIL ${name}: ${err.stack}`)
  }
}

const cover = readFileSync(join(repo, 'build/icon.png')).toString('base64')
let app
let page
async function launch() {
  app = await electron.launch({
    executablePath: electronPath(repo),
    args: [repo, `--user-data-dir=${dataDir}`, ...SANDBOX_ARGS],
    env,
  })
  page = await mainWindow(app)
  page.setDefaultTimeout(8000)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].setContentSize(1280, 860)
  })
  // Ảnh bìa chỉ lấy từ máy công khai: trả lời thay cho mạng, ở đúng phiên lấy ảnh.
  await app.evaluate(({ session }, png) => {
    session.fromPartition('tabby-favicons').fetch = () =>
      Promise.resolve(new Response(Buffer.from(png, 'base64')))
  }, cover)
  await passVault(page)
}
const shot = async (name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) })
}
const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
const tab = () => page.getByRole('tab', { name: 'Tải video' })
const link = () => page.getByLabel('Link video')
const row = (title) => page.locator('.video-list li', { hasText: title })
const openUtility = async () => {
  await page.locator('[data-feature="utilities"]').click()
  await button('Tải video', page.getByRole('dialog', { name: 'Tiện ích' })).click()
}
/** `waitForFunction` coi Promise là đúng ngay, nên hỏi trạng thái bằng vòng lặp. */
const until = async (ok, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end;) {
    const state = await page.evaluate(() => window.api.getVideoState())
    if (ok(state)) return state
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('video state did not change in time')
}

await launch()

await check('the utility menu opens from the left bar and closes with Esc', async () => {
  const icon = page.locator('[data-feature="utilities"]')
  await icon.click()
  await page.getByRole('dialog', { name: 'Tiện ích' }).waitFor()
  await shot('01-bang-tien-ich')
  await page.keyboard.press('Escape')
  await page.getByRole('dialog', { name: 'Tiện ích' }).waitFor({ state: 'detached' })
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.feature), 'utilities')
})

await check('first time: a loader, and cancel goes back to the page', async () => {
  await openUtility()
  await page.getByText('Đang tải tiện ích…').waitFor()
  await shot('02-tai-lan-dau')
  await button('Hủy').click()
  await tab().waitFor({ state: 'detached' })
  await until((s) => s.kit.status === 'missing')
  assert.ok(!existsSync(join(dataDir, 'video-kit', 'deno')))
})

await check('a tool with the wrong checksum is refused, then trying again works', async () => {
  wrongSum = true
  letGo()
  await openUtility()
  await page.getByText(/không khớp mã kiểm tra/).waitFor()
  await shot('02b-tai-loi')
  wrongSum = false
  await button('Thử lại').click()
  await link().waitFor()
  await shot('03-san-sang')
})

await check('a link shows its video, and downloads as 480p MP4', async () => {
  await link().fill(`${origin}/watch?v=a&cham=1`)
  await page.getByRole('heading', { name: /Cách gói bánh chưng/ }).waitFor()
  assert.equal(await page.getByRole('radio', { name: /480p/ }).getAttribute('aria-checked'), 'true')
  assert.ok(await page.getByRole('radio', { name: /4K/ }).isDisabled())
  await page.getByRole('img', { name: 'Ảnh bìa video' }).waitFor()
  await shot('04-da-dan-link')
  await page.locator('.video-start').getByRole('button').click()
  await row('bánh chưng').getByRole('progressbar').waitFor()
  await page.waitForFunction(() => /còn \d+ giây/.test(document.body.innerText))
  await shot('05-dang-tai')
})

await check('closing the tab keeps downloading; Downloads shows it without Pause', async () => {
  await button('Đóng Tải video').click()
  await page.locator('[data-feature="downloads"]').click()
  const item = page.getByRole('dialog').locator('li', { hasText: 'bánh chưng' })
  await item.waitFor()
  assert.equal(await item.getByRole('button', { name: 'Tạm dừng' }).count(), 0)
  await shot('05b-hop-tai-ve')
  await page.keyboard.press('Escape')
  await until((s) => s.jobs[0].state === 'done')
  assert.deepEqual(readdirSync(dlDir), ['Cách gói bánh chưng vuông không cần khuôn [a].mp4'])
})

await check('the bell tells about the tools and the video, and leads back to them', async () => {
  // Lỗi mã kiểm tra, sẵn sàng, tải xong video.
  await button('Thông báo (3 mới)').click()
  const panel = page.getByRole('dialog', { name: /Thông báo/ })
  await panel.getByText(/đã sẵn sàng/).waitFor()
  await shot('06-thong-bao')
  await panel.getByText(/Đã tải xong video/).click()
  await row('bánh chưng').getByRole('button', { name: 'Mở file' }).waitFor()
})

await check('a playlist asks first, then downloads every video', async () => {
  await link().fill(`${origin}/watch?v=a&list=T`)
  await page.getByText(/“Món Tết miền Bắc” có 3 video/).waitFor()
  await page.getByRole('radio', { name: /Tải cả 3 video/ }).check()
  await shot('07-playlist')
  await button('Tải 3 video').click()
  await until((s) => s.jobs.filter((j) => j.state === 'done').length === 4)
  assert.equal(readdirSync(dlDir).length, 4)
  // Video trong playlist cũng có ảnh bìa.
  await page.locator('.video-list li img').nth(3).waitFor()
  await shot('07b-playlist-xong')
})

await check('a protected video says why', async () => {
  await link().fill(`${origin}/drm`)
  await page.getByText('Video này có khóa bản quyền (DRM) nên không tải được.').waitFor()
  await shot('08-loi')
  await button('Xóa', page.locator('.video-link')).click()
})

await check('garbage instead of a video is an error, and no file is kept', async () => {
  const before = readdirSync(dlDir)
  await link().fill(`${origin}/watch?v=rac`)
  await page.getByRole('heading', { name: 'Video rac' }).waitFor()
  await page.locator('.video-start').getByRole('button').click()
  const state = await until((s) => s.jobs[0].title === 'Video rac' && s.jobs[0].state === 'failed')
  assert.equal(state.jobs[0].error, 'broken')
  assert.deepEqual(readdirSync(dlDir), before)
  await row('Video rac').getByRole('button', { name: 'Bỏ khỏi danh sách' }).click()
  await row('Video rac').waitFor({ state: 'detached' })
})

await check('AI downloads a video through MCP, retrying once after a network error', async () => {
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
    return r.isError ? { error: text } : JSON.parse(text)
  }
  const asked = await call('download_video', {
    url: `${origin}/watch?v=a&list=T`,
    whole_playlist: true,
  })
  assert.equal(asked.started, false)
  assert.equal(asked.playlist.playlist_count, 3)
  const started = await call('download_video', {
    url: `${origin}/watch?v=b&hong=1`,
    format: 'mp3',
  })
  assert.equal(started.started, true, JSON.stringify(started))
  const end = await call('wait_for_video', { video_id: started.video_ids[0], timeout_seconds: 30 })
  assert.equal(end.video.state, 'done', JSON.stringify(end))
  assert.ok(end.video.path.endsWith('.mp3') && existsSync(end.video.path))
  const drm = await call('get_video_info', { url: `${origin}/drm` })
  assert.match(drm.error, /DRM/)
  // AI đặt tải cũng hiện trong danh sách của người dùng.
  await page.locator('.video-list li').nth(4).waitFor()
  await client.close()
})

await check('a download cut off by closing the app is an error that can be retried', async () => {
  await link().fill(`${origin}/watch?v=c&cham=1`)
  await page.getByRole('heading', { name: 'Dưa hành' }).waitFor()
  await page.locator('.video-start').getByRole('button').click()
  await row('Dưa hành').first().getByRole('progressbar').waitFor()
  await app.close()
  await launch()
  await openUtility()
  const cut = row('Dưa hành').filter({ hasText: 'Tabby tắt giữa chừng.' })
  await cut.waitFor()
  await shot('09-mo-lai-app')
  await cut.getByRole('button', { name: 'Thử lại' }).click()
  await cut.waitFor({ state: 'detached' })
})

await app.close()
server.close()
process.exit(failures ? 1 : 0)

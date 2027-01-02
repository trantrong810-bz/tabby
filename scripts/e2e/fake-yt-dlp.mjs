#!/usr/bin/env node
// yt-dlp giả cho tai-video.mjs: cùng tham số và cùng kiểu dòng in ra, không dùng mạng.
// Link quyết định kết quả: /drm lỗi khóa bản quyền, /hong-mot-lan lỗi lần đầu, ?list= là playlist ba video,
// ?rieng cần cookie tên xs.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
if (args.includes('--list-extractors')) {
  console.log(
    'facebook\nyoutube\nyoutube:tab\nTikTok\nvimeo\nFptPlay\nAcFun (CURRENTLY BROKEN)\ngeneric',
  )
  process.exit(0)
}
const url = new URL(args.at(-1))
const after = (flag, start = '') =>
  args.find((a, i) => args[i - 1] === flag && a.startsWith(start))?.slice(start.length) ?? ''
const fail = (message) => {
  console.error(`ERROR: [Fake] x: ${message}`)
  process.exit(1)
}
const TITLES = { a: 'Cách gói bánh chưng vuông không cần khuôn', b: 'Canh măng khô', c: 'Dưa hành' }
const video = (id) => ({
  _type: 'video',
  id,
  title: TITLES[id] ?? `Video ${id}`,
  uploader: 'Bếp Nhà Mình',
  extractor_key: 'Youtube',
  webpage_url: `${url.origin}/watch?v=${id}`,
  thumbnail: `https://anh.example.com/${id}.png`,
  duration: 504,
  formats: [
    { vcodec: 'none', acodec: 'mp4a.40.2', filesize: 8_000_000 },
    ...[360, 480, 720, 1080].map((height) => ({
      width: (height * 16) / 9,
      height,
      vcodec: 'avc1',
      acodec: 'none',
      filesize: height * 90_000,
    })),
  ],
})
const id = url.searchParams.get('v') ?? 'a'

if (url.pathname === '/drm') fail('The requested site is known to use DRM protection')
const jar = after('--cookies')
if (url.searchParams.has('rieng') && !(jar && /\txs\t/.test(readFileSync(jar, 'utf8'))))
  fail('This video is only available for registered users. Use --cookies to sign in')
if (args.includes('--dump-single-json')) {
  const whole = url.searchParams.has('list') && args.includes('--yes-playlist')
  const data = whole
    ? { _type: 'playlist', title: 'Món Tết miền Bắc', entries: ['a', 'b', 'c'].map(video) }
    : video(id)
  console.log(JSON.stringify(data))
  process.exit(0)
}

const dir = after('--paths', 'home:')
const name = after('--output').replaceAll('%%', '%')
const mark = join(after('--cache-dir'), 'hong-mot-lan')
if (url.searchParams.has('hong') && !existsSync(mark)) {
  mkdirSync(after('--cache-dir'), { recursive: true })
  writeFileSync(mark, '')
  fail('Unable to download webpage: timed out')
}
const total = 48_000_000
const steps = url.searchParams.has('cham') ? 60 : 8
for (let i = 1; i <= steps; i++) {
  await new Promise((r) => setTimeout(r, 150))
  const status = i === steps ? 'finished' : 'downloading'
  console.log(`TABBY-DL ${status} ${Math.round((total * i) / steps)} ${total} NA 3300000`)
}
writeFileSync(
  join(dir, name.replace('%(ext)s', after('--audio-format') || 'mp4')),
  id === 'rac' ? 'rac' : 'video',
)

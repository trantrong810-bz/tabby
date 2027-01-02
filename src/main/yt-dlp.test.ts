import { describe, expect, it } from 'vitest'
import { validateVideoRequest, validateVideoUrl } from '../shared/videos'
import {
  classifyError,
  downloadArgs,
  infoArgs,
  parsePlaylist,
  parseProgress,
  parseVideo,
  videoStem,
  worthRetry,
  type KitPaths,
} from './yt-dlp'

const kit: KitPaths = { ytDlp: 'Y', deno: 'D', ffmpegDir: 'F', cacheDir: 'C' }
const URL_ = 'https://www.youtube.com/watch?v=abc'
const fmt = (width: number, height: number, more: object = {}) => ({
  width,
  height,
  vcodec: 'avc1.64',
  acodec: 'none',
  ...more,
})

describe('links', () => {
  it('accepts web links only, and adds https', () => {
    expect(validateVideoUrl(' youtu.be/abc ')).toBe('https://youtu.be/abc')
    for (const bad of ['file:///c:/x', 'javascript:alert(1)', 'https://a:b@x.vn/', '', '--exec', 7])
      expect(() => validateVideoUrl(bad)).toThrow()
  })

  it('checks every field of a request', () => {
    const ok = { url: URL_, format: 'mp4', quality: 480, subtitles: ['vi', 'vi'], playlist: false }
    expect(validateVideoRequest(ok)).toEqual({ ...ok, subtitles: ['vi'] })
    for (const bad of [{ format: 'exe' }, { quality: 481 }, { subtitles: ['x'] }, { playlist: 1 }])
      expect(() => validateVideoRequest({ ...ok, ...bad })).toThrow()
  })
})

describe('arguments', () => {
  const target = {
    url: URL_,
    request: { format: 'mp4' as const, quality: 1080 as const, subtitles: ['vi' as const] },
    dir: 'D:\\x',
    stem: '100% ngon',
    tempDir: 'T',
  }

  it('puts the link last, after --, so it can never be read as an option', () => {
    for (const args of [infoArgs(kit, URL_, false), downloadArgs(kit, target)]) {
      expect(args.slice(-2)).toEqual(['--', URL_])
      expect(args).toContain('--ignore-config')
    }
  })

  it('asks for the quality, and keeps % in the name from being a template', () => {
    const args = downloadArgs(kit, target)
    expect(args[args.indexOf('--format-sort') + 1]).toContain('res:1080')
    expect(args[args.indexOf('--output') + 1]).toBe('100%% ngon.%(ext)s')
    expect(args[args.indexOf('--sub-langs') + 1]).toBe('vi')
  })

  it('takes only the sound for mp3', () => {
    const args = downloadArgs(kit, {
      ...target,
      request: { format: 'mp3', quality: 480, subtitles: [] },
    })
    expect(args).toContain('--extract-audio')
    expect(args).not.toContain('--remux-video')
    expect(args).not.toContain('--write-subs')
  })

  it('names files by title and id', () => {
    expect(videoStem('  Bánh \n chưng ', 'k3')).toBe('Bánh chưng [k3]')
    expect(videoStem('', 'k3')).toBe('k3')
    expect([...videoStem('ố'.repeat(300), 'k3')].length).toBe(125)
  })
})

describe('parseVideo', () => {
  const data = {
    id: 'abc',
    title: 'Bánh chưng',
    extractor_key: 'Youtube',
    channel: 'Bếp',
    duration: 100,
    thumbnails: [
      { url: 'https://i/a.webp', width: 480 },
      { url: 'https://i/s.jpg', width: 120 },
      { url: 'https://i/m.jpg', width: 480 },
    ],
    formats: [
      { vcodec: 'none', acodec: 'mp4a.40.2', filesize: 10 },
      fmt(640, 360, { filesize: 50 }),
      fmt(854, 480, { filesize: 100 }),
      fmt(854, 480, { filesize: 70, vcodec: 'vp9' }),
      fmt(1920, 1080, { tbr: 8 }),
    ],
  }

  it('lists the qualities the video has, with sizes that include the sound', () => {
    const { info, videoId, thumbnailUrls, live } = parseVideo(data, URL_)
    expect(info).toMatchObject({
      title: 'Bánh chưng',
      site: 'YouTube',
      uploader: 'Bếp',
      seconds: 100,
    })
    expect(info.options).toEqual([
      { quality: 480, bytes: 110 },
      { quality: 720, bytes: 110 },
      { quality: 1080, bytes: 100_010 },
    ])
    expect(videoId).toBe('abc')
    expect(live).toBe(false)
    // Electron không đọc được WebP.
    expect(thumbnailUrls).toEqual(['https://i/m.jpg', 'https://i/s.jpg'])
  })

  it('counts wide films and vertical videos by their usual names', () => {
    const top = (width: number, height: number) =>
      parseVideo({ ...data, formats: [fmt(width, height)] }, URL_).info.options.at(-1)?.quality
    expect(top(1920, 800)).toBe(1080)
    expect(top(1080, 1920)).toBe(1080)
    expect(top(3840, 2160)).toBe(2160)
    expect(top(320, 240)).toBe(480)
  })

  it('still offers a download when the page tells nothing about sizes', () => {
    const plain = { id: 'x', title: 'x', extractor_key: 'Generic', url: 'https://a.vn/v.mp4' }
    expect(parseVideo(plain, 'https://www.a.vn/b').info).toMatchObject({
      site: 'a.vn',
      options: [{ quality: 480, bytes: null }],
      audioBytes: null,
    })
  })

  it('knows live videos', () => {
    expect(parseVideo({ ...data, is_live: true }, URL_).live).toBe(true)
  })
})

it('flattens a channel page and skips entries without a link', () => {
  const list = parsePlaylist(
    {
      title: 'Món Tết',
      extractor_key: 'YoutubeTab',
      entries: [
        { title: 'Videos', entries: [{ id: 'a', url: 'https://y/a', title: 'A', duration: 5 }] },
        { id: 'b', url: 'https://y/b', title: 'B', duration: 6 },
        { id: 'c', url: 'c' },
      ],
    },
    URL_,
  )
  expect(list).toMatchObject({ title: 'Món Tết', site: 'YouTube', seconds: 11 })
  expect(list.entries.map((e) => e.title)).toEqual(['A', 'B'])
})

it('reads progress lines and ignores everything else', () => {
  expect(parseProgress('TABBY-DL downloading 1024 NA 4096.5 2048.1')).toEqual({
    kind: 'bytes',
    finished: false,
    received: 1024,
    total: 4097,
    speed: 2048.1,
  })
  expect(parseProgress('TABBY-DL finished 9 9 NA NA')).toMatchObject({
    finished: true,
    speed: null,
  })
  expect(parseProgress('TABBY-PP started Merger')).toEqual({ kind: 'step' })
  expect(parseProgress('TABBY-PP started MoveFiles')).toBeNull()
  expect(parseProgress('[download] 5%')).toBeNull()
})

describe('errors', () => {
  it.each([
    ['ERROR: [x] 1: This video is DRM protected', 'drm'],
    ['ERROR: [youtube] a: Sign in to confirm you’re not a bot. Use --cookies', 'bot'],
    ['ERROR: [youtube] a: Private video. Sign in if you have been granted access', 'removed'],
    ['ERROR: [Instagram] a: You need to log in to access this content', 'login'],
    [
      'ERROR: [youtube] a: The uploader has not made this video available in your country',
      'region',
    ],
    ['ERROR: Unsupported URL: https://x/', 'unsupported'],
    ['ERROR: unable to write data: [Errno 28] No space left on device', 'disk'],
    ['ERROR: [x] a: Unable to download webpage: HTTP Error 403: Forbidden', 'network'],
    ['WARNING: log in\nERROR: [x] a: Something odd', 'unknown'],
  ])('%s is %s', (line, code) => {
    expect(classifyError(line).code).toBe(code)
  })

  it('a site blocking the network address is about the place, not an unknown error', () => {
    const line = 'ERROR: [TikTok] 674: Your IP address is blocked from accessing this post'
    expect(classifyError(line)).toEqual({ code: 'region', text: '' })
  })

  it('keeps the words of an unknown error only', () => {
    expect(classifyError('ERROR: [x] a1: Something odd').text).toBe('Something odd')
    expect(classifyError('ERROR: Unsupported URL: https://x/').text).toBe('')
  })

  it('does not retry what an update cannot fix', () => {
    expect(worthRetry('drm')).toBe(false)
    expect(worthRetry('unknown')).toBe(true)
  })
})

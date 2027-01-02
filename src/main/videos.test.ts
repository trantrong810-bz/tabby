import { basename, dirname, join, sep } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VideoRequest, VideoUpdate } from '../shared/videos'
import { openDatabase } from './db'
import { DownloadManager } from './downloads'
import type { RunOptions, RunResult } from './video-run'
import { VideoStore, type NewVideo } from './video-store'
import { Videos, type VideoReport } from './videos'

const DIR = join('/home', 'u', 'Downloads', 'Tabby')
const PART = join(DIR, '.dang-tai-video')
const RUNS = join('/home', 'u', 'kit', 'tmp')
const ONE = 'https://www.youtube.com/watch?v=abc'
const LIST = `${ONE}&list=PL1`
const ALL = ['https://y.vn/a', 'https://y.vn/b', 'https://y.vn/c']
const request = (patch: Partial<VideoRequest> = {}): VideoRequest => ({
  url: ONE,
  format: 'mp4',
  quality: 480,
  subtitles: [],
  videos: null,
  cookies: false,
  ...patch,
})
const video = {
  id: 'abc',
  title: 'Bánh / chưng',
  extractor_key: 'Youtube',
  duration: 10,
  formats: [{ width: 854, height: 480, vcodec: 'avc1', acodec: 'mp4a', filesize: 100 }],
}
const playlist = {
  title: 'Món Tết',
  extractor_key: 'YoutubeTab',
  entries: ['a', 'b', 'c'].map((id) => ({
    id,
    title: `Video ${id}`,
    url: `https://y.vn/${id}`,
    thumbnails: [{ url: `https://i.vn/${id}.jpg` }],
  })),
}

type Step = (
  args: string[],
  options: RunOptions,
) => Promise<Partial<RunResult>> | Partial<RunResult>

function setup(options: { db?: ReturnType<typeof openDatabase> } = {}) {
  const db = options.db ?? openDatabase(':memory:')
  const disk = new Set<string>()
  const calls: string[][] = []
  const removed: string[] = []
  const reports: VideoReport[] = []
  /** Lượt tải kế tiếp làm gì; mặc định là xong. */
  const steps: Step[] = []
  const save = (args: string[]): void => {
    const dir = args[args.indexOf('--paths') + 1]!.replace('home:', '')
    const name = args[args.indexOf('--output') + 1]!.replace('.%(ext)s', '').replaceAll('%%', '%')
    disk.add(join(dir, `${name}.${args.includes('mp3') ? 'mp3' : 'mp4'}`))
  }
  /** ffprobe trả gì cho các file kế tiếp; mặc định là video tốt. */
  const probe: string[] = []
  const temps: string[] = []
  const answers = { info: video as object, error: '', locked: '\0', slowList: false }
  const ready = { value: true }
  const free = { value: 10 ** 12 }
  const kit = {
    ready: () => ready.value,
    paths: () => ({ ytDlp: 'Y', deno: 'D', ffmpegDir: 'F', ffprobe: 'P', cacheDir: 'C' }),
    update: vi.fn(() => Promise.resolve(false)),
    state: () => ({ status: 'ready' as const }),
  }
  const downloads = new DownloadManager({
    db,
    dir: () => DIR,
    ensureDir: () => undefined,
    exists: (p) => disk.has(p),
    accountOf: () => null,
    publish: () => undefined,
    openPath: () => Promise.resolve(''),
    showItemInFolder: () => undefined,
    setTimer: () => undefined,
  })
  const publish = vi.fn<(update: VideoUpdate) => void>()
  /** Cookie đã lưu theo trang, và các file cookies.txt đã ghi. */
  const cookies = new Map<string, string>()
  const secrets: [string, string][] = []
  const videos = new Videos({
    store: new VideoStore(db),
    kit,
    downloads,
    proxy: () => Promise.resolve('http://127.0.0.1:9'),
    run: async (file, args, runOptions) => {
      if (file === 'P') {
        const stdout = probe.shift() ?? '{"streams":[{"codec_type":"video"}]}'
        return { code: 0, stdout, stderr: '' }
      }
      const plain = args[0] === '--cookies' ? args.slice(2) : args
      expect(plain.slice(0, 2)).toEqual(['--proxy', 'http://127.0.0.1:9'])
      calls.push(args)
      temps.push(runOptions.tempDir ?? '')
      const base = { code: 0, stdout: '', stderr: '' }
      if (args.includes('--dump-single-json')) {
        if (answers.error) return { ...base, code: 1, stderr: answers.error }
        if (answers.slowList && args.includes('--yes-playlist'))
          return { ...base, ...(await untilAborted(args, runOptions)) }
        const data = args.includes('--yes-playlist') ? playlist : answers.info
        return { ...base, stdout: JSON.stringify(data) }
      }
      const step = steps.shift()
      if (step) return { ...base, ...(await step(args, runOptions)) }
      save(args)
      return base
    },
    allowed: (url) => !url.includes('192.168.'),
    image: (urls) => Promise.resolve(urls[0] ? `img:${urls[0]}` : null),
    cookies: (site) => cookies.get(site) ?? null,
    freeBytes: () => Promise.resolve(free.value),
    partDir: PART,
    runRoot: RUNS,
    files: {
      exists: (p) => disk.has(p),
      size: () => 90,
      makeDir: () => Promise.resolve(),
      removeFile: (path) => {
        disk.delete(path)
        return Promise.resolve()
      },
      list: (dir) =>
        Promise.resolve([...disk].filter((p) => dirname(p) === dir).map((p) => basename(p))),
      move: (from, to) => {
        if (to.includes(answers.locked)) return Promise.reject(new Error('EPERM'))
        expect(disk.delete(from)).toBe(true)
        disk.add(to)
        return Promise.resolve()
      },
      writeSecret: (path, text) => {
        secrets.push([path, text])
        disk.add(path)
        return Promise.resolve()
      },
      removeDir: (path) => {
        removed.push(path)
        for (const p of disk) if (p.startsWith(path + sep)) disk.delete(p)
        return Promise.resolve()
      },
    },
    openPath: () => Promise.resolve(''),
    showItemInFolder: () => undefined,
    publish,
    report: (r) => reports.push(r),
  })
  const jobs = () => videos.state().jobs
  const settled = () =>
    vi.waitFor(() => {
      const busy = jobs().some((j) => j.state === 'waiting' || j.state === 'running')
      if (busy) throw new Error('still busy')
    })
  const downloadsOf = () => calls.filter((c) => !c.includes('--dump-single-json'))
  return {
    videos,
    publish,
    downloads,
    db,
    disk,
    removed,
    cookies,
    secrets,
    probe,
    temps,
    calls,
    steps,
    save,
    answers,
    ready,
    free,
    kit,
    reports,
    jobs,
    settled,
    downloadsOf,
  }
}

/** Lượt tải đứng chờ tới khi bị hủy. */
const untilAborted: Step = (_args, { signal }) =>
  new Promise((resolve) => signal.addEventListener('abort', () => resolve({ code: null })))

describe('Videos', () => {
  let t: ReturnType<typeof setup>
  beforeEach(() => {
    t = setup()
  })

  it('downloads into the Tabby folder, and shows in the shared download list', async () => {
    const [id] = await t.videos.start(request(), 'user')
    await t.settled()
    const path = join(DIR, 'Bánh _ chưng [abc].mp4')
    expect(t.jobs()).toMatchObject([{ id, state: 'done', path, receivedBytes: 90, missing: false }])
    expect(t.downloads.list()).toMatchObject([
      { fileName: basename(path), state: 'completed', accountId: null, host: 'www.youtube.com' },
    ])
    expect(t.reports).toEqual([
      { actor: 'user', done: [{ id, title: 'Bánh / chưng' }], failed: [] },
    ])
    // Link không giữ lại sau khi xong.
    expect(t.db.prepare('SELECT url FROM videos').get()?.url).toBe('')
  })

  it('asks the site once when looking first and downloading after', async () => {
    await t.videos.info(ONE)
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.calls.filter((c) => c.includes('--dump-single-json'))).toHaveLength(1)
  })

  it('a second copy gets its own name', async () => {
    await t.videos.start(request(), 'user')
    await t.settled()
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.jobs()[0]!.path).toContain('[abc] (1).mp4')
  })

  it('shows progress over picture and sound, then the joining step', async () => {
    let go = (): void => undefined
    t.steps.push(async (args, { onLine }) => {
      onLine!('TABBY-DL finished 60 60 NA NA')
      onLine!('TABBY-DL downloading 20 40 NA 10')
      await new Promise<void>((resolve) => (go = resolve))
      onLine!('TABBY-PP started Merger')
      t.save(args)
      return {}
    })
    await t.videos.start(request(), 'user')
    await vi.waitFor(() =>
      expect(t.jobs()[0]).toMatchObject({ receivedBytes: 80, totalBytes: 100, etaSeconds: 2 }),
    )
    expect(t.downloads.list()[0]).toMatchObject({ receivedBytes: 80, canPause: false })
    go()
    await t.settled()
  })

  it('updates yt-dlp and tries once more, then tells why', async () => {
    const fail: Step = () => ({ code: 1, stderr: 'ERROR: [x] a: odd thing' })
    t.steps.push(fail)
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.kit.update).toHaveBeenCalledTimes(1)
    expect(t.jobs()[0]!.state).toBe('done')
    t.steps.push(fail, fail)
    const [id] = await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.jobs()[0]).toMatchObject({
      id,
      state: 'failed',
      error: 'unknown',
    })
    // Lời của công cụ bên trong chỉ nằm trong máy, không gửi cho giao diện.
    expect(JSON.stringify(t.videos.state())).not.toContain('odd thing')
    expect(t.downloads.list()[0]!.state).toBe('interrupted')
    t.videos.retry(id!, 'ai')
    await t.settled()
    expect(t.jobs()[0]).toMatchObject({ id, state: 'done', error: null })
    expect(t.reports.at(-1)?.actor).toBe('ai')
  })

  it('looking at a link also tries once more, since some site errors come and go', async () => {
    const bot = 'ERROR: [youtube] a: Sign in to confirm you’re not a bot'
    t.answers.error = bot
    t.kit.update.mockImplementationOnce(() => {
      t.answers.error = ''
      return Promise.resolve(false)
    })
    await expect(t.videos.info(ONE)).resolves.toMatchObject({ title: 'Bánh / chưng' })
    t.answers.error = bot
    const before = t.calls.length
    await expect(t.videos.info('https://y.vn/2')).rejects.toMatchObject({ code: 'bot' })
    expect(t.calls.length - before).toBe(2)
  })

  it('does not ask twice about a page without a video', async () => {
    t.answers.error = 'ERROR: Unsupported URL: https://y.vn/'
    await expect(t.videos.info('https://y.vn/')).rejects.toMatchObject({ code: 'unsupported' })
    expect(t.calls).toHaveLength(1)
  })

  it('does not retry a protected video', async () => {
    t.steps.push(() => ({ code: 1, stderr: 'ERROR: [x] a: This video is DRM protected' }))
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.downloadsOf()).toHaveLength(1)
    expect(t.jobs()[0]).toMatchObject({ state: 'failed', error: 'drm' })
  })

  it('a playlist link gives one video unless the whole list is asked for', async () => {
    expect((await t.videos.info(LIST)).playlist).toEqual({
      title: 'Món Tết',
      videos: ['a', 'b', 'c'].map((id) => ({
        id: `https://y.vn/${id}`,
        title: `Video ${id}`,
        seconds: null,
      })),
      current: null,
      cut: false,
    })
    expect(await t.videos.start(request({ url: LIST }), 'user')).toHaveLength(1)
    await t.settled()
    t.reports.length = 0
    expect(await t.videos.start(request({ url: LIST, videos: ALL }), 'user')).toHaveLength(3)
    await t.settled()
    expect(
      t
        .downloadsOf()
        .slice(1)
        .map((c) => c.at(-1)),
    ).toEqual(['https://y.vn/a', 'https://y.vn/b', 'https://y.vn/c'])
    // Cả playlist là một thông báo.
    expect(t.reports).toHaveLength(1)
    expect(t.reports[0]!.done).toHaveLength(3)
  })

  it('downloads one at a time; cancelling works from either list', async () => {
    t.steps.push(untilAborted)
    const ids = await t.videos.start(request({ url: LIST, videos: ALL }), 'user')
    await vi.waitFor(() => expect(t.downloadsOf()).toHaveLength(1))
    t.videos.cancel(ids[1]!)
    t.downloads.cancel(t.downloads.list()[0]!.id)
    await t.settled()
    expect(t.jobs().map((j) => j.state)).toEqual(['done', 'cancelled', 'cancelled'])
    expect(t.downloads.list().map((d) => d.state)).toEqual(['completed', 'cancelled'])
  })

  it('removing a running video stops it', async () => {
    t.steps.push(untilAborted)
    const [id] = await t.videos.start(request(), 'user')
    await vi.waitFor(() => expect(t.downloadsOf()).toHaveLength(1))
    t.videos.remove([id!])
    await vi.waitFor(() => expect(t.downloads.list()[0]!.state).toBe('cancelled'))
    expect(t.jobs()).toEqual([])
    expect(t.reports).toEqual([])
  })

  it('refuses links into the home network, also inside a playlist', async () => {
    await expect(t.videos.info('http://192.168.1.1/')).rejects.toMatchObject({ code: 'badLink' })
    expect(t.calls).toEqual([])
    t.answers.info = {
      ...playlist,
      entries: [{ id: 'x', title: 'x', url: 'http://192.168.1.1/x' }, playlist.entries[0]],
    }
    await t.videos.start(request({ url: 'https://y.vn/list' }), 'user')
    await t.settled()
    expect(t.jobs().map((j) => j.error)).toEqual([null, 'badLink'])
  })

  it('never runs two downloads at the same time', async () => {
    let now = 0
    let most = 0
    const slow: Step = async (args) => {
      most = Math.max(most, ++now)
      await new Promise((resolve) => setTimeout(resolve, 20))
      now--
      t.save(args)
      return {}
    }
    t.steps.push(slow, slow, slow)
    await t.videos.start(request({ url: LIST, videos: ALL }), 'user')
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(most).toBe(1)
  })

  it('refuses a one-video list that points into the home network', async () => {
    t.answers.info = { title: 'x', entries: [{ id: 'x', url: 'http://192.168.1.1/x' }] }
    await expect(t.videos.info('https://y.vn/p')).rejects.toMatchObject({ code: 'badLink' })
    expect(t.calls).toHaveLength(1)
  })

  it('leaves no partial files behind', async () => {
    t.steps.push(() => ({ code: 1, stderr: 'ERROR: [x] a: DRM' }))
    const [id] = await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.jobs()[0]).toMatchObject({ id, state: 'failed' })
    expect(t.removed).toContain(PART)
    expect(t.disk.size).toBe(0)
    // Mỗi lần chạy có thư mục tạm riêng và được dọn.
    expect(new Set(t.temps).size).toBe(2)
    for (const dir of t.temps) expect(t.removed).toContain(dir)
  })

  it('writes nothing once the app is closing', async () => {
    t.steps.push(untilAborted)
    await t.videos.start(request(), 'user')
    await vi.waitFor(() => expect(t.downloadsOf()).toHaveLength(1))
    t.videos.stop()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(t.db.prepare('SELECT state FROM videos').get()?.state).toBe('running')
    expect(t.reports).toEqual([])
  })

  it('explains what is missing before running anything', async () => {
    t.ready.value = false
    await expect(t.videos.info(ONE)).rejects.toMatchObject({ code: 'tools' })
    t.ready.value = true
    t.answers.info = { ...video, is_live: true }
    await expect(t.videos.info(ONE)).rejects.toMatchObject({ code: 'live' })
    t.answers.info = video
    t.free.value = 1
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.jobs()[0]!.error).toBe('disk')
    expect(t.downloads.list()).toEqual([])
  })

  it('a download cut off by closing the app can be tried again', async () => {
    t.steps.push(untilAborted)
    const [id] = await t.videos.start(request(), 'user')
    await vi.waitFor(() => expect(t.downloadsOf()).toHaveLength(1))
    t.videos.stop()
    const next = setup({ db: t.db })
    expect(next.jobs()).toMatchObject([{ id, state: 'failed', error: 'stopped' }])
    next.videos.retry(id!, 'user')
    await next.settled()
    expect(next.jobs()[0]!.state).toBe('done')
  })

  it('tells when a finished file is gone', async () => {
    const [id] = await t.videos.start(request(), 'user')
    await t.settled()
    t.disk.clear()
    expect(t.jobs()[0]!.missing).toBe(true)
    await expect(t.videos.open(id!)).rejects.toThrow('no longer exists')
  })

  it('a cancel while the file is being written leaves nothing in the Tabby folder', async () => {
    t.steps.push((args, options) => {
      t.save(args)
      return untilAborted(args, options)
    })
    const [id] = await t.videos.start(request(), 'user')
    await vi.waitFor(() => expect(t.disk.size).toBe(1))
    t.videos.cancel(id!)
    await t.settled()
    expect(t.disk.size).toBe(0)
  })

  it('a title is only ever a file name', async () => {
    t.answers.info = { ...video, title: '~Lofi~ $OS %OS%' }
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.jobs()[0]).toMatchObject({
      state: 'done',
      path: join(DIR, '~Lofi~ $OS %OS% [abc].mp4'),
    })
    expect(t.calls.flat().join(' ')).not.toContain('Lofi')
  })

  it('garbage instead of a video is an error, and is not kept', async () => {
    t.probe.push('{}', '{}')
    await t.videos.start(request(), 'user')
    await t.settled()
    expect(t.jobs()[0]).toMatchObject({ state: 'failed', error: 'broken' })
    expect(t.downloadsOf()).toHaveLength(2)
    expect(t.disk.size).toBe(0)
  })

  it('subtitles go next to the video, and leave with it when saving fails', async () => {
    const withSubs: Step = (args) => {
      t.save(args)
      for (const code of ['en', 'en-US']) t.disk.add(join(PART, 'out', `video.${code}.srt`))
      return {}
    }
    t.steps.push(withSubs)
    await t.videos.start(request({ subtitles: ['en'] }), 'user')
    await t.settled()
    const names = ['Bánh _ chưng [abc].en.srt', 'Bánh _ chưng [abc].mp4']
    expect([...t.disk].map((p) => basename(p)).sort()).toEqual(names)
    t.disk.clear()
    t.answers.locked = '.mp4'
    t.steps.push(withSubs, withSubs)
    await t.videos.start(request({ subtitles: ['en'] }), 'user')
    await t.settled()
    expect(t.jobs()[0]!.state).toBe('failed')
    expect(t.disk.size).toBe(0)
  })

  it('each video of a post is asked for by its number', async () => {
    const url = 'https://post.vn/9'
    t.answers.info = {
      title: 'post',
      entries: [1, 2, 3].map((n) => ({ id: `v${n}`, title: `${n}`, webpage_url: url })),
    }
    await t.videos.start(request({ url }), 'user')
    await t.settled()
    const items = t.downloadsOf().map((c) => c[c.indexOf('--playlist-items') + 1])
    expect(items).toEqual(['1', '2', '3'])
  })

  it('trying one video of a playlist again tells about that one only', async () => {
    t.steps.push(() => ({ code: 1, stderr: 'ERROR: [x] a: Private video' }))
    const ids = await t.videos.start(request({ url: LIST, videos: ALL }), 'user')
    await t.settled()
    t.videos.retry(ids[0]!, 'user')
    await t.settled()
    expect(t.reports.map((r) => r.done.length)).toEqual([2, 1])
  })

  it('keeps every row, however many', () => {
    const store = new VideoStore(openDatabase(':memory:'))
    const make = (n: number): NewVideo => ({
      url: `https://y.vn/${n}`,
      videoId: `${n}`,
      item: 1,
      title: `${n}`,
      site: '',
      format: 'mp4',
      quality: 480,
      subtitles: [],
      bytes: 0,
      actor: 'user',
      cookieSite: '',
      createdAt: '',
    })
    const ids = store.add(Array.from({ length: 300 }, (_, n) => make(n)))
    for (const id of ids.slice(0, 250)) store.failed(id, 'network', '')
    store.add([make(999)])
    expect(store.list()).toHaveLength(301)
    expect(store.list(2).map((row) => row.title)).toEqual(['999', '299'])
    expect(store.clear()).toHaveLength(250)
    expect(store.list()).toHaveLength(51)
  })

  it('downloads the picked videos only, in the order of the playlist', async () => {
    const pick = ['https://y.vn/c', 'https://y.vn/gone', 'https://y.vn/a']
    await t.videos.start(request({ url: LIST, videos: pick }), 'user')
    await t.settled()
    expect(t.downloadsOf().map((c) => c.at(-1))).toEqual(['https://y.vn/a', 'https://y.vn/c'])
    await expect(
      t.videos.start(request({ url: LIST, videos: ['https://y.vn/gone'] }), 'user'),
    ).rejects.toMatchObject({ code: 'removed' })
  })

  it('sends only the rows that changed', async () => {
    await t.videos.start(request({ url: LIST, videos: ALL }), 'user')
    await t.settled()
    t.publish.mockClear()
    const [id] = await t.videos.start(request(), 'user')
    await t.settled()
    const changes = t.publish.mock.calls.map(([update]) => update.jobs)
    expect(new Set(changes.flatMap((c) => c.rows.map((row) => row.id)))).toEqual(new Set([id]))
    t.videos.remove([id!])
    expect(t.publish.mock.lastCall![0].jobs).toEqual({ rows: [], gone: [id] })
    t.videos.clear()
    expect(t.publish.mock.lastCall![0].jobs.gone).toHaveLength(3)
  })

  it('gives the picture of a playlist video only after the playlist was looked at', async () => {
    expect(await t.videos.playlistThumbnail(LIST, false, ALL[0]!)).toBeNull()
    await t.videos.info(LIST)
    expect(await t.videos.playlistThumbnail(LIST, false, ALL[0]!)).toBe('img:https://i.vn/a.jpg')
    expect(await t.videos.playlistThumbnail(LIST, false, 'https://y.vn/x')).toBeNull()
  })

  it('a playlist that answers too slowly does not stop the video', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const abort = new AbortController()
      if (ms < 60_000) setTimeout(() => abort.abort(new DOMException('', 'TimeoutError')), 20)
      return abort.signal
    })
    t.answers.slowList = true
    const info = await t.videos.info(LIST)
    timeout.mockRestore()
    expect(info).toMatchObject({ title: 'Bánh / chưng', playlist: null })
  })

  it('does not replace yt-dlp while another one is running', async () => {
    t.steps.push(untilAborted)
    const [id] = await t.videos.start(request(), 'user')
    await vi.waitFor(() => expect(t.downloadsOf()).toHaveLength(1))
    t.answers.error = 'ERROR: [x] a: odd thing'
    await expect(t.videos.info('https://y.vn/3')).rejects.toMatchObject({ code: 'unknown' })
    expect(t.kit.update).not.toHaveBeenCalled()
    t.videos.cancel(id!)
    await t.settled()
  })
})

describe('with the cookies of the site', () => {
  const JAR = '.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tBI-MAT-123'

  it('looks and downloads with them, and leaves none on the disk', async () => {
    const t = setup()
    t.cookies.set('youtube.com', JAR)
    await t.videos.start(request({ cookies: true }), 'user')
    await t.settled()
    expect(t.calls.every((c) => c[0] === '--cookies')).toBe(true)
    expect(t.calls.flat().join(' ')).not.toContain('BI-MAT')
    expect(t.secrets).toHaveLength(2)
    for (const [path] of t.secrets) expect(t.disk.has(path)).toBe(false)
    expect(t.jobs()[0]).toMatchObject({ state: 'done', cookieSite: 'youtube.com' })
  })

  it('a look without them is not reused, and a plain download has none', async () => {
    const t = setup()
    t.cookies.set('youtube.com', JAR)
    await t.videos.info(ONE)
    expect(t.secrets).toHaveLength(0)
    await t.videos.info(ONE, true)
    expect(t.calls).toHaveLength(2)
  })

  it('cancelling removes the file', async () => {
    const t = setup()
    t.cookies.set('youtube.com', JAR)
    t.steps.push(untilAborted)
    const [id] = await t.videos.start(request({ cookies: true }), 'user')
    await vi.waitFor(() => expect(t.secrets).toHaveLength(2))
    t.videos.cancel(id!)
    await vi.waitFor(() => expect(t.disk.has(t.secrets[1]![0])).toBe(false))
  })

  it('tells expired cookies from missing ones', async () => {
    const t = setup()
    t.answers.error = 'ERROR: [youtube] a: Sign in to confirm your age'
    await expect(t.videos.info(ONE, true)).rejects.toMatchObject({ code: 'cookieMissing' })
    t.cookies.set('youtube.com', JAR)
    await expect(t.videos.info(ONE, true)).rejects.toMatchObject({ code: 'cookieExpired' })
    await expect(t.videos.info(ONE)).rejects.toMatchObject({ code: 'login' })
  })
})

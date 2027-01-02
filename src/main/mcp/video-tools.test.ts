import { describe, expect, it, vi } from 'vitest'
import type { SavedVideoCookies, VideoInfo, VideoJob, VideoKitState } from '../../shared/videos'
import { VideoError } from '../video-programs'
import type { ToolDeps } from './scope'
import { VIDEO_TOOLS } from './video-tools'

const info: VideoInfo = {
  url: 'https://y.vn/a',
  title: 'Bánh chưng',
  site: 'YouTube',
  uploader: 'Bếp',
  seconds: 60,
  thumbnail: 'data:image/jpeg;base64,AAAA',
  playlistOnly: false,
  options: [{ quality: 480, bytes: 42 }],
  audioBytes: 9,
  playlist: {
    title: 'Món Tết',
    videos: Array.from({ length: 60 }, (_, i) => ({
      id: `v${i + 1}`,
      title: `Tập ${i + 1}`,
      seconds: 5,
    })),
    current: 'v2',
    cut: false,
  },
}
const job = (patch: Partial<VideoJob> = {}): VideoJob => ({
  id: 5,
  title: 'Bánh chưng',
  site: 'YouTube',
  format: 'mp4',
  quality: 2160,
  state: 'running',
  finishing: false,
  receivedBytes: 1,
  totalBytes: 2,
  speed: null,
  etaSeconds: null,
  error: null,
  path: '',
  missing: false,
  createdAt: '',
  cookieSite: '',
  ...patch,
})

function setup(kit: VideoKitState = { status: 'ready' }) {
  const jobs = [job()]
  const saved: { value: SavedVideoCookies | null } = { value: null }
  const videos = {
    kit: () => kit,
    jobs: (limit: number) => jobs.slice(0, limit),
    job: vi.fn(() => jobs[0]!),
    info: vi.fn(() => Promise.resolve(info)),
    start: vi.fn(() => Promise.resolve([5])),
    cancel: vi.fn(),
    retry: vi.fn(),
    remove: vi.fn(),
    open: vi.fn(() => Promise.resolve()),
    showInFolder: vi.fn(),
    install: vi.fn(() => Promise.resolve(true)),
    sites: vi.fn(() =>
      Promise.resolve([
        { id: 'youtube', name: 'YouTube', popular: true, broken: false },
        { id: 'fptplay', name: 'FPT Play', popular: false, broken: true },
      ]),
    ),
    cookies: vi.fn((): SavedVideoCookies | null => saved.value),
    allowCookies: vi.fn(),
  }
  const approve = vi.fn(() => Promise.resolve('allowed'))
  const clock = { t: 0 }
  const deps = {
    videos,
    approve,
    now: () => clock.t,
    sleep: (ms: number) => {
      clock.t += ms
      return clock.t > 3000 && jobs[0]!.state === 'running'
        ? Promise.resolve(void (jobs[0] = job({ state: 'done', path: 'P' })))
        : Promise.resolve()
    },
  } as unknown as ToolDeps
  const run = async (name: string, args: Record<string, unknown> = {}): Promise<unknown> => {
    const tool = VIDEO_TOOLS.find((t) => t.name === name)!
    return await tool.run(args, deps)
  }
  return { videos, run, saved, approve, jobs }
}

describe('video tools', () => {
  it('describes a link without the picture', async () => {
    const out = await setup().run('get_video_info', { url: info.url })
    expect(out).toMatchObject({
      title: 'Bánh chưng',
      qualities: [{ quality: '480p', estimated_bytes: 42 }],
      playlist: { playlist_count: 60 },
    })
    expect(JSON.stringify(out)).not.toContain('base64')
  })

  it('downloads 480p MP4 by default', async () => {
    const t = setup()
    expect(await t.run('download_video', { url: info.url })).toMatchObject({ video_ids: [5] })
    expect(t.videos.start).toHaveBeenCalledWith({
      url: info.url,
      format: 'mp4',
      quality: 480,
      subtitles: [],
      videos: null,
      cookies: false,
    })
  })

  it('needs the agreed number of videos before a whole playlist', async () => {
    const t = setup()
    const ask = { url: info.url, whole_playlist: true, quality: '4k' }
    expect(await t.run('download_video', ask)).toMatchObject({ started: false })
    expect(t.videos.start).not.toHaveBeenCalled()
    await t.run('download_video', { ...ask, playlist_count: 60 })
    expect(t.videos.start).toHaveBeenCalledWith(
      expect.objectContaining({
        videos: expect.arrayContaining(['v1', 'v60']) as string[],
        quality: 2160,
      }),
    )
  })

  it('lists the playlist in parts and downloads the picked numbers', async () => {
    const t = setup()
    const first = await t.run('get_video_info', { url: info.url })
    expect(first).toMatchObject({
      playlist: {
        videos: expect.arrayContaining([
          { number: 2, title: 'Tập 2', duration_seconds: 5, this_link: true },
        ]) as unknown,
      },
    })
    const rest = await t.run('get_video_info', { url: info.url, playlist_from: 51 })
    const { videos } = (rest as { playlist: { videos: { number: number }[] } }).playlist
    expect(videos.map((v) => v.number)).toEqual([51, 52, 53, 54, 55, 56, 57, 58, 59, 60])
    await t.run('download_video', { url: info.url, playlist_videos: [3, 1] })
    expect(t.videos.start).toHaveBeenCalledWith(expect.objectContaining({ videos: ['v3', 'v1'] }))
    await expect(t.run('download_video', { url: info.url, playlist_videos: [61] })).rejects.toThrow(
      'has no video 61',
    )
  })

  it('never names the programs inside', () => {
    const texts = VIDEO_TOOLS.map((tool) => JSON.stringify([tool.description, tool.input]))
    expect(texts.join(' ')).not.toMatch(/yt-?dlp|ffmpeg|deno\b/i)
  })

  it('does not start a link that is only a playlist without asking', async () => {
    const t = setup()
    t.videos.info.mockResolvedValue({ ...info, playlistOnly: true })
    expect(await t.run('download_video', { url: info.url })).toMatchObject({ started: false })
  })

  it('says the size and asks before the tools are installed', async () => {
    const t = setup({ status: 'missing', totalBytes: 163_000_000 })
    await expect(t.run('download_video', { url: info.url })).rejects.toThrow(/163 MB.*Ask the user/)
    expect(await t.run('install_video_tools')).toEqual({ installed: true })
  })

  it('explains errors in words', async () => {
    const t = setup()
    t.videos.info.mockRejectedValue(new VideoError('drm'))
    await expect(t.run('get_video_info', { url: info.url })).rejects.toThrow(/copy-protected/)
    await expect(t.run('get_video_info', { url: 'file:///etc/passwd' })).rejects.toThrow(/http/)
  })

  it('waits for the end of a download', async () => {
    const t = setup()
    expect(await t.run('wait_for_video', { video_id: 5, timeout_seconds: 2 })).toMatchObject({
      finished: false,
    })
    expect(await t.run('wait_for_video', { video_id: 5 })).toMatchObject({
      finished: true,
      video: { state: 'done', path: 'P', quality: '4k' },
    })
  })

  it('controls a video', async () => {
    const t = setup()
    await t.run('control_video', { video_id: 5, action: 'cancel' })
    await t.run('control_video', { video_id: 5, action: 'retry' })
    expect(t.videos.cancel).toHaveBeenCalledWith(5)
    expect(t.videos.retry).toHaveBeenCalledWith(5)
  })

  it('lists the sites, by any part of the name', async () => {
    const t = setup()
    expect(await t.run('list_video_sites', { limit: 1 })).toEqual({
      total: 2,
      sites: [{ id: 'youtube', name: 'YouTube', popular: true, broken: false }],
    })
    expect(await t.run('list_video_sites', { search: 'fptplay' })).toMatchObject({ total: 1 })
  })

  it('a sign-in error says where cookies go, and warns when there are some', async () => {
    const t = setup()
    t.videos.info.mockRejectedValue(new VideoError('login'))
    const look = () => t.run('get_video_info', { url: info.url })
    await expect(look()).rejects.toThrow(/No cookies are saved for y\.vn.*Never ask for cookies/)
    t.saved.value = { count: 1, savedAt: 'a', ai: false }
    await expect(look()).rejects.toThrow(/use_cookies: true.*lock the account.*secondary/)
    t.videos.info.mockRejectedValue(new VideoError('drm'))
    await expect(look()).rejects.toThrow(/^(?!.*ookie)/)
  })
})

describe('cookies for AI', () => {
  const ask = { url: info.url, use_cookies: true }
  const withCookies = (ai = false) => {
    const t = setup()
    t.saved.value = { count: 3, savedAt: 'a', ai }
    return t
  }

  it('asks the user the first time, with the warning, and remembers the yes', async () => {
    const t = withCookies()
    const out = await t.run('download_video', ask)
    expect(out).toMatchObject({ started: true, warning: expect.stringMatching(/lock/) as string })
    expect(t.approve).toHaveBeenCalledWith(expect.stringMatching(/y\.vn.*khóa hẳn.*tài khoản phụ/))
    expect(t.videos.allowCookies).toHaveBeenCalledWith('y.vn')
    expect(t.videos.info).toHaveBeenCalledWith(info.url, true)
    expect(t.videos.start).toHaveBeenCalledWith(expect.objectContaining({ cookies: true }))
  })

  it('does not ask again once allowed', async () => {
    const t = withCookies(true)
    await t.run('get_video_info', ask)
    expect(t.approve).not.toHaveBeenCalled()
  })

  it('a no, or no answer, touches nothing', async () => {
    for (const answer of ['denied', 'timeout']) {
      const t = withCookies()
      t.approve.mockResolvedValue(answer)
      await expect(t.run('download_video', ask)).rejects.toThrow()
      expect(t.videos.allowCookies).not.toHaveBeenCalled()
      expect(t.videos.info).not.toHaveBeenCalled()
    }
  })

  it('a yes does not cover cookies saved while it was asked', async () => {
    const t = withCookies()
    t.approve.mockImplementation(() => {
      t.saved.value = { count: 1, savedAt: 'b', ai: false }
      return Promise.resolve('allowed')
    })
    await expect(t.run('get_video_info', ask)).rejects.toThrow(/changed/)
    expect(t.videos.allowCookies).not.toHaveBeenCalled()
  })

  it('says so when nothing is saved, without asking', async () => {
    const t = setup()
    await expect(t.run('get_video_info', ask)).rejects.toThrow(/never in the chat/)
    expect(t.approve).not.toHaveBeenCalled()
  })

  it('trying again a download that used cookies needs the same yes', async () => {
    const t = withCookies()
    t.approve.mockResolvedValue('denied')
    t.videos.job.mockReturnValue(job({ state: 'failed', cookieSite: 'y.vn' }))
    await expect(t.run('control_video', { video_id: 5, action: 'retry' })).rejects.toThrow()
    expect(t.videos.retry).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import type { VideoInfo, VideoJob, VideoKitState } from '../../shared/videos'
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
  playlist: { title: 'Món Tết', count: 24, seconds: null, cut: false },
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
  errorText: '',
  path: '',
  missing: false,
  createdAt: '',
  ...patch,
})

function setup(kit: VideoKitState = { status: 'ready' }) {
  const jobs = [job()]
  const videos = {
    state: () => ({ kit, jobs }),
    job: vi.fn(() => jobs[0]!),
    info: vi.fn(() => Promise.resolve(info)),
    start: vi.fn(() => Promise.resolve([5])),
    cancel: vi.fn(),
    retry: vi.fn(),
    remove: vi.fn(),
    open: vi.fn(() => Promise.resolve()),
    showInFolder: vi.fn(),
    install: vi.fn(() => Promise.resolve(true)),
  }
  const clock = { t: 0 }
  const deps = {
    videos,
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
  return { videos, run }
}

describe('video tools', () => {
  it('describes a link without the picture', async () => {
    const out = await setup().run('get_video_info', { url: info.url })
    expect(out).toMatchObject({
      title: 'Bánh chưng',
      qualities: [{ quality: '480p', estimated_bytes: 42 }],
      playlist: { playlist_count: 24 },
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
      playlist: false,
    })
  })

  it('needs the agreed number of videos before a whole playlist', async () => {
    const t = setup()
    const ask = { url: info.url, whole_playlist: true, quality: '4k' }
    expect(await t.run('download_video', ask)).toMatchObject({ started: false })
    expect(t.videos.start).not.toHaveBeenCalled()
    await t.run('download_video', { ...ask, playlist_count: 24 })
    expect(t.videos.start).toHaveBeenCalledWith(
      expect.objectContaining({ playlist: true, quality: 2160 }),
    )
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
})

// Gọi yt-dlp và ffprobe cho tiện ích Tải video: qua bộ lọc mạng, mỗi lần một thư mục tạm, không chồng với lúc
// thay yt-dlp. CHỈ CLAUDE sửa: chạy chương trình ngoài.
import { join } from 'node:path'
import type { VideoErrorCode, VideoSite } from '../shared/videos'
import type { VideoKit } from './video-kit'
import { RunFailedError, type RunOptions, type RunResult } from './video-run'
import { parseSites, probeArgs, SITES_ARGS } from './yt-dlp'

const SITES_TIMEOUT_MS = 60_000
/** Giá trị ngắn hơn (`1`, `vi`) trùng với chữ thường nên không che. */
const MIN_SECRET = 6

/** Che giá trị cookie (cột cuối của cookies.txt) trong lời của yt-dlp. */
function hideCookies(text: string, cookies: string): string {
  const values = cookies
    .split('\n')
    .map((line) => line.split('\t')[6] ?? '')
    .filter((value) => value.length >= MIN_SECRET)
  return values.reduce((out, value) => out.replaceAll(value, '***'), text)
}

export class VideoError extends Error {
  override name = 'VideoError'
  constructor(
    readonly code: VideoErrorCode,
    readonly text = '',
  ) {
    super(text === '' ? code : `${code}: ${text}`)
  }
}

export interface ProgramsDeps {
  kit: Pick<VideoKit, 'paths' | 'update'>
  /** Địa chỉ bộ lọc mạng (`video-guard.ts`) mà yt-dlp phải đi qua. */
  proxy(): Promise<string>
  run(file: string, args: string[], options: RunOptions): Promise<RunResult>
  /** Thư mục tạm của từng lần chạy chương trình. */
  runRoot: string
  files: {
    makeDir(path: string): Promise<void>
    removeDir(path: string): Promise<void>
    /** Ghi file chỉ người dùng này đọc được. */
    writeSecret(path: string, text: string): Promise<void>
  }
}

export class VideoPrograms {
  /** Số chương trình đang chạy, và lần cập nhật yt-dlp đang làm: hai việc không được chồng nhau. */
  private running = 0
  private updating: Promise<boolean> | null = null
  private runs = 0
  private known: Promise<VideoSite[]> | null = null

  constructor(private readonly deps: ProgramsDeps) {}

  /** Chạy yt-dlp qua bộ lọc mạng. `cookies`: nội dung cookies.txt, chỉ nằm trên đĩa trong lúc chạy. */
  async ytDlp(args: string[], options: RunOptions, cookies = ''): Promise<RunResult> {
    const proxy = await this.deps.proxy()
    const all = ['--proxy', proxy, ...args]
    const result = await this.launch(this.deps.kit.paths().ytDlp, all, options, cookies)
    return cookies === '' ? result : { ...result, stderr: hideCookies(result.stderr, cookies) }
  }

  /** Các trang yt-dlp đang dùng hỗ trợ; đọc lại sau khi cập nhật. */
  sites(): Promise<VideoSite[]> {
    this.known ??= this.ytDlp(SITES_ARGS, { signal: AbortSignal.timeout(SITES_TIMEOUT_MS) })
      .then(({ stdout, stderr }) => {
        const sites = parseSites(stdout)
        if (sites.length === 0) throw new VideoError('unknown', stderr.trim().slice(0, 300))
        return sites
      })
      .catch((error: unknown) => {
        this.known = null
        throw error
      })
    return this.known
  }

  ffprobe(file: string, signal: AbortSignal): Promise<RunResult> {
    return this.launch(this.deps.kit.paths().ffprobe, probeArgs(file), { signal })
  }

  private async launch(
    file: string,
    args: string[],
    options: RunOptions,
    cookies = '',
  ): Promise<RunResult> {
    while (this.updating) await this.updating
    this.running++
    const { files, runRoot } = this.deps
    const tempDir = join(runRoot, String(++this.runs))
    try {
      await files.makeDir(tempDir)
      if (cookies === '' || options.signal.aborted)
        return await this.deps.run(file, args, { ...options, tempDir })
      const jar = join(tempDir, 'cookies.txt')
      await files.writeSecret(jar, cookies)
      return await this.deps.run(file, ['--cookies', jar, ...args], { ...options, tempDir })
    } catch (error) {
      if (error instanceof RunFailedError) throw new VideoError('tools', error.message)
      throw error
    } finally {
      this.running--
      await files.removeDir(tempDir).catch(() => undefined)
    }
  }

  /** Có chương trình đang chạy thì thôi: Windows không cho thay file đang chạy. */
  async update(): Promise<boolean> {
    if (this.updating) return this.updating
    if (this.running > 0) return false
    this.updating = this.deps.kit
      .update()
      .then((updated) => {
        if (updated) this.known = null
        return updated
      })
      .finally(() => (this.updating = null))
    return this.updating
  }
}

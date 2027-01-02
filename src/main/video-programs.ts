// Gọi yt-dlp và ffprobe cho tiện ích Tải video: qua bộ lọc mạng, mỗi lần một thư mục tạm, không chồng với lúc
// thay yt-dlp. CHỈ CLAUDE sửa: chạy chương trình ngoài.
import { join } from 'node:path'
import type { VideoErrorCode } from '../shared/videos'
import type { VideoKit } from './video-kit'
import { RunFailedError, type RunOptions, type RunResult } from './video-run'
import { probeArgs } from './yt-dlp'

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
  files: { makeDir(path: string): Promise<void>; removeDir(path: string): Promise<void> }
}

export class VideoPrograms {
  /** Số chương trình đang chạy, và lần cập nhật yt-dlp đang làm: hai việc không được chồng nhau. */
  private running = 0
  private updating: Promise<boolean> | null = null
  private runs = 0

  constructor(private readonly deps: ProgramsDeps) {}

  /** Chạy yt-dlp qua bộ lọc mạng. */
  async ytDlp(args: string[], options: RunOptions): Promise<RunResult> {
    const proxy = await this.deps.proxy()
    return this.launch(this.deps.kit.paths().ytDlp, ['--proxy', proxy, ...args], options)
  }

  ffprobe(file: string, signal: AbortSignal): Promise<RunResult> {
    return this.launch(this.deps.kit.paths().ffprobe, probeArgs(file), { signal })
  }

  private async launch(file: string, args: string[], options: RunOptions): Promise<RunResult> {
    while (this.updating) await this.updating
    this.running++
    const { files, runRoot } = this.deps
    const tempDir = join(runRoot, String(++this.runs))
    try {
      await files.makeDir(tempDir)
      return await this.deps.run(file, args, { ...options, tempDir })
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
    this.updating = this.deps.kit.update().finally(() => (this.updating = null))
    return this.updating
  }
}

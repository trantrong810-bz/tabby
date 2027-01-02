// Bộ công cụ tải video: yt-dlp, Deno, ffmpeg. Tải một lần vào thư mục dữ liệu của app, kiểm SHA-256, cập nhật
// yt-dlp khi tải video bị lỗi. CHỈ CLAUDE sửa: tải chương trình từ mạng về rồi chạy.
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync, renameSync } from 'node:fs'
import { chmod, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { VideoKitError, VideoKitState } from '../shared/videos'
import type { KitPaths } from './yt-dlp'

const YT_DLP = 'https://github.com/yt-dlp/yt-dlp-nightly-builds/releases/latest/download'
const DENO = 'https://github.com/denoland/deno/releases/latest/download'
const FFMPEG = 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest'

/** Một công cụ: file tải về, file mã SHA-256 của nhà phát hành, và các file phải có sau khi xong. */
interface Tool {
  name: 'yt-dlp' | 'deno' | 'ffmpeg'
  url: string
  sumsUrl: string
  /** Cỡ gần đúng, để biết tổng trước khi tải. */
  bytes: number
  files: string[]
}

/** Phần mềm diệt virus hay giữ file vừa ghi trong chốc lát. */
const MOVE_TRIES = 5
const MOVE_WAIT_MS = 200

async function move(from: string, to: string): Promise<void> {
  for (let n = 1; ; n++) {
    try {
      return await rename(from, to)
    } catch (error) {
      if (n >= MOVE_TRIES) throw error
      await new Promise((resolve) => setTimeout(resolve, MOVE_WAIT_MS))
    }
  }
}

export interface VideoKitDeps {
  root: string
  platform: NodeJS.Platform
  fetch(url: string, signal: AbortSignal): Promise<Response>
  /** Giải nén file zip vào thư mục có sẵn. */
  unzip(zip: string, dir: string, signal: AbortSignal): Promise<void>
  /** Trạng thái vừa đổi (kể cả tiến độ). */
  onChange(): void
  /** Chỉ cho e2e: máy chủ giả có đủ các file trên. */
  baseUrl?: string | undefined
  /** Chỉ cho e2e: thư mục có sẵn đủ công cụ. */
  readyDir?: string | undefined
  now?(): number
  log?(message: string, error?: unknown): void
}

class KitError extends Error {
  override name = 'KitError'
  constructor(
    readonly reason: VideoKitError,
    message: string,
  ) {
    super(message)
  }
}

const sha256Of = (text: string): string | null => /\b[0-9a-f]{64}\b/i.exec(text)?.[0] ?? null

/** Mã của `file` trong danh sách nhiều file; file chỉ có một mã (Deno) thì lấy mã đó. */
export function checksumFor(sums: string, file: string): string | null {
  const line = sums.split(/\r?\n/).find(
    (l) =>
      l
        .trim()
        .split(/[\s*]+/)
        .at(-1) === file,
  )
  return (
    (
      sha256Of(line ?? '') ?? (/^[0-9a-f]{64} /m.test(sums) ? null : sha256Of(sums))
    )?.toLowerCase() ?? null
  )
}

/** Mọi file trong thư mục con, đường dẫn đầy đủ. */
async function filesIn(dir: string): Promise<string[]> {
  const found = await readdir(dir, { recursive: true, withFileTypes: true })
  return found.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
}

export class VideoKit {
  private installing: { abort: AbortController; done: Promise<boolean> } | null = null
  private updating: Promise<boolean> | null = null
  private received = 0
  private total = 0
  private startedAt = 0
  private startedFrom = 0
  private error: VideoKitError | null = null
  private readonly tools: Tool[]
  private readonly exe: string

  constructor(private readonly deps: VideoKitDeps) {
    const windows = deps.platform === 'win32'
    this.exe = windows ? '.exe' : ''
    const from = (base: string, file: string): string => `${deps.baseUrl ?? base}/${file}`
    const denoZip = 'deno-x86_64-pc-windows-msvc.zip'
    this.tools = [
      {
        name: 'yt-dlp',
        url: from(YT_DLP, 'yt-dlp.exe'),
        sumsUrl: from(YT_DLP, 'SHA2-256SUMS'),
        bytes: 23_600_000,
        files: [`yt-dlp${this.exe}`],
      },
      {
        name: 'deno',
        url: from(DENO, denoZip),
        sumsUrl: from(DENO, `${denoZip}.sha256sum`),
        bytes: 44_200_000,
        files: [`deno${this.exe}`],
      },
      {
        name: 'ffmpeg',
        url: from(FFMPEG, 'ffmpeg-master-latest-win64-gpl-shared.zip'),
        sumsUrl: from(FFMPEG, 'checksums.sha256'),
        bytes: 95_100_000,
        files: [`ffmpeg${this.exe}`, `ffprobe${this.exe}`],
      },
    ]
    // App tắt đúng lúc đang thay công cụ thì lấy lại bản cũ; đã thay xong mà bản cũ còn sót thì dọn.
    for (const { name } of this.tools) {
      const old = this.oldDir(name)
      if (!existsSync(old)) continue
      if (existsSync(join(deps.root, name))) {
        void rm(old, { recursive: true, force: true }).catch(() => undefined)
        continue
      }
      try {
        renameSync(old, join(deps.root, name))
      } catch (error) {
        deps.log?.(`cannot restore ${name}`, error)
      }
    }
  }

  private oldDir(tool: string): string {
    return join(this.deps.root, `old-${tool}`)
  }

  ready(): boolean {
    return this.deps.readyDir !== undefined || this.missing().length === 0
  }

  paths(): KitPaths {
    const at = (tool: string): string => this.deps.readyDir ?? join(this.deps.root, tool)
    return {
      ytDlp: join(at('yt-dlp'), `yt-dlp${this.exe}`),
      deno: join(at('deno'), `deno${this.exe}`),
      ffmpegDir: at('ffmpeg'),
      ffprobe: join(at('ffmpeg'), `ffprobe${this.exe}`),
      cacheDir: join(this.deps.root, 'cache'),
    }
  }

  state(): VideoKitState {
    if (this.installing) {
      const elapsed = this.now() - this.startedAt
      const gained = this.received - this.startedFrom
      return {
        status: 'installing',
        receivedBytes: this.received,
        totalBytes: this.total,
        etaSeconds:
          elapsed > 1000 && gained > 0
            ? Math.ceil(((this.total - this.received) * elapsed) / gained / 1000)
            : null,
      }
    }
    if (this.ready()) return { status: 'ready' }
    const totalBytes = this.missing().reduce((sum, t) => sum + t.bytes, 0)
    return this.error
      ? { status: 'failed', totalBytes, error: this.error }
      : { status: 'missing', totalBytes }
  }

  /**
   * Tải những gì còn thiếu; đang tải thì chờ lần đó. Trả true khi đã đủ, false khi bị hủy hoặc lỗi
   * (xem `state()`).
   */
  install(): Promise<boolean> {
    if (this.installing) return this.installing.done
    if (this.ready()) return Promise.resolve(true)
    const abort = new AbortController()
    const todo = this.missing()
    this.error = null
    this.received = 0
    this.startedFrom = 0
    this.startedAt = this.now()
    this.total = todo.reduce((sum, t) => sum + t.bytes, 0)
    const done = (async () => {
      try {
        for (const tool of todo) await this.fetchTool(tool, abort.signal, true)
        return true
      } catch (error) {
        if (!abort.signal.aborted) {
          this.error = this.reason(error)
          this.deps.log?.('install failed', error)
        }
        return false
      } finally {
        this.installing = null
        this.deps.onChange()
      }
    })()
    this.installing = { abort, done }
    this.deps.onChange()
    return done
  }

  cancel(): void {
    this.installing?.abort.abort()
  }

  /** Có bản yt-dlp mới hơn thì thay. Trả true nếu vừa thay. Không ném lỗi. */
  update(): Promise<boolean> {
    if (this.deps.readyDir !== undefined) return Promise.resolve(false)
    this.updating ??= (async () => {
      const tool = this.tools[0]!
      const signal = AbortSignal.timeout(5 * 60_000)
      try {
        const latest = await this.checksum(tool, signal)
        const current = await readFile(join(this.deps.root, tool.name, 'sha256'), 'utf8').catch(
          () => '',
        )
        if (latest === current) return false
        await this.fetchTool(tool, signal, false)
        return true
      } catch (error) {
        this.deps.log?.('update failed', error)
        return false
      } finally {
        this.updating = null
      }
    })()
    return this.updating
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  private missing(): Tool[] {
    return this.tools.filter(
      (t) => !t.files.every((file) => existsSync(join(this.deps.root, t.name, file))),
    )
  }

  private reason(error: unknown): VideoKitError {
    if (error instanceof KitError) return error.reason
    const code = (error as { code?: unknown } | null)?.code
    return code === 'ENOSPC' || code === 'EACCES' || code === 'EPERM' ? 'disk' : 'network'
  }

  private async get(url: string, signal: AbortSignal): Promise<Response> {
    const res = await this.deps.fetch(url, signal)
    if (!res.ok) throw new KitError('network', `HTTP ${res.status} for ${url}`)
    return res
  }

  private async checksum(tool: Tool, signal: AbortSignal): Promise<string> {
    const sums = await (await this.get(tool.sumsUrl, signal)).text()
    const sum = checksumFor(sums, basename(tool.url))
    if (sum === null) throw new KitError('checksum', `no checksum for ${tool.name}`)
    return sum
  }

  /** Tải, kiểm mã, giải nén vào thư mục tạm rồi mới đổi tên: không bao giờ để lại công cụ nửa chừng. */
  private async fetchTool(tool: Tool, signal: AbortSignal, count: boolean): Promise<void> {
    const temp = join(this.deps.root, `new-${tool.name}`)
    const target = join(this.deps.root, tool.name)
    await rm(temp, { recursive: true, force: true })
    const out = join(temp, 'out')
    await mkdir(out, { recursive: true })
    try {
      const expected = await this.checksum(tool, signal)
      const file = join(temp, basename(tool.url))
      const actual = await this.save(tool, file, signal, count)
      if (actual !== expected) throw new KitError('checksum', `${tool.name} does not match`)
      if (file.endsWith('.zip')) await this.unpack(tool, file, join(temp, 'zip'), out, signal)
      else await rename(file, join(out, tool.files[0]!))
      for (const name of tool.files) await chmod(join(out, name), 0o755)
      await writeFile(join(out, 'sha256'), expected)
      signal.throwIfAborted()
      await this.replace(tool.name, out, target)
    } finally {
      await rm(temp, { recursive: true, force: true }).catch(() => undefined)
    }
  }

  /** Bản cũ chỉ bị xóa khi bản mới đã vào chỗ; không thay được thì bản cũ về lại. */
  private async replace(name: string, out: string, target: string): Promise<void> {
    const old = this.oldDir(name)
    const had = existsSync(target)
    await rm(old, { recursive: true, force: true })
    if (had) await move(target, old)
    try {
      await move(out, target)
    } catch (error) {
      if (had) await move(old, target)
      throw error
    }
    await rm(old, { recursive: true, force: true }).catch(() => undefined)
  }

  private async save(
    tool: Tool,
    file: string,
    signal: AbortSignal,
    count: boolean,
  ): Promise<string> {
    const res = await this.get(tool.url, signal)
    if (!res.body) throw new KitError('network', `empty answer for ${tool.name}`)
    const size = Number(res.headers.get('content-length'))
    if (count && size > 0) this.total += size - tool.bytes
    const hash = createHash('sha256')
    const meter = new Transform({
      transform: (chunk: Buffer, _encoding, next) => {
        hash.update(chunk)
        if (count) {
          this.received += chunk.length
          this.deps.onChange()
        }
        next(null, chunk)
      },
    })
    const body = Readable.fromWeb(res.body)
    await pipeline(body, meter, createWriteStream(file), { signal })
    return hash.digest('hex')
  }

  /** Chỉ giữ các file cần: chương trình và thư viện `.dll` nằm cạnh nó. */
  private async unpack(
    tool: Tool,
    zip: string,
    dir: string,
    out: string,
    signal: AbortSignal,
  ): Promise<void> {
    await mkdir(dir, { recursive: true })
    try {
      await this.deps.unzip(zip, dir, signal)
    } catch (error) {
      throw new KitError('unpack', `cannot unpack ${tool.name}: ${(error as Error).message}`)
    }
    for (const file of await filesIn(dir)) {
      const name = basename(file)
      if (tool.files.includes(name) || name.endsWith('.dll')) await rename(file, join(out, name))
    }
    if (!tool.files.every((name) => existsSync(join(out, name))))
      throw new KitError('unpack', `${tool.name} is incomplete`)
  }
}

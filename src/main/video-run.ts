// Chạy yt-dlp và dừng hẳn nó. CHỈ CLAUDE sửa: chạy chương trình ngoài với dữ liệu lạ (link, tên video).
import { execFile, spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

/** Giữ phần cuối của stderr để tìm dòng lỗi. */
const MAX_STDERR = 64 * 1024
/** JSON của playlist lớn khoảng vài MB. */
const MAX_STDOUT = 64 * 1024 * 1024

export interface RunResult {
  code: number | null
  stdout: string
  stderr: string
}

export interface RunOptions {
  signal: AbortSignal
  /** Nhận từng dòng stdout và stderr; có hàm này thì `stdout` trả về ''. */
  onLine?: (line: string) => void
  /** Thư mục tạm riêng: yt-dlp tự giải nén khoảng 30 MB, bị giết thì để lại. Người gọi xóa. */
  tempDir?: string
}

/** Không chạy được file (chưa có, bị phần mềm diệt virus xóa). */
export class RunFailedError extends Error {
  override name = 'RunFailedError'
}

const running = new Set<ChildProcess>()

const TASKKILL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe')
const killArgs = (pid: number): string[] => ['/pid', String(pid), '/T', '/F']

/** Giết cả cây: bản .exe của yt-dlp chạy hai tiến trình, và gọi ffmpeg, Deno. */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return
  if (process.platform === 'win32') execFile(TASKKILL, killArgs(child.pid), () => undefined)
  else {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      // Đã thoát.
    }
  }
}

/** Lúc thoát app: chờ giết xong, vì tiến trình con không tự chết theo app. */
export function killAllRuns(): void {
  for (const child of running) {
    if (process.platform === 'win32' && child.pid !== undefined)
      spawnSync(TASKKILL, killArgs(child.pid), { timeout: 3000, windowsHide: true })
    else killTree(child)
  }
}

/** Chạy tới khi thoát. Không qua shell. `signal` hủy thì giết rồi vẫn trả kết quả. */
export function run(file: string, args: string[], options: RunOptions): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const { signal, onLine, tempDir } = options
    const temp = tempDir === undefined ? {} : { TEMP: tempDir, TMP: tempDir, TMPDIR: tempDir }
    if (signal.aborted) return resolve({ code: null, stdout: '', stderr: '' })
    const env: NodeJS.ProcessEnv = { ...process.env, PYTHONIOENCODING: 'utf-8', ...temp }
    // Máy có NO_PROXY thì yt-dlp đi thẳng, không qua bộ lọc mạng.
    for (const name of Object.keys(env)) if (/^no_proxy$/i.test(name)) delete env[name]
    const child = spawn(file, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
      detached: process.platform !== 'win32',
      env,
    })
    running.add(child)
    const stop = (): void => killTree(child)
    signal.addEventListener('abort', stop, { once: true })
    let stdout = ''
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-MAX_STDERR)
    })
    if (onLine) {
      createInterface({ input: child.stdout }).on('line', onLine)
      // Với --quiet, yt-dlp báo tiến độ tải ở stdout nhưng báo bước ghép, đổi định dạng ở stderr.
      createInterface({ input: child.stderr }).on('line', onLine)
    } else
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (stdout.length > MAX_STDOUT) stop()
      })
    const end = (): void => {
      running.delete(child)
      signal.removeEventListener('abort', stop)
    }
    child.once('error', (error) => {
      end()
      reject(new RunFailedError(error.message))
    })
    child.once('close', (code) => {
      end()
      resolve({ code, stdout, stderr })
    })
  })
}

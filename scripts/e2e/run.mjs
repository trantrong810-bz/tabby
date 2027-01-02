#!/usr/bin/env node
// Chạy các kịch bản e2e với app thật, song song, trên Linux (CI và cloud).
//   npm run build && npm run e2e              mọi kịch bản trong SUITE
//   npm run e2e -- trinh-duyet-rieng theme    chỉ các kịch bản này (có thể ngoài SUITE)
// Mỗi kịch bản có màn hình ảo riêng (xvfb-run) và mạng riêng chỉ có 127.0.0.1 (unshare), nên các app
// không tranh cổng MCP và không ra internet. Trượt thì in đuôi log và thoát mã 1; không tự chạy lại.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, createWriteStream } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const REPO = resolve(import.meta.dirname, '../..')
const TIMEOUT_MS = 180_000
const TAIL_LINES = 40

/**
 * Lâu nhất đứng trước để cả lượt xong sớm. Chỉ nhận kịch bản chạy nhiều lần đều xanh.
 */
export const SUITE = [
  'luu-tai-khoan-moi-tab',
  'tai-video',
  'gd1-dot6-mcp',
  'gd2-dot2-pin',
  'gd2-dot1-vault',
  'hop-cookie',
  'tieu-de-cot',
  'gd1-dot3-isolation',
  'pin-tuy-chon',
  'chuong-thong-bao',
  'trang-phia-sau',
  'khi-khoi-dong',
  'cai-dat-luu-ngay',
  'trinh-duyet-trong',
  'khay-he-thong',
  'gd1-dot9-single-instance',
  'muse-dot-1-page-control',
  'nhieu-tai-khoan-mot-trinh-duyet',
  'proxy-moi-trinh-duyet',
  'trinh-duyet-rieng',
  'proxy-dot-1',
  'gd2-dot6-downloads',
  'mcp-toan-quyen',
  'trang-toan-man-hinh',
]

// Mạng mới chưa bật 127.0.0.1. Máy không có lệnh `ip` (cloud) thì bật bằng python.
const LOOPBACK_UP = `ip link set lo up 2>/dev/null || python3 -Ic "
import fcntl, socket, struct
fcntl.ioctl(socket.socket(), 0x8914, struct.pack('16sH14s', b'lo', 0x41, bytes(14)))"`

/** Hàm giết của từng kịch bản đang chạy, để Ctrl+C không để sót app. */
const running = new Set()

function descendants(root) {
  const table = execFileSync('ps', ['-eo', 'pid=,ppid='], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
  const found = [root]
  for (const parent of found) for (const [pid, ppid] of table) if (ppid === parent) found.push(pid)
  return found.slice(1)
}

function runOne(name, logDir) {
  const log = join(logDir, `${name}.log`)
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (/^(https?|all)_proxy$/i.test(key)) delete env[key]
  // Chế độ chỉ chụp ảnh của vài kịch bản: thoát mã 0 mà chưa kiểm gì.
  delete env.BEFORE
  delete env.ONLY_SHOTS
  const startedAt = Date.now()
  return new Promise((done) => {
    const child = spawn(
      'unshare',
      [
        '-rn',
        'bash',
        '-c',
        `${LOOPBACK_UP}; exec xvfb-run -a -s "-screen 0 1400x1000x24" node "$1"`,
        '_',
        join('scripts/e2e', `${name}.mjs`),
      ],
      { cwd: REPO, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    const file = createWriteStream(log)
    child.stdout.pipe(file, { end: false })
    child.stderr.pipe(file, { end: false })
    let timedOut = false
    // Playwright mở Electron ở nhóm tiến trình riêng, nên phải tìm theo cây trước khi giết.
    const killTree = () => {
      for (const pid of [...descendants(child.pid), -child.pid]) {
        try {
          process.kill(pid, 'SIGKILL')
        } catch {
          // Đã thoát.
        }
      }
    }
    running.add(killTree)
    const timer = setTimeout(() => {
      timedOut = true
      killTree()
    }, TIMEOUT_MS)
    child.on('error', (error) => file.write(`${error.message}\n`))
    child.on('close', (code) => {
      clearTimeout(timer)
      killTree()
      running.delete(killTree)
      file.end(() =>
        done({
          name,
          log,
          ok: code === 0,
          reason: timedOut ? `quá ${TIMEOUT_MS / 1000}s` : `mã ${code}`,
          seconds: Math.round((Date.now() - startedAt) / 1000),
        }),
      )
    })
  })
}

async function main(names) {
  if (process.platform !== 'linux') throw new Error('npm run e2e chỉ chạy trên Linux')
  if (!existsSync(join(REPO, 'out/main/index.js'))) throw new Error('chưa build: npm run build')
  const queue = names.length > 0 ? [...names] : [...SUITE]
  const unknown = queue.filter((name) => !existsSync(join(REPO, 'scripts/e2e', `${name}.mjs`)))
  if (unknown.length > 0) throw new Error(`không có kịch bản: ${unknown.join(', ')}`)
  const logDir = process.env.E2E_LOGS ?? mkdtempSync(join(tmpdir(), 'tabby-e2e-'))
  mkdirSync(logDir, { recursive: true })
  const workers = Number(process.env.E2E_WORKERS) || availableParallelism()
  const results = []
  await Promise.all(
    Array.from({ length: Math.min(workers, queue.length) }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        const result = await runOne(name, logDir)
        results.push(result)
        console.log(
          `${result.ok ? '✓' : '✗'} ${name} (${result.seconds}s)${result.ok ? '' : ` ${result.reason}`}`,
        )
      }
    }),
  )
  const failed = results.filter((result) => !result.ok)
  for (const { name, log } of failed) {
    const lines = readFileSync(log, 'utf8').trimEnd().split('\n')
    // Mục hỏng có thể nằm trước phần đuôi, mà ở CI thì không phải lúc nào cũng tải được log.
    const early = lines.slice(0, -TAIL_LINES).filter((line) => line.startsWith('✗'))
    console.log(`\n--- ${name}: ${log}\n${[...early, ...lines.slice(-TAIL_LINES)].join('\n')}`)
  }
  console.log(`\n${results.length - failed.length}/${results.length} kịch bản đạt, log ở ${logDir}`)
  return failed.length === 0 ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.on(signal, () => {
      for (const kill of running) kill()
      process.exit(130)
    })
  process.exit(await main(process.argv.slice(2)))
}

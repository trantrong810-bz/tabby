#!/usr/bin/env node
// Gọi thẳng DeepSeek (không qua agent) để viết code cho MỘT task, ít token nhất.
//
// Cách dùng (Claude chạy, chủ dự án không phải gõ):
//   node scripts/ds-task.mjs --plan docs/plans/gd1-dot-3.md --task 2 \
//     --write src/renderer/src/components/TabBar.tsx \
//     --read src/shared/types.ts,src/renderer/src/components/TabBar.test.tsx \
//     --test src/renderer/src/components/TabBar.test.tsx
//
// Mỗi lần gọi chỉ gửi: luật chung (cố định, để DeepSeek cache) + đoạn kế hoạch của task
// + nội dung đúng các file liên quan. DeepSeek trả về toàn bộ nội dung file cần ghi.
// Script ghi file, chạy kiểm tra; đỏ thì gửi lỗi (đã cắt ngắn) để sửa, tối đa --max-calls lần.
// Có trần token cứng cho mỗi task. Không bao giờ in khóa API.
import { execSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import { dirname, join, normalize, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'

const ROOT = resolve(import.meta.dirname, '..')

// File chỉ Claude được sửa (CLAUDE.md + kế hoạch). Script từ chối ghi vào.
const PROTECTED = [
  'src/shared/',
  'src/preload/',
  'src/main/ipc.ts',
  'src/main/ipc/',
  'src/main/app-url.ts',
  'src/main/app-window.ts',
  'src/main/alerts-setup.ts',
  'src/main/video-cookies.ts',
  'src/main/video-guard.ts',
  'src/main/video-kit.ts',
  'src/main/video-programs.ts',
  'src/main/video-run.ts',
  'src/main/videos-setup.ts',
  'src/main/account-files.ts',
  'src/main/account-import.ts',
  'src/main/account-export.ts',
  'src/main/metrics.ts',
  'src/main/address-controller.ts',
  'src/main/app-shell.ts',
  'src/main/blank-setup.ts',
  'src/main/browser-sessions.ts',
  'src/main/lock-setup.ts',
  'src/main/mcp-setup.ts',
  'src/main/partition-cleanup.ts',
  'src/main/proxy-setup.ts',
  'src/main/save-account-setup.ts',
  'src/main/security-setup.ts',
  'src/main/tabs-setup.ts',
  'src/main/tab-security.ts',
  'src/main/page-events.ts',
  'src/main/page-menu-setup.ts',
  'src/main/browser-lookup.ts',
  'src/main/cookies-controller.ts',
  'src/main/muse-setup.ts',
  'src/main/window-options.ts',
  'src/main/partitions.ts',
  'src/main/mcp/',
  'src/main/vault.ts',
  'src/main/secrets.ts',
  'src/main/security.ts',
  'src/main/clipboard.ts',
  'src/main/totp.ts',
  'src/renderer/src/env.d.ts',
  'src/main/page-control.ts',
  'src/main/debugger-lease.ts',
  'src/main/proxies.ts',
  'src/main/proxy-store.ts',
  'src/main/proxy-service.ts',
  'src/main/proxy-check.ts',
  'src/main/proxy-error-page.ts',
  'src/main/google-signin.ts',
  'src/main/lock-snapshot.ts',
  'src/main/page-mirror.ts',
  'src/main/lock-overlay.ts',
  'src/main/type-icons.ts',
  'src/main/type-icons-setup.ts',
  'src/main/cookies.ts',
  'src/main/muse-reader.ts',
  'src/main/sign-ins.ts',
  'src/main/save-sign-in.ts',
  'src/main/alerts.ts',
  'native/tabby-mcp.cs',
]

/** File chỉ Claude được sửa (đường dẫn tương đối, dấu "/"). */
export function isProtected(rel) {
  return PROTECTED.some((p) => rel === p || (p.endsWith('/') && rel.startsWith(p)))
}

export function parseArgs(argv) {
  const out = {
    read: [],
    write: [],
    test: [],
    maxCalls: 3,
    model: 'deepseek-flash',
    budget: 150000,
  }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    const v = argv[i + 1]
    const list = () =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    if (k === '--plan') out.plan = v
    else if (k === '--task') out.task = String(v)
    else if (k === '--read') out.read = list()
    else if (k === '--write') out.write = list()
    else if (k === '--test') out.test = list()
    else if (k === '--max-calls') out.maxCalls = Number(v)
    else if (k === '--model') out.model = v
    else if (k === '--budget') out.budget = Number(v)
    else if (k === '--dry-run') {
      out.dryRun = true
      continue
    } else throw new Error(`unknown argument ${k}`)
    i++
  }
  if (out.model !== 'deepseek-flash') {
    throw new Error('only deepseek-flash is allowed (owner decision 2026-12-18)')
  }
  if (!out.plan || !out.task || out.write.length === 0) {
    throw new Error('need --plan, --task and --write')
  }
  return out
}

/** Chuẩn hóa đường dẫn tương đối trong repo; ném lỗi nếu ra ngoài repo hoặc là file được bảo vệ. */
export function checkWritable(path, allowed) {
  const rel = normalize(path).split(sep).join('/')
  if (rel.startsWith('../') || rel.startsWith('/') || /^[a-zA-Z]:/.test(rel)) {
    throw new Error(`refusing path outside repo: ${path}`)
  }
  if (isProtected(rel)) {
    throw new Error(`refusing protected file: ${rel}`)
  }
  if (!allowed.includes(rel)) throw new Error(`file not in --write list: ${rel}`)
  return rel
}

/** Lấy đoạn "## Task N" của kế hoạch tới trước tiêu đề "## " kế tiếp. */
export function taskSection(planText, task) {
  const lines = planText.split(/\r?\n/)
  const start = lines.findIndex((l) => new RegExp(`^## Task ${task}\\b`).test(l))
  if (start < 0) throw new Error(`Task ${task} not found in plan`)
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l))
  if (end < 0) end = lines.length
  return lines.slice(start, end).join('\n').trim()
}

/** Tách các khối "=== FILE: path ===\n```...\n<nội dung>\n```" trong câu trả lời. */
export function parseFiles(text) {
  const files = []
  const re = /^=== FILE: (.+?) ===\s*\n```[^\n]*\n([\s\S]*?)\n```\s*$/gm
  let m
  while ((m = re.exec(text)) !== null) files.push({ path: m[1].trim(), content: m[2] + '\n' })
  return files
}

const RULES = `You write code for an Electron + React 19 + TypeScript (strict) project, Node 24.
Rules:
- Implement exactly the task given. Make the provided tests pass. Never change test files unless they are in the write list.
- Only output files from the write list. Output each file in FULL, in this exact format and nothing else:
=== FILE: <relative/path> ===
\`\`\`ts
<entire file content>
\`\`\`
- No explanations outside the blocks. Keep code small and clear; no new dependencies.
- No hard-coded UI text: use i18next t('key') and output both src/renderer/src/i18n/vi.json and en.json when keys are added (only if they are in the write list).
- Prettier style: no semicolons, single quotes, 2 spaces, trailing commas, width 100.
- ESLint: typescript-eslint recommendedTypeChecked and react-hooks (no setState synchronously inside useEffect; no floating promises: use void).`

function readRepo(rel) {
  const p = join(ROOT, rel)
  return existsSync(p) ? readFileSync(p, 'utf8') : null
}

function fileBlock(rel) {
  const c = readRepo(rel)
  return c === null
    ? `=== FILE: ${rel} === (does not exist yet)`
    : `=== FILE: ${rel} ===\n\`\`\`\n${c}\n\`\`\``
}

function run(cmd) {
  try {
    execSync(cmd, { cwd: ROOT, stdio: 'pipe', encoding: 'utf8' })
    return null
  } catch (e) {
    return `${cmd}\n${(e.stdout ?? '') + (e.stderr ?? '')}`
  }
}

/** Kiểm tra nhanh cho task: sửa định dạng, rồi lint + typecheck + test liên quan. Trả lỗi (cắt ngắn) hoặc null. */
function check(opts) {
  run(`npx prettier --write ${opts.write.join(' ')}`)
  run(`npx eslint --fix ${opts.write.filter((f) => /\.(ts|tsx|mjs)$/.test(f)).join(' ') || '.'}`)
  const steps = [
    'npm run typecheck',
    `npx eslint ${opts.write.filter((f) => /\.(ts|tsx|mjs)$/.test(f)).join(' ') || '.'}`,
    `npx vitest run ${opts.test.join(' ')}`,
  ]
  for (const s of steps) {
    const err = run(s)
    if (err) return err.length > 4000 ? err.slice(0, 1500) + '\n...\n' + err.slice(-2500) : err
  }
  return null
}

function apiKey() {
  if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim()
  const env = readRepo('.env') ?? ''
  const line = env.split(/\r?\n/).find((l) => l.startsWith('DEEPSEEK_API_KEY='))
  if (!line) throw new Error('DEEPSEEK_API_KEY not found')
  return line.slice('DEEPSEEK_API_KEY='.length).trim().replace(/^"|"$/g, '')
}

async function chat(model, messages) {
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey()}` },
    body: JSON.stringify({ model, messages, max_tokens: 32000, stream: false }),
  })
  if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`)
  const j = await res.json()
  return { text: j.choices[0].message.content ?? '', usage: j.usage ?? {} }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  for (const f of opts.write)
    checkWritable(
      f,
      opts.write.map((w) => normalize(w).split(sep).join('/')),
    )
  const section = taskSection(readFileSync(join(ROOT, opts.plan), 'utf8'), opts.task)
  const context = [...new Set([...opts.read, ...opts.write])].map(fileBlock).join('\n\n')
  const messages = [
    { role: 'system', content: RULES },
    {
      role: 'user',
      content: `TASK:\n${section}\n\nWRITE LIST: ${opts.write.join(', ')}\n\nCURRENT FILES:\n${context}`,
    },
  ]
  if (opts.dryRun) {
    console.log(messages.map((m) => m.content).join('\n\n----\n\n'))
    console.log(`\n[dry-run] ~${Math.round(JSON.stringify(messages).length / 3.5)} tokens`)
    return
  }

  const log = join(tmpdir(), 'ds-usage.csv')
  if (!existsSync(log)) writeFileSync(log, 'time,plan,task,call,model,hit,miss,out\n')
  let used = 0
  for (let call = 1; call <= opts.maxCalls; call++) {
    const model = opts.model
    const { text, usage } = await chat(model, messages)
    const hit = usage.prompt_cache_hit_tokens ?? 0
    const miss = usage.prompt_cache_miss_tokens ?? usage.prompt_tokens ?? 0
    const out = usage.completion_tokens ?? 0
    used += hit + miss + out
    appendFileSync(
      log,
      `${new Date().toISOString()},${opts.plan},${opts.task},${call},${model},${hit},${miss},${out}\n`,
    )
    console.log(`call ${call} ${model}: cache hit ${hit}, miss ${miss}, out ${out}`)

    const files = parseFiles(text)
    if (files.length === 0) {
      console.log('no files in answer')
    }
    for (const f of files) {
      const rel = checkWritable(
        f.path,
        opts.write.map((w) => normalize(w).split(sep).join('/')),
      )
      mkdirSync(dirname(join(ROOT, rel)), { recursive: true })
      writeFileSync(join(ROOT, rel), f.content)
    }
    const err =
      files.length === 0
        ? 'Your answer contained no FILE blocks in the required format.'
        : check(opts)
    if (!err) {
      console.log(`OK task ${opts.task}: ${used} tokens in ${call} call(s)`)
      console.log(`Commit line:\nDeepSeek: ${opts.plan} task ${opts.task}, ${used} tokens`)
      return
    }
    if (used > opts.budget) {
      console.log(`STOP: token budget ${opts.budget} reached`)
      break
    }
    messages.push({ role: 'assistant', content: text })
    messages.push({
      role: 'user',
      content: `Checks failed. Fix it. Output the full corrected files in the same format.\n\n${err}`,
    })
  }
  console.log(`FAILED task ${opts.task}: Claude must finish it (${used} tokens used)`)
  console.log(
    `Commit line:\nDeepSeek: skip failed: ${opts.plan} task ${opts.task}, ${used} tokens used`,
  )
  process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  // fetch của Node chỉ đi qua proxy (cloud) khi NODE_USE_ENV_PROXY có từ lúc khởi động.
  if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY) {
    const env = { ...process.env, NODE_USE_ENV_PROXY: '1' }
    process.exit(
      spawnSync(process.execPath, process.argv.slice(1), { env, stdio: 'inherit' }).status ?? 1,
    )
  }
  main().catch((e) => {
    console.error(String(e.message ?? e))
    process.exitCode = 1
  })
}

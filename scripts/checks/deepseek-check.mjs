#!/usr/bin/env node
// Chặn commit có code mà không ghi dòng "DeepSeek:" (CLAUDE.md, mục "Bắt buộc").
// Hook commit-msg: --message <file>. CI: không tham số, kiểm mọi commit của nhánh.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { checkCommit, deepseekLines } from './deepseek-trailer.mjs'

const SELF = 'scripts/checks/deepseek-check.mjs'
const HINT = 'See "Bắt buộc: DeepSeek" in CLAUDE.md'

const run = (args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

const tryRun = (args) => {
  try {
    return run(args)
  } catch {
    return null
  }
}

const planExists = (path) => existsSync(resolve(process.cwd(), path))

const sizeOf = (rev, path) => {
  const out = tryRun(['cat-file', '-s', `${rev}:${path}`])
  return out === null ? 0 : Number(out.trim()) || 0
}

const readFiles = (args, rev) => {
  // Lỗi git ở đây phải làm hỏng lần chạy, không được coi như "không có file".
  const tokens = run(args).split('\0')
  const files = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (!token) continue
    const parts = token.split('\t')
    if (parts.length < 3) continue
    let path = parts[2]
    if (path === '') {
      path = tokens[i + 2] ?? ''
      i += 2
    }
    if (!path) continue
    const added = parts[0] === '-' ? 0 : Number(parts[0]) || 0
    files.push({ path, added, size: sizeOf(rev, path) })
  }
  return files
}

const parentHasSelf = (rev) => {
  const parent = tryRun(['rev-parse', '--verify', '-q', `${rev}^`])
  if (!parent) return false
  return tryRun(['cat-file', '-e', `${parent.trim()}:${SELF}`]) !== null
}

const firstLine = (text) => text.split(/\r?\n/)[0].trim()

const fail = (problems) => {
  for (const p of problems) process.stderr.write(`${p.label}: ${p.subject}\n${p.error}\n`)
  process.stderr.write(`${HINT}\n`)
  process.exitCode = 1
}

const checkBranch = () => {
  const base = tryRun(['merge-base', 'origin/main', 'HEAD'])
  if (!base) {
    process.stderr.write('origin/main not found: run git fetch origin main first\n')
    process.exitCode = 1
    return
  }
  const revs = run(['rev-list', '--reverse', '--no-merges', `${base.trim()}..HEAD`])
  const commits = revs.split('\n').filter(Boolean)
  let checked = 0
  const problems = []
  const notes = []
  for (const rev of commits) {
    if (!parentHasSelf(rev)) continue
    checked++
    const message = run(['log', '-1', '--format=%B', rev])
    const subject = firstLine(message)
    const files = readFiles(
      ['show', '--format=', '--numstat', '-z', '-M', '--diff-filter=d', rev],
      rev,
    )
    const short = (tryRun(['rev-parse', '--short', rev]) ?? rev.slice(0, 7)).trim()
    const error = checkCommit({ subject, message, files }, planExists)
    if (error) problems.push({ label: short, subject, error })
    else for (const line of deepseekLines(message)) notes.push(`${short} ${line}`)
  }
  if (problems.length > 0) return fail(problems)
  process.stdout.write(`deepseek:check OK (${checked} commit(s) checked)\n`)
  for (const note of notes) process.stdout.write(`${note}\n`)
}

const checkHook = (file) => {
  if (tryRun(['rev-parse', '-q', '--verify', 'MERGE_HEAD']) !== null) return
  if (tryRun(['cat-file', '-e', `HEAD:${SELF}`]) === null) return
  const raw = readFileSync(file, 'utf8')
  const lines = raw.split(/\r?\n/).filter((line) => !line.startsWith('#'))
  const message = lines.join('\n')
  const subject = lines.map((line) => line.trim()).find((line) => line.length > 0) ?? ''
  const files = readFiles(['diff', '--cached', '--numstat', '-z', '-M', '--diff-filter=d'], '')
  const error = checkCommit({ subject, message, files }, planExists)
  if (error) fail([{ label: 'this commit', subject, error }])
}

const args = process.argv.slice(2)
if (args[0] === '--message') checkHook(args[1])
else checkBranch()

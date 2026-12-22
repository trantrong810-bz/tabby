// Chạy script thật trong một repo git tạm.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const SCRIPT = resolve(import.meta.dirname, 'deepseek-check.mjs')
const SELF = 'scripts/checks/deepseek-check.mjs'
const CODE = Array.from({ length: 60 }, (_, i) => `export const v${i} = ${i}`).join('\n') + '\n'
const USED = 'DeepSeek: docs/plans/p.md task 1, 900 tokens'
// Trong hook của git, các biến GIT_* sẽ trỏ về repo thật.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')))

let dir
const git = (...args) =>
  execFileSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: 'pipe' }).trim()
const put = (path, text) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true })
  writeFileSync(join(dir, path), text)
  git('add', path)
}
const commit = (message) => {
  git('commit', '-q', '--no-verify', '-m', message)
  return git('rev-parse', '--short', 'HEAD')
}
const run = (...args) => spawnSync('node', [SCRIPT, ...args], { cwd: dir, env, encoding: 'utf8' })
const hook = (message) => {
  writeFileSync(join(dir, 'MSG'), message)
  return run('--message', 'MSG')
}
/** main có hoặc chưa có chốt; đứng ở nhánh "work" tách từ main. */
const start = (withCheck) => {
  put('docs/plans/p.md', '## Task 1\n')
  if (withCheck) put(SELF, '// check\n')
  commit('chore: init')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  git('checkout', '-q', '-b', 'work')
}

beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'ds-check-')))
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'T')
  git('config', 'user.email', 't@example.com')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'core.autocrlf', 'false')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

describe('deepseek-check on a branch', () => {
  it('fails and lists every bad commit', () => {
    start(true)
    put('src/a.ts', CODE)
    const a = commit('feat: a')
    put('src/b.ts', CODE)
    const b = commit('feat: b\n\nDeepSeek: skip small')
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain(`${a}: feat: a`)
    expect(r.stderr).toContain(`${b}: feat: b`)
    expect(r.stderr).toContain('CLAUDE.md')
  })

  it('passes with DeepSeek runs and prints them', () => {
    start(true)
    put('src/a.ts', CODE)
    const a = commit(`feat: a\n\n${USED}`)
    put('docs/x.md', 'x\n')
    commit('docs: x')
    const r = run()
    expect(r.status).toBe(0)
    expect(r.stdout).toContain('deepseek:check OK (2 commit(s) checked)')
    expect(r.stdout).toContain(`${a} docs/plans/p.md task 1, 900 tokens`)
  })

  it('leaves commits made before the branch had the check alone', () => {
    start(false)
    put('src/old.ts', CODE)
    commit('feat: old')
    put(SELF, '// check\n')
    commit('ci: add check')
    expect(run().status).toBe(0)
    put('src/new.ts', CODE)
    commit('feat: new')
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('feat: new')
    expect(r.stderr).not.toContain('feat: old')
  })

  it('does not count deleted or moved files', () => {
    put('src/gone.ts', CODE)
    put('src/moved.ts', CODE.replaceAll('v', 'w'))
    start(true)
    git('rm', '-q', 'src/gone.ts')
    mkdirSync(join(dir, 'src/sub'))
    git('mv', 'src/moved.ts', 'src/sub/moved.ts')
    commit('refactor: move')
    expect(run().status).toBe(0)
  })

  it('fails when origin/main is missing instead of checking nothing', () => {
    start(true)
    git('update-ref', '-d', 'refs/remotes/origin/main')
    const r = run()
    expect(r.status).toBe(1)
    expect(r.stderr).toContain('git fetch origin main')
  })

  it('handles file names that are not ASCII', () => {
    start(true)
    put('src/tệp mới.ts', CODE)
    commit('feat: x')
    expect(run().stderr).toContain('src/tệp mới.ts')
  })
})

describe('deepseek-check as a commit-msg hook', () => {
  it('blocks staged code without a line and passes with one', () => {
    start(true)
    put('src/a.ts', CODE)
    const bad = hook('feat: a\n\n# DeepSeek: skip small\n')
    expect(bad.status).toBe(1)
    expect(bad.stderr).toContain('this commit: feat: a')
    expect(hook(`feat: a\n\n${USED}\n`)).toMatchObject({ status: 0, stdout: '' })
  })

  it('stays quiet before the check is on the branch and during a merge', () => {
    start(false)
    put('src/a.ts', CODE)
    expect(hook('feat: a').status).toBe(0)
    put(SELF, '// check\n')
    commit('ci: add check')
    put('src/b.ts', CODE)
    expect(hook('feat: b').status).toBe(1)
    writeFileSync(join(dir, '.git/MERGE_HEAD'), git('rev-parse', 'HEAD') + '\n')
    expect(hook('feat: b').status).toBe(0)
  })
})

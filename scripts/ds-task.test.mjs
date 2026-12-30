import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkWritable, isProtected, parseArgs, parseFiles, taskSection } from './ds-task.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))

describe('ds-task', () => {
  it('parses arguments with lists and defaults', () => {
    const o = parseArgs([
      '--plan',
      'p.md',
      '--task',
      '2',
      '--write',
      'a.ts, b.ts',
      '--read',
      'c.ts',
    ])
    expect(o).toMatchObject({ plan: 'p.md', task: '2', write: ['a.ts', 'b.ts'], read: ['c.ts'] })
    expect(o.model).toBe('deepseek-flash')
    expect(o.maxCalls).toBe(3)
  })

  it('refuses any model other than deepseek-flash', () => {
    expect(() =>
      parseArgs(['--plan', 'p.md', '--task', '1', '--write', 'a.ts', '--model', 'deepseek-v4-pro']),
    ).toThrow(/deepseek-flash/)
  })

  it('needs plan, task and write list', () => {
    expect(() => parseArgs(['--plan', 'p.md'])).toThrow()
  })

  it('extracts only the requested task section', () => {
    const plan = '# P\n\n## Task 1: A\nfoo\n\n## Task 2: B\nbar\n\n## Điều kiện xong đợt\nz'
    expect(taskSection(plan, 2)).toBe('## Task 2: B\nbar')
    expect(() => taskSection(plan, 9)).toThrow()
  })

  it('parses full-file blocks from the answer', () => {
    const text =
      'x\n=== FILE: src/a.ts ===\n```ts\nconst a = 1\n```\n\n=== FILE: src/b.tsx ===\n```\nb\n```\n'
    expect(parseFiles(text)).toEqual([
      { path: 'src/a.ts', content: 'const a = 1\n' },
      { path: 'src/b.tsx', content: 'b\n' },
    ])
  })

  it('refuses protected files, paths outside the repo and files not in the list', () => {
    expect(() => checkWritable('src/shared/types.ts', ['src/shared/types.ts'])).toThrow(/protected/)
    expect(() => checkWritable('src/main/mcp/server.ts', ['src/main/mcp/server.ts'])).toThrow(
      /protected/,
    )
    expect(() => checkWritable('../x.ts', ['../x.ts'])).toThrow(/outside/)
    expect(() => checkWritable('src/a.ts', ['src/b.ts'])).toThrow(/not in/)
    expect(checkWritable('src/a.ts', ['src/a.ts'])).toBe('src/a.ts')
  })

  it('protects every Claude-only file listed in CLAUDE.md', () => {
    const md = readFileSync(new URL('../CLAUDE.md', import.meta.url), 'utf8')
    const section = md.split('## File chỉ Claude được sửa')[1].split('\n## ')[0]
    const paths = [...section.matchAll(/`(src\/[^`]+)`/g)].map((m) => m[1].replace(/\*$/, ''))
    expect(paths.length).toBeGreaterThan(20)
    expect(paths.filter((p) => !isProtected(p))).toEqual([])
  })

  it('protects every file whose header says only Claude edits it', () => {
    const files = globSync(['src/**/*.{ts,tsx}', 'native/*.cs'], { cwd: ROOT })
      .map((f) => f.replaceAll('\\', '/'))
      .filter((f) => readFileSync(join(ROOT, f), 'utf8').includes('CHỈ CLAUDE'))
    expect(files.length).toBeGreaterThan(50)
    expect(files.filter((f) => !isProtected(f))).toEqual([])
  })
})

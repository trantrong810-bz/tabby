import { describe, expect, it } from 'vitest'
import {
  BIG_FILE_BYTES,
  SMALL_LINES,
  checkCommit,
  deepseekLines,
  isDelegable,
} from './deepseek-trailer.mjs'

const code = { path: 'src/renderer/src/components/TabBar.tsx', added: 200, size: 4000 }
const check = (line, files = [code], planExists = () => true) =>
  checkCommit({ subject: 'feat(ui): x', message: `feat(ui): x\n\n${line}\n`, files }, planExists)

describe('isDelegable', () => {
  it.each(['src/main/db.ts', 'src/renderer/src/App.tsx', 'scripts/e2e/a.mjs', 'src/main/tabs.ts'])(
    'counts %s',
    (p) => expect(isDelegable(p)).toBe(true),
  )
  it.each([
    'src/main/db.test.ts',
    'src/renderer/src/components/TabBar.test.tsx',
    'src/shared/types.ts',
    'src/main/mcp/server.ts',
    'src/main/cookies.ts',
    'src/renderer/src/styles.css',
    'docs/a.ts',
    'eslint.config.mjs',
  ])('skips %s', (p) => expect(isDelegable(p)).toBe(false))
})

describe('deepseekLines', () => {
  it('reads every line, also with CRLF, and ignores comments and prose', () => {
    const msg =
      'feat: x\r\n\r\nUse DeepSeek: no\r\n# DeepSeek: a\r\nDeepSeek: one \r\nDeepSeek: two'
    expect(deepseekLines(msg)).toEqual(['one', 'two'])
  })
})

describe('checkCommit', () => {
  it('blocks code without a DeepSeek line and says where the rule is', () => {
    const err = check('Co-Authored-By: Claude <a@b.c>')
    expect(err).toContain('missing "DeepSeek:" line')
    expect(err).toContain(code.path)
    expect(err).toContain('docs/chien-luoc-ai.md')
  })

  it('does not need a line without delegable code', () => {
    expect(check('', [{ path: 'docs/a.md', added: 900, size: 1 }])).toBeNull()
    expect(check('', [{ path: 'src/shared/types.ts', added: 900, size: 1 }])).toBeNull()
    expect(check('', [{ ...code, added: 0 }])).toBeNull()
  })

  it.each(['chore(release): 0.41.0', 'Revert "feat(ui): x"'])('lets "%s" pass', (subject) => {
    expect(checkCommit({ subject, message: subject, files: [code] }, () => true)).toBeNull()
  })

  it('accepts a DeepSeek run and needs its plan to exist', () => {
    const line = 'DeepSeek: docs/plans/a-b.md task 2, 12345 tokens'
    expect(check(line)).toBeNull()
    expect(check(line, [code], () => false)).toContain('plan not found')
  })

  it('verifies "small" against the added lines of all delegable files', () => {
    const half = { ...code, added: SMALL_LINES / 2 }
    expect(check('DeepSeek: skip small', [half, half])).toBeNull()
    expect(check('DeepSeek: skip small: rename a prop', [half])).toBeNull()
    expect(check('DeepSeek: skip small', [half, half, { ...code, added: 1 }])).toContain(
      'not small',
    )
  })

  it('verifies "big-file" against every delegable file', () => {
    const big = { path: 'src/renderer/src/App.tsx', added: 90, size: BIG_FILE_BYTES + 1 }
    expect(check('DeepSeek: skip big-file', [big])).toBeNull()
    const err = check('DeepSeek: skip big-file', [big, code])
    expect(err).toContain('not a big file')
    expect(err).toContain(code.path)
  })

  it.each(['failed', 'no-balance', 'owner'])('needs a detail for "%s"', (reason) => {
    expect(check(`DeepSeek: skip ${reason}: chủ dự án cho Claude làm hết`)).toBeNull()
    expect(check(`DeepSeek: skip ${reason}`)).toContain('needs a detail')
    expect(check(`DeepSeek: skip ${reason}:  ok `)).toContain('needs a detail')
  })

  it.each([
    'none',
    'skip',
    'skip unavailable: working in the cloud',
    'skip smaller',
    'docs/plans/a.md task 2',
    'docs/plans/a.md task 2, 0 tokens',
    'docs/other.md task 2, 10 tokens',
  ])('rejects "%s"', (line) => {
    const err = check(`DeepSeek: ${line}`)
    expect(err).toContain('not a valid DeepSeek line')
    expect(err).toContain(line)
  })

  it('checks every line, not only the first', () => {
    expect(check('DeepSeek: docs/plans/a.md task 1, 9 tokens\nDeepSeek: nope')).toContain('nope')
  })
})

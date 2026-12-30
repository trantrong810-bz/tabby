import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { IPC, IPC_EVENTS } from '../../src/shared/ipc-contract'
import { REPO, sourceFiles } from './source-files'

// Mỗi kênh phải có đủ hai đầu. Đầu main của các kênh gọi (IPC) có src/main/ipc.test.ts kiểm, đầu giao diện
// có src/preload/index.test.ts; ở đây kiểm đầu main của các kênh báo tin (IPC_EVENTS).

const read = (file: string): string => readFileSync(join(REPO, file), 'utf8')
const main = sourceFiles(['src/main']).map(read).join('\n')

const names = (source: string, pattern: RegExp): string[] =>
  [...source.matchAll(pattern)].map((match) => match[1] ?? '')

describe('IPC contract', () => {
  it('no two channels share a string', () => {
    const channels = [...Object.values(IPC), ...Object.values(IPC_EVENTS)]
    expect(channels.filter((c, i) => channels.indexOf(c) !== i)).toEqual([])
  })

  it('main sends every event', () => {
    const sent = new Set(names(main, /\bsend\(\s*IPC_EVENTS\.(\w+)/g))
    expect([...sent].sort()).toEqual(Object.keys(IPC_EVENTS).sort())
  })
})

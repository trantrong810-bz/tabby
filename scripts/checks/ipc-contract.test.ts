import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { IPC, IPC_EVENTS } from '../../src/shared/ipc-contract'
import { REPO, sourceFiles } from './source-files'

// Mỗi kênh phải có đủ hai đầu. Đầu main của các kênh gọi (IPC) đã có src/main/ipc.test.ts kiểm bằng cách
// chạy registerIpc; ở đây kiểm đầu preload và các kênh báo tin (IPC_EVENTS).

const read = (file: string): string => readFileSync(join(REPO, file), 'utf8')
const preload = read('src/preload/index.ts')
const main = sourceFiles(['src/main']).map(read).join('\n')

const names = (source: string, pattern: RegExp): string[] =>
  [...source.matchAll(pattern)].map((match) => match[1] ?? '')

describe('IPC contract', () => {
  it('no two channels share a string', () => {
    const channels = [...Object.values(IPC), ...Object.values(IPC_EVENTS)]
    expect(channels.filter((c, i) => channels.indexOf(c) !== i)).toEqual([])
  })

  it('the preload invokes every channel, once', () => {
    const invoked = names(preload, /ipcRenderer\s*\.invoke\(\s*IPC\.(\w+)/g)
    expect(invoked.sort()).toEqual(Object.keys(IPC).sort())
  })

  it('every event has a sender in main and a listener in the preload', () => {
    const sent = new Set(names(main, /\bsend\(\s*IPC_EVENTS\.(\w+)/g))
    const heard = new Set(names(preload, /ipcRenderer\.on\(\s*IPC_EVENTS\.(\w+)/g))
    expect([...sent].sort()).toEqual(Object.keys(IPC_EVENTS).sort())
    expect([...heard].sort()).toEqual(Object.keys(IPC_EVENTS).sort())
  })
})

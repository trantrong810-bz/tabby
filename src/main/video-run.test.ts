import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { run } from './video-run'

const node = process.execPath
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

describe('run', () => {
  it('returns what the program printed', async () => {
    const script = 'console.log("Bánh"); console.error("lỗi"); process.exit(3)'
    const result = await run(node, ['-e', script], { signal: new AbortController().signal })
    expect(result).toEqual({ code: 3, stdout: 'Bánh\n', stderr: 'lỗi\n' })
  })

  it('stopping also stops what the program started', async () => {
    const mark = join(mkdtempSync(join(tmpdir(), 'tabby-run-')), 'song')
    const child = `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(mark)}, ''), 700)`
    const parent = `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}]);
      console.log('go'); setTimeout(() => {}, 5000)`
    const abort = new AbortController()
    const done = run(node, ['-e', parent], { signal: abort.signal, onLine: () => abort.abort() })
    // Linux trả null, Windows (taskkill) trả 1.
    expect((await done).code).not.toBe(0)
    await wait(1200)
    expect(existsSync(mark)).toBe(false)
  })

  it('does not start when already cancelled', async () => {
    const result = await run('khong-co-file-nay', [], { signal: AbortSignal.abort() })
    expect(result.code).toBeNull()
  })

  it('says when the program cannot be started', async () => {
    const signal = new AbortController().signal
    await expect(run('khong-co-file-nay', [], { signal })).rejects.toMatchObject({
      name: 'RunFailedError',
    })
  })

  it('never lets NO_PROXY of the computer skip the network guard, and uses its own temp folder', async () => {
    process.env.NO_PROXY = '*'
    const script = 'console.log(JSON.stringify([process.env.NO_PROXY ?? null, process.env.TEMP]))'
    const result = await run(node, ['-e', script], {
      signal: new AbortController().signal,
      tempDir: tmpdir(),
    })
    delete process.env.NO_PROXY
    expect(JSON.parse(result.stdout)).toEqual([null, tmpdir()])
  })

  it('hands over the lines of both outputs, and still keeps the errors', async () => {
    const lines: string[] = []
    const script = 'console.log("TABBY-DL"); console.error("TABBY-PP")'
    const result = await run(node, ['-e', script], {
      signal: new AbortController().signal,
      onLine: (line) => lines.push(line),
    })
    expect(lines.sort()).toEqual(['TABBY-DL', 'TABBY-PP'])
    expect(result.stderr).toContain('TABBY-PP')
  })
})

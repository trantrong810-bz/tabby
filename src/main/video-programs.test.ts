import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { RunFailedError, type RunOptions, type RunResult } from './video-run'
import { VideoError, VideoPrograms } from './video-programs'

const JAR =
  '# Netscape HTTP Cookie File\n.y.vn\tTRUE\t/\tTRUE\t0\tsid\tBI-MAT-123\n.y.vn\tTRUE\t/\tTRUE\t0\tl\tvi\n'
const ROOT = join('/kit', 'tmp')
const signal = new AbortController().signal

function setup(run: (args: string[], options: RunOptions) => Promise<Partial<RunResult>>) {
  const log: string[] = []
  const calls: string[][] = []
  const update = vi.fn(() => Promise.resolve(true))
  const programs = new VideoPrograms({
    kit: {
      paths: () => ({ ytDlp: 'Y', deno: 'D', ffmpegDir: 'F', ffprobe: 'P', cacheDir: 'C' }),
      update,
    },
    proxy: () => Promise.resolve('http://127.0.0.1:9'),
    run: async (_file, args, options) => {
      calls.push(args)
      log.push('run')
      return { code: 0, stdout: '', stderr: '', ...(await run(args, options)) }
    },
    runRoot: ROOT,
    files: {
      makeDir: () => Promise.resolve(void log.push('make')),
      removeDir: () => Promise.resolve(void log.push('remove')),
      writeSecret: (path, text) => Promise.resolve(void log.push(`write ${path} ${text}`)),
    },
  })
  return { programs, log, calls, update }
}

describe('cookies for one run', () => {
  const written = `write ${join(ROOT, '1', 'cookies.txt')} ${JAR}`

  it('are only in a temporary file, never in the arguments', async () => {
    const t = setup(() => Promise.resolve({}))
    await t.programs.ytDlp(['--', 'u'], { signal }, JAR)
    expect(t.calls[0]!.slice(0, 2)).toEqual(['--cookies', join(ROOT, '1', 'cookies.txt')])
    expect(t.calls.flat().join(' ')).not.toContain('BI-MAT')
    expect(t.log).toEqual(['make', written, 'run', 'remove'])
  })

  it('leave the disk when the program fails or cannot start', async () => {
    for (const error of [new Error('x'), new RunFailedError('ENOENT')]) {
      const t = setup(() => Promise.reject(error))
      await expect(t.programs.ytDlp([], { signal }, JAR)).rejects.toThrow()
      expect(t.log.at(-1)).toBe('remove')
    }
  })

  it('are not written for a cancelled run or a run without cookies', async () => {
    const t = setup(() => Promise.resolve({}))
    await t.programs.ytDlp([], { signal }, '')
    await t.programs.ytDlp([], { signal: AbortSignal.abort() }, JAR)
    expect(t.log.join()).not.toContain('write')
    expect(t.calls.flat()).not.toContain('--cookies')
  })

  it('are hidden in what the program says, except words too short to be a secret', async () => {
    const t = setup(() => Promise.resolve({ stderr: 'ERROR: sid=BI-MAT-123 vi' }))
    const { stderr } = await t.programs.ytDlp([], { signal }, JAR)
    expect(stderr).toBe('ERROR: sid=*** vi')
  })
})

describe('sites', () => {
  it('are read once, and again after an update', async () => {
    const t = setup(() => Promise.resolve({ stdout: 'vimeo\n' }))
    expect(await t.programs.sites()).toEqual([
      { id: 'vimeo', name: 'Vimeo', popular: true, broken: false },
    ])
    await t.programs.sites()
    expect(t.calls).toHaveLength(1)
    await t.programs.update()
    await t.programs.sites()
    expect(t.calls).toHaveLength(2)
  })

  it('a failed read is tried again next time', async () => {
    const answers = [{ stdout: '', stderr: 'boom' }, { stdout: 'vimeo\n' }]
    const t = setup(() => Promise.resolve(answers.shift()!))
    await expect(t.programs.sites()).rejects.toBeInstanceOf(VideoError)
    expect(await t.programs.sites()).toHaveLength(1)
  })
})

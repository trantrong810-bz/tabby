import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as fsp from 'node:fs/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checksumFor, VideoKit } from './video-kit'

vi.mock('node:fs/promises', { spy: true })

const sha = (text: string): string => createHash('sha256').update(text).digest('hex')
const DENO = 'deno-x86_64-pc-windows-msvc.zip'
const FFMPEG = 'ffmpeg-master-latest-win64-gpl-shared.zip'

let root: string
let files: Record<string, string>
let hold: Promise<void> | null

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'tabby-kit-'))
  hold = null
  files = {
    'yt-dlp.exe': 'yt v1',
    [DENO]: 'deno zip',
    [FFMPEG]: 'ffmpeg zip',
  }
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

function setup(patch: Record<string, string | null> = {}) {
  const fetched: string[] = []
  const onChange = vi.fn()
  const kit = new VideoKit({
    root,
    platform: 'win32',
    onChange,
    fetch: async (url, signal) => {
      const name = url.split('/').at(-1)!
      fetched.push(name)
      await hold
      signal.throwIfAborted()
      if (patch[name] === null) return new Response('', { status: 500 })
      if (patch[name] !== undefined) return new Response(patch[name])
      if (name === 'SHA2-256SUMS')
        return new Response(`${sha('other')}  yt-dlp\n${sha(files['yt-dlp.exe']!)}  yt-dlp.exe\n`)
      if (name === `${DENO}.sha256sum`)
        return new Response(
          `\nAlgorithm : SHA256\nHash      : ${sha(files[DENO]!).toUpperCase()}\n`,
        )
      if (name === 'checksums.sha256') return new Response(`${sha(files[FFMPEG]!)}  ${FFMPEG}\n`)
      return new Response(files[name], {
        headers: { 'content-length': String(files[name]!.length) },
      })
    },
    unzip: (zip, dir) => {
      const bin = join(dir, 'pkg', 'bin')
      mkdirSync(bin, { recursive: true })
      const names = zip.includes('deno')
        ? ['deno.exe']
        : ['ffmpeg.exe', 'ffprobe.exe', 'ffplay.exe', 'avcodec.dll']
      for (const name of names) writeFileSync(join(bin, name), name)
      return Promise.resolve()
    },
  })
  return { kit, fetched, onChange }
}

describe('checksumFor', () => {
  it('finds the exact file, never a similar one', () => {
    const sums = `${sha('a')}  yt-dlp\n${sha('b')} *yt-dlp.exe\n`
    expect(checksumFor(sums, 'yt-dlp.exe')).toBe(sha('b'))
    expect(checksumFor(sums, 'yt-dlp_x86.exe')).toBeNull()
  })
})

describe('VideoKit', () => {
  it('installs everything once and keeps only what is needed', async () => {
    const { kit, fetched } = setup()
    expect(kit.state()).toMatchObject({ status: 'missing' })
    const first = kit.install()
    expect(kit.state()).toMatchObject({ status: 'installing' })
    expect(kit.install()).toBe(first)
    expect(await first).toBe(true)
    expect(kit.state()).toEqual({ status: 'ready' })
    expect(existsSync(kit.paths().ytDlp)).toBe(true)
    expect(existsSync(join(kit.paths().ffmpegDir, 'avcodec.dll'))).toBe(true)
    expect(existsSync(join(kit.paths().ffmpegDir, 'ffplay.exe'))).toBe(false)
    const count = fetched.length
    expect(await kit.install()).toBe(true)
    expect(fetched).toHaveLength(count)
  })

  it('refuses a file that does not match its checksum', async () => {
    const { kit } = setup({ 'yt-dlp.exe': 'tampered' })
    expect(await kit.install()).toBe(false)
    expect(kit.state()).toMatchObject({ status: 'failed', error: 'checksum' })
    expect(existsSync(kit.paths().ytDlp)).toBe(false)
  })

  it('goes on from the tools it already has after an error', async () => {
    expect(await setup({ [FFMPEG]: null }).kit.install()).toBe(false)
    const { kit, fetched } = setup()
    expect(await kit.install()).toBe(true)
    expect(fetched).not.toContain('yt-dlp.exe')
  })

  it('cancel leaves nothing half done, and is not an error', async () => {
    let release = (): void => undefined
    hold = new Promise((resolve) => (release = resolve))
    const { kit } = setup()
    const done = kit.install()
    kit.cancel()
    release()
    expect(await done).toBe(false)
    expect(kit.state()).toMatchObject({ status: 'missing' })
    expect(existsSync(join(root, 'new-yt-dlp'))).toBe(false)
  })

  it('updates yt-dlp only when there is a newer one', async () => {
    const { kit } = setup()
    await kit.install()
    expect(await kit.update()).toBe(false)
    files['yt-dlp.exe'] = 'yt v2'
    expect(await kit.update()).toBe(true)
    expect(readFileSync(kit.paths().ytDlp, 'utf8')).toBe('yt v2')
  })

  it('an update that fails keeps the old one', async () => {
    await setup().kit.install()
    const { kit } = setup({ 'SHA2-256SUMS': null })
    expect(await kit.update()).toBe(false)
    expect(kit.ready()).toBe(true)
  })

  it('keeps the old one when the new one cannot be moved into place', async () => {
    const { kit } = setup()
    await kit.install()
    files['yt-dlp.exe'] = 'yt v2'
    const real = vi.mocked(fsp.rename).getMockImplementation()
    const { rename } = await vi.importActual<typeof fsp>('node:fs/promises')
    vi.mocked(fsp.rename).mockImplementation((from, to) =>
      String(from).endsWith('out') && String(to).endsWith('yt-dlp')
        ? Promise.reject(Object.assign(new Error('EPERM'), { code: 'EPERM' }))
        : rename(from, to),
    )
    expect(await kit.update()).toBe(false)
    vi.mocked(fsp.rename).mockImplementation(real ?? rename)
    expect(readFileSync(kit.paths().ytDlp, 'utf8')).toBe('yt v1')
    expect(readFileSync(join(root, 'yt-dlp', 'sha256'), 'utf8')).toBe(sha('yt v1'))
    expect(await kit.update()).toBe(true)
  })

  it('takes the old one back when the app closed in the middle of an update', async () => {
    await setup().kit.install()
    renameSync(join(root, 'yt-dlp'), join(root, 'old-yt-dlp'))
    expect(setup().kit.ready()).toBe(true)
  })

  it('clears an old copy that could not be deleted while it was running', async () => {
    await setup().kit.install()
    mkdirSync(join(root, 'old-yt-dlp'))
    expect(setup().kit.ready()).toBe(true)
    await vi.waitFor(() => expect(existsSync(join(root, 'old-yt-dlp'))).toBe(false))
  })
})

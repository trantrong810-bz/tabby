import { EventEmitter } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ListChange } from '../shared/list-change'
import type { DownloadEntry } from '../shared/types'
import { migrate } from './db'
import {
  ConfirmRequiredError,
  DownloadManager,
  downloadFileName,
  hostOf,
  isDangerousFile,
  sanitizeFileName,
  uniquePath,
  type DownloadItemLike,
} from './downloads'
import { NotFoundError } from '../shared/ipc-contract'

const DIR = join('/home', 'u', 'Downloads', 'Tabby')

class FakeItem extends EventEmitter implements DownloadItemLike {
  savePath = ''
  received = 0
  paused = false
  resumable = true
  cancelled = false
  constructor(
    private readonly name: string,
    private readonly total = 100,
    private readonly url = 'https://cdn.example.com/f?token=secret',
  ) {
    super()
  }
  getFilename = (): string => this.name
  getURL = (): string => this.url
  getTotalBytes = (): number => this.total
  getReceivedBytes = (): number => this.received
  isPaused = (): boolean => this.paused
  canResume = (): boolean => this.resumable
  pause = (): void => {
    this.paused = true
  }
  resume = (): void => {
    this.paused = false
  }
  cancel = (): void => {
    this.cancelled = true
    this.emit('done', {}, 'cancelled')
  }
  setSavePath = (p: string): void => {
    this.savePath = p
  }
  finish(state: 'completed' | 'cancelled' | 'interrupted' = 'completed'): void {
    if (state === 'completed') this.received = this.getTotalBytes()
    this.emit('done', {}, state)
  }
}

let db: DatabaseSync | undefined

function setup(files: string[] = []) {
  db = new DatabaseSync(':memory:')
  migrate(db)
  const disk = new Set(files)
  const published: ListChange<DownloadEntry>[] = []
  const timers: (() => void)[] = []
  const deps = {
    db,
    dir: () => DIR,
    ensureDir: vi.fn(),
    exists: (p: string) => disk.has(p),
    accountOf: (partition: string) =>
      partition === 'persist:acc-a' ? { id: 12, label: '12 (Shop) - a@x.vn' } : null,
    publish: vi.fn((change: ListChange<DownloadEntry>) => void published.push(change)),
    openPath: vi.fn(() => Promise.resolve('')),
    showItemInFolder: vi.fn(),
    now: () => new Date('2026-12-19T03:00:00Z'),
    setTimer: (fn: () => void) => timers.push(fn),
  }
  const manager = new DownloadManager(deps)
  return { manager, deps, disk, published, timers }
}

afterEach(() => {
  db?.close()
  db = undefined
})

describe('file names', () => {
  it('prefixes the account ID', () => {
    expect(downloadFileName(12, 'hoadon.pdf')).toBe('12_hoadon.pdf')
    expect(downloadFileName(null, 'hoadon.pdf')).toBe('hoadon.pdf')
  })

  it('makes names safe on Windows', () => {
    expect(sanitizeFileName('a<b>:c"d|e?f*.txt')).toBe('a_b__c_d_e_f_.txt')
    expect(sanitizeFileName('..\\..\\evil.exe')).toBe('evil.exe')
    expect(sanitizeFileName('dir/name.txt. ')).toBe('name.txt')
    expect(sanitizeFileName('CON.txt')).toBe('_CON.txt')
    expect(sanitizeFileName('')).toBe('download')
    expect(sanitizeFileName('..')).toBe('download')
    const long = sanitizeFileName(`${'x'.repeat(300)}.pdf`)
    expect(long).toHaveLength(180)
    expect(long.endsWith('.pdf')).toBe(true)
  })

  it('adds (1), (2) when the name is taken', () => {
    const taken = new Set([join(DIR, '12_a.pdf'), join(DIR, '12_a (1).pdf')])
    expect(uniquePath(DIR, '12_a.pdf', (p) => taken.has(p))).toBe(join(DIR, '12_a (2).pdf'))
    expect(uniquePath(DIR, '12_noext', () => false)).toBe(join(DIR, '12_noext'))
  })

  it('flags executable files', () => {
    for (const n of ['a.exe', 'b.MSI', 'c.bat', 'd.ps1', 'e.lnk', 'f.js']) {
      expect(isDangerousFile(n)).toBe(true)
    }
    for (const n of ['a.pdf', 'b.zip', 'c.png', 'noext']) expect(isDangerousFile(n)).toBe(false)
  })

  it('keeps only the host of the download URL', () => {
    expect(hostOf('https://cdn.example.com/f?token=secret')).toBe('cdn.example.com')
    expect(hostOf('blob:nope')).toBe('')
  })
})

describe('DownloadManager', () => {
  it('saves into the Tabby folder as ID_name without asking, and lists it', () => {
    const { manager, deps } = setup([join(DIR, '12_hoadon.pdf')])
    const item = new FakeItem('hoadon.pdf')
    const id = manager.begin(item, 'persist:acc-a')
    expect(deps.ensureDir).toHaveBeenCalledWith(DIR)
    expect(item.savePath).toBe(join(DIR, '12_hoadon (1).pdf'))
    const [entry] = manager.list()
    expect(entry).toMatchObject({
      id,
      accountId: 12,
      accountLabel: '12 (Shop) - a@x.vn',
      fileName: '12_hoadon (1).pdf',
      host: 'cdn.example.com',
      state: 'progressing',
      totalBytes: 100,
      dangerous: false,
    })
    expect(manager.activeCount()).toBe(1)
  })

  it('does not give two running downloads the same path', () => {
    const { manager } = setup()
    const a = new FakeItem('x.zip')
    const b = new FakeItem('x.zip')
    manager.begin(a, 'persist:acc-a')
    manager.begin(b, 'persist:acc-a')
    expect(b.savePath).toBe(join(DIR, '12_x (1).zip'))
  })

  it('records completion and progress, throttling progress updates', () => {
    const { manager, deps, disk, timers } = setup()
    const item = new FakeItem('a.pdf')
    manager.begin(item, 'persist:acc-a')
    deps.publish.mockClear()
    item.received = 40
    item.emit('updated', {}, 'progressing')
    item.emit('updated', {}, 'progressing')
    expect(timers).toHaveLength(1)
    timers[0]!()
    expect(deps.publish).toHaveBeenCalledTimes(1)
    expect(manager.list()[0]!.receivedBytes).toBe(40)
    disk.add(item.savePath)
    item.finish()
    expect(manager.list()[0]).toMatchObject({
      state: 'completed',
      receivedBytes: 100,
      missing: false,
    })
    expect(manager.activeCount()).toBe(0)
  })

  it('pauses, resumes and cancels', () => {
    const { manager } = setup()
    const item = new FakeItem('a.pdf')
    const id = manager.begin(item, 'persist:acc-a')
    manager.pause(id)
    expect(manager.list()[0]).toMatchObject({ state: 'paused', canResume: true })
    manager.resume(id)
    expect(manager.list()[0]!.state).toBe('progressing')
    manager.cancel(id)
    expect(manager.list()[0]!.state).toBe('cancelled')
    expect(() => manager.pause(id)).toThrow(NotFoundError)
  })

  it('requires confirmation before opening an executable', async () => {
    const { manager, deps, disk } = setup()
    const item = new FakeItem('setup.exe')
    const id = manager.begin(item, 'persist:acc-a')
    expect(manager.list()[0]!.dangerous).toBe(true)
    await expect(manager.open(id, true)).rejects.toThrow(NotFoundError) // chưa xong
    disk.add(item.savePath)
    item.finish()
    await expect(manager.open(id, false)).rejects.toThrow(ConfirmRequiredError)
    expect(deps.openPath).not.toHaveBeenCalled()
    await manager.open(id, true)
    expect(deps.openPath).toHaveBeenCalledWith(item.savePath)
  })

  it('reports files that were deleted from disk', async () => {
    const { manager, deps, disk } = setup()
    const item = new FakeItem('a.pdf')
    const id = manager.begin(item, 'persist:acc-a')
    disk.add(item.savePath)
    item.finish()
    disk.delete(item.savePath)
    expect(manager.list()[0]!.missing).toBe(true)
    await expect(manager.open(id, false)).rejects.toThrow(NotFoundError)
    manager.showInFolder(id)
    expect(deps.showItemInFolder).toHaveBeenCalledWith(DIR)
  })

  it('surfaces errors from opening the file', async () => {
    const { manager, deps, disk } = setup()
    const item = new FakeItem('a.pdf')
    const id = manager.begin(item, 'persist:acc-a')
    disk.add(item.savePath)
    item.finish()
    deps.openPath.mockResolvedValueOnce('no app')
    await expect(manager.open(id, false)).rejects.toThrow('no app')
  })

  it('removes entries without touching files, cancelling running ones', () => {
    const { manager } = setup()
    const running = new FakeItem('a.pdf')
    const done = new FakeItem('b.pdf')
    const runningId = manager.begin(running, 'persist:acc-a')
    manager.begin(done, 'persist:other')
    done.finish()
    expect(manager.clearFinished()).toBe(1)
    expect(manager.list().map((e) => e.id)).toEqual([runningId])
    manager.remove([runningId])
    expect(running.cancelled).toBe(true)
    expect(manager.list()).toEqual([])
    expect(() => manager.remove([runningId])).toThrow(NotFoundError)
  })

  it('keeps every entry and sends only the ones that changed', () => {
    const { manager, published } = setup()
    for (let i = 0; i < 205; i++) {
      const item = new FakeItem(`f${i}.txt`)
      manager.begin(item, 'persist:acc-a')
      if (i < 204) item.finish()
    }
    expect(manager.list()).toHaveLength(205)
    expect(manager.list(2).map((d) => d.fileName)).toEqual(['12_f204.txt', '12_f203.txt'])
    expect(published.every((change) => change.rows.length === 1)).toBe(true)
    const [running, done] = manager.list(2)
    manager.remove([done!.id])
    expect(published.at(-1)).toEqual({ rows: [], gone: [done!.id] })
    expect(manager.clearFinished()).toBe(203)
    expect(published.at(-1)!.gone).toHaveLength(203)
    expect(manager.list().map((d) => d.id)).toEqual([running!.id])
  })

  it('marks downloads left running by a previous run as interrupted', () => {
    const { deps } = setup()
    deps.db
      .prepare(
        "INSERT INTO downloads (file_name, path, state, started_at) VALUES ('a', '/a', 'progressing', 'n')",
      )
      .run()
    const again = new DownloadManager(deps)
    expect(again.list()[0]).toMatchObject({ state: 'interrupted', canResume: false })
  })

  it('attaches to a session once', () => {
    const { manager } = setup()
    const ses = new EventEmitter()
    manager.attach(ses, 'persist:acc-a')
    manager.attach(ses, 'persist:acc-a')
    expect(ses.listenerCount('will-download')).toBe(1)
    const item = new FakeItem('a.pdf')
    ses.emit('will-download', {}, item, {})
    expect(item.savePath).toBe(join(DIR, '12_a.pdf'))
  })
})

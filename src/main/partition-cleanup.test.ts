import { existsSync, mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ session: {} }))
const { sweepOrphanPartitions } = await import('./partition-cleanup')
const { openDatabase } = await import('./db')
const { createRepository } = await import('./repository')

const uid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
function create() {
  const userData = mkdtempSync(join(tmpdir(), 'tabby-sweep-'))
  const dir = (id: string): string => join(userData, 'Partitions', `acc-${id}`)
  const db = openDatabase(':memory:')
  return { userData, dir, db, repo: createRepository(db) }
}

describe('sweepOrphanPartitions', () => {
  it('deletes only data that no account or "Trống" browser owns', async () => {
    const { userData, dir, db, repo } = create()
    const type = repo.createAccountType({ name: 'T', homeUrl: 'https://t.test/', color: '#1677e0' })
    const kept = repo.createAccount({ typeId: type.id })
    const trashed = repo.createAccount({ typeId: type.id })
    repo.removeAccount(trashed.id)
    for (const id of [kept.uid, trashed.uid, uid(1), uid(2)])
      mkdirSync(dir(id), { recursive: true })
    sweepOrphanPartitions(userData, db, [uid(1)])
    await vi.waitFor(() => expect(existsSync(dir(uid(2)))).toBe(false))
    for (const id of [kept.uid, trashed.uid, uid(1)]) expect(existsSync(dir(id))).toBe(true)
  })

  it('keeps everything when there is no account (the database may be lost)', async () => {
    const { userData, dir, db } = create()
    mkdirSync(dir(uid(2)), { recursive: true })
    sweepOrphanPartitions(userData, db, [])
    await new Promise((r) => setTimeout(r, 30))
    expect(existsSync(dir(uid(2)))).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MIGRATIONS, migrate, openDatabase } from './db'
import { createRepository } from './repository'

function tableNames(db: DatabaseSync): string[] {
  return db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
    .all()
    .map((row) => String(row.name))
}

function columnNames(db: DatabaseSync, table: string): string[] {
  return db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .map((row) => String(row.name))
}

function indexNames(db: DatabaseSync, table: string): string[] {
  return db
    .prepare(`PRAGMA index_list(${table})`)
    .all()
    .map((row) => String(row.name))
}

function userVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get()
  return Number(row?.user_version ?? -1)
}

describe('openDatabase', () => {
  it('applies every migration and reports the latest user_version', () => {
    const db = openDatabase(':memory:')
    try {
      expect(tableNames(db)).toEqual(
        expect.arrayContaining(['account_types', 'accounts', 'mcp_audit', 'settings']),
      )
      expect(userVersion(db)).toBe(MIGRATIONS.length)
    } finally {
      db.close()
    }
  })

  it('enables foreign key enforcement', () => {
    const db = openDatabase(':memory:')
    try {
      const row = db.prepare('PRAGMA foreign_keys').get()
      expect(Number(row?.foreign_keys)).toBe(1)
    } finally {
      db.close()
    }
  })

  it('creates mcp_enabled columns and the accounts indexes', () => {
    const db = openDatabase(':memory:')
    try {
      expect(columnNames(db, 'account_types')).toContain('mcp_enabled')
      expect(columnNames(db, 'account_types')).toContain('mcp_page_control')
      expect(columnNames(db, 'account_types')).toContain('ai_notes')
      expect(columnNames(db, 'accounts')).toContain('mcp_enabled')
      expect(indexNames(db, 'accounts')).toEqual(
        expect.arrayContaining(['idx_accounts_type_id', 'idx_accounts_deleted_at']),
      )
    } finally {
      db.close()
    }
  })
})

describe('migrate', () => {
  it('adds the length of the videos to a database that already has the chat messages', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'tabby-db-')), 'data.db')
    const old = openDatabase(file)
    old.exec('ALTER TABLE muse_messages DROP COLUMN seconds')
    old.close()
    const db = openDatabase(file)
    try {
      expect(columnNames(db, 'muse_messages')).toContain('seconds')
    } finally {
      db.close()
      rmSync(join(file, '..'), { recursive: true, force: true })
    }
  })

  it('is idempotent: re-running does not error and keeps the version', () => {
    const db = openDatabase(':memory:')
    try {
      const before = userVersion(db)
      expect(before).toBe(MIGRATIONS.length)
      expect(() => migrate(db)).not.toThrow()
      expect(userVersion(db)).toBe(before)
    } finally {
      db.close()
    }
  })

  it('exposes a non-empty MIGRATIONS array', () => {
    expect(MIGRATIONS.length).toBeGreaterThan(0)
  })
})

describe('migration 2', () => {
  it('turns on the per-account MCP switch for existing accounts', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      db.exec(MIGRATIONS[0]!)
      db.exec(
        "INSERT INTO account_types (name, home_url, updated_at) VALUES ('T', 'https://x/', 'now')",
      )
      db.exec("INSERT INTO accounts (type_id, uid, label, updated_at) VALUES (1, 'u', 'A', 'now')")
      db.exec('PRAGMA user_version = 1')
      migrate(db)
      expect(Number(db.prepare('SELECT mcp_enabled FROM accounts').get()?.mcp_enabled)).toBe(1)
      expect(Number(db.prepare('SELECT mcp_enabled FROM account_types').get()?.mcp_enabled)).toBe(1)
    } finally {
      db.close()
    }
  })

  it('never reuses an account ID, even after the newest account is hard-deleted', () => {
    const db = openDatabase(':memory:')
    try {
      db.exec(
        "INSERT INTO account_types (name, home_url, updated_at) VALUES ('T', 'https://x/', 'n')",
      )
      const add = (uid: string): number =>
        Number(
          db.prepare("INSERT INTO accounts (type_id, uid, updated_at) VALUES (1, ?, 'n')").run(uid)
            .lastInsertRowid,
        )
      expect(add('a')).toBe(1)
      const second = add('b')
      db.prepare('DELETE FROM accounts WHERE id = ?').run(second)
      expect(add('c')).toBe(second + 1)
      // Tên hiển thị không bắt buộc: mặc định ''.
      expect(db.prepare('SELECT label FROM accounts WHERE id = 1').get()?.label).toBe('')
    } finally {
      db.close()
    }
  })

  it('keeps existing account IDs and data when moving to never-reused IDs (migration 4)', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 3)) db.exec(m)
      db.exec(
        "INSERT INTO account_types (name, home_url, updated_at) VALUES ('T', 'https://x/', 'n')",
      )
      db.exec(
        "INSERT INTO accounts (id, type_id, uid, label, username, notes, tags, password_enc, updated_at) VALUES (7, 1, 'u7', 'A', 'a@x', 'ghi', '[\"x\"]', 'v1.abc', 'n')",
      )
      db.exec('PRAGMA user_version = 3')
      migrate(db)
      const row = db.prepare('SELECT * FROM accounts').get()!
      expect(row).toMatchObject({
        id: 7,
        uid: 'u7',
        label: 'A',
        username: 'a@x',
        notes: 'ghi',
        tags: '["x"]',
        password_enc: 'v1.abc',
      })
      db.exec('DELETE FROM accounts')
      const next = db
        .prepare("INSERT INTO accounts (type_id, uid, updated_at) VALUES (1, 'n', 'n')")
        .run().lastInsertRowid
      expect(Number(next)).toBe(8)
      expect(indexNames(db, 'accounts')).toEqual(
        expect.arrayContaining(['idx_accounts_type_id', 'idx_accounts_deleted_at']),
      )
    } finally {
      db.close()
    }
  })

  it('overwrites deleted data (secure_delete) so removed secrets do not stay on disk', () => {
    const db = openDatabase(':memory:')
    expect(db.prepare('PRAGMA secure_delete').get()).toEqual({ secure_delete: 1 })
  })
})

describe('migration 5 (built-in types)', () => {
  it('adds Facebook and Muse after existing types, skipping a name already in use', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 4)) db.exec(m)
      db.exec('PRAGMA user_version = 4')
      db.exec(
        "INSERT INTO account_types (name, home_url, sort_order, updated_at) VALUES ('FACEBOOK', 'https://fb/', 1, 'n'), ('Zalo', 'https://z/', 2, 'n')",
      )
      migrate(db)
      const rows = db
        .prepare(
          'SELECT name, sort_order FROM account_types WHERE sort_order <= 3 ORDER BY sort_order, id',
        )
        .all()
        .map((r) => [String(r.name), Number(r.sort_order)])
      expect(rows).toEqual([
        ['FACEBOOK', 1],
        ['Zalo', 2],
        ['Muse', 3],
      ])
    } finally {
      db.close()
    }
  })
})

describe('migration 13 (more built-in types)', () => {
  it('adds Gmail, ChatGPT, Claude, Gemini and YouTube with AI notes, skipping a name in use', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 12)) db.exec(m)
      db.exec('PRAGMA user_version = 12')
      db.exec(
        "INSERT INTO account_types (name, home_url, sort_order, updated_at, ai_notes) VALUES ('CHATGPT', 'https://c/', 9, 'n', 'mine')",
      )
      migrate(db)
      const rows = db
        .prepare(
          "SELECT name, home_url, ai_notes, sort_order FROM account_types WHERE name NOT IN ('Facebook', 'Muse') ORDER BY sort_order, id",
        )
        .all()
      expect(rows.map((r) => [String(r.name), String(r.home_url), Number(r.sort_order)])).toEqual([
        ['CHATGPT', 'https://c/', 9],
        ['Gmail', 'https://mail.google.com/', 10],
        ['Claude', 'https://claude.ai/', 11],
        ['Gemini', 'https://gemini.google.com/', 12],
        ['YouTube', 'https://www.youtube.com/', 13],
      ])
      expect(rows[0]!.ai_notes).toBe('mine')
      for (const r of rows.slice(1)) {
        const notes = String(r.ai_notes)
        expect(notes.startsWith('- ')).toBe(true)
        expect(notes.length).toBeLessThanOrEqual(4000)
      }
    } finally {
      db.close()
    }
  })
})

describe('migration 6 (tab lifecycle)', () => {
  it('adds pin and per-account limits with defaults for existing accounts', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 5)) db.exec(m)
      db.exec('PRAGMA user_version = 5')
      db.exec(
        "INSERT INTO accounts (type_id, uid, label, updated_at) VALUES ((SELECT MIN(id) FROM account_types), 'u1', 'A', 'n')",
      )
      migrate(db)
      expect(db.prepare('SELECT always_on, sleep_after, close_after FROM accounts').get()).toEqual({
        always_on: 0,
        sleep_after: null,
        close_after: null,
      })
    } finally {
      db.close()
    }
  })
})

describe('migration 7 (downloads)', () => {
  it('creates the downloads table with ids that are never reused', () => {
    const db = new DatabaseSync(':memory:')
    try {
      migrate(db)
      const insert = db.prepare(
        "INSERT INTO downloads (file_name, path, state, started_at) VALUES ('a', '/a', 'completed', 'n')",
      )
      insert.run()
      db.exec('DELETE FROM downloads')
      insert.run()
      expect(db.prepare('SELECT id, account_id, dangerous FROM downloads').get()).toEqual({
        id: 2,
        account_id: null,
        dangerous: 0,
      })
    } finally {
      db.close()
    }
  })
})

describe('migration 10 (page control)', () => {
  it('adds page control turned off for existing types (migration 18 turns it on)', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 9)) db.exec(m)
      db.exec('PRAGMA user_version = 9')
      db.exec('UPDATE account_types SET mcp_enabled = 1')
      db.exec(MIGRATIONS[9]!)
      expect(MIGRATIONS.length).toBeGreaterThanOrEqual(10)
      const rows = db
        .prepare("SELECT mcp_page_control FROM account_types WHERE lower(name) <> 'muse'")
        .all()
      expect(rows.length).toBeGreaterThan(0)
      for (const r of rows) expect(r.mcp_page_control).toBe(0)
    } finally {
      db.close()
    }
  })
})

describe('migration 14 (Muse ready for AI)', () => {
  it('turns on AI access and page control for Muse only', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 14)) db.exec(m)
      const rows = db
        .prepare(
          'SELECT name, mcp_enabled, mcp_page_control FROM account_types ORDER BY sort_order',
        )
        .all()
      expect(rows.length).toBe(7)
      for (const r of rows) {
        const on = r.name === 'Muse' ? 1 : 0
        expect(r).toEqual({ name: r.name, mcp_enabled: on, mcp_page_control: on })
      }
    } finally {
      db.close()
    }
  })
})

describe('migration 18 (AI on for every type)', () => {
  it('turns on AI access and page control everywhere, but keeps accounts switched off', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      migrate(db)
      db.exec('UPDATE account_types SET mcp_enabled = 0, mcp_page_control = 0')
      db.exec('PRAGMA user_version = 17')
      db.exec(
        "INSERT INTO accounts (type_id, uid, label, mcp_enabled, updated_at) VALUES (1, 'u', 'A', 0, 'now')",
      )
      migrate(db)
      const types = db.prepare('SELECT mcp_enabled, mcp_page_control FROM account_types').all()
      expect(types.every((t) => t.mcp_enabled === 1 && t.mcp_page_control === 1)).toBe(true)
      expect(db.prepare('SELECT mcp_enabled FROM accounts').get()?.mcp_enabled).toBe(0)
    } finally {
      db.close()
    }
  })
})

describe('migration 16 (refetch favicons)', () => {
  it('clears automatic favicons so they are fetched again, keeping custom icons', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 15)) db.exec(m)
      db.exec('PRAGMA user_version = 15')
      db.exec(
        "UPDATE account_types SET auto_icon = 'data:image/png;base64,AA==', icon = 'lucide:mail'",
      )
      migrate(db)
      const rows = db.prepare('SELECT auto_icon, icon FROM account_types').all()
      for (const r of rows) expect(r).toEqual({ auto_icon: null, icon: 'lucide:mail' })
    } finally {
      db.close()
    }
  })
})

describe('identity cookie (migration 17)', () => {
  it('fills c_user for Facebook only and keeps a value already set', () => {
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('PRAGMA foreign_keys = ON')
      for (const m of MIGRATIONS.slice(0, 16)) db.exec(m)
      db.exec('PRAGMA user_version = 16')
      db.exec(
        "INSERT INTO account_types (name, home_url, sort_order, updated_at) VALUES ('FB 2', 'https://facebook.com/', 99, 'x')",
      )
      migrate(db)
      const rows = db.prepare('SELECT name, identity_cookie FROM account_types').all()
      const byName: Record<string, unknown> = Object.fromEntries(
        rows.map((r) => [String(r.name), r.identity_cookie]),
      )
      expect(byName['Facebook']).toBe('c_user')
      expect(byName['FB 2']).toBe('c_user')
      expect(byName['Muse']).toBe('')
      expect(byName['Gmail']).toBe('')
    } finally {
      db.close()
    }
  })
})

describe('ensureColumns (0.32.0 fix)', () => {
  it('adds mcp_page_control when user_version is already 10 from another branch', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tabby-db-'))
    const file = join(dir, 'data.db')
    try {
      // Giống máy chủ dự án: migration 10 của nhánh khác (bảng muse_usage) đã chạy.
      const old = new DatabaseSync(file)
      old.exec('PRAGMA foreign_keys = ON')
      // Một giao dịch: ghi đĩa sau từng lệnh có lúc quá 5 giây trên Windows của CI.
      old.exec('BEGIN')
      for (const m of MIGRATIONS.slice(0, 9)) old.exec(m)
      old.exec('CREATE TABLE muse_usage (account_id INTEGER PRIMARY KEY)')
      old.exec('PRAGMA user_version = 10')
      old.exec('COMMIT')
      old.close()
      const db = openDatabase(file)
      try {
        expect(columnNames(db, 'account_types')).toContain('mcp_page_control')
        expect(columnNames(db, 'account_types')).toContain('ai_notes')
        expect(userVersion(db)).toBe(MIGRATIONS.length)
        const repo = createRepository(db)
        const types = repo.listAccountTypes()
        expect(types.every((t) => t.mcpPageControl)).toBe(true)
      } finally {
        db.close()
      }
      // Mở lại lần nữa không lỗi.
      openDatabase(file).close()
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

import { nextAnimalName } from './animal-names'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { NotFoundError, type Repository } from '../shared/ipc-contract'
import type {
  Account,
  AccountLifecyclePatch,
  AccountPatch,
  AccountType,
  AccountTypePatch,
  BulkAccountPatch,
  NewAccount,
  NewAccountType,
  Trash,
} from '../shared/types'
import { accountMatches } from '../shared/text'

const ACCOUNT_TYPE_COLUMNS =
  'id, name, home_url, color, icon, auto_icon, icon_bg, sort_order, mcp_enabled, mcp_page_control, ai_notes, identity_cookie, updated_at'
const ACCOUNT_COLUMNS =
  'id, type_id, uid, label, username, notes, tags, password_enc IS NOT NULL AS has_password, totp_enc IS NOT NULL AS has_totp, sort_order, mcp_enabled, always_on, sleep_after, close_after, proxy_id, created_at, edited_at, updated_at'

function parseTags(raw: unknown): string[] {
  try {
    const v: unknown = JSON.parse(typeof raw === 'string' ? raw : '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function mapAccountType(row: Record<string, unknown>): AccountType {
  return {
    id: Number(row.id),
    name: row.name as string,
    homeUrl: row.home_url as string,
    color: (row.color as string | null) ?? null,
    icon: (row.icon as string | null) ?? null,
    autoIcon: (row.auto_icon as string | null) ?? null,
    iconBg: (row.icon_bg as string | null) ?? null,
    sortOrder: Number(row.sort_order),
    mcpEnabled: Number(row.mcp_enabled) === 1,
    mcpPageControl: Number(row.mcp_page_control) === 1,
    aiNotes: typeof row.ai_notes === 'string' ? row.ai_notes : '',
    identityCookie: typeof row.identity_cookie === 'string' ? row.identity_cookie : '',
    updatedAt: row.updated_at as string,
  }
}

function mapAccount(row: Record<string, unknown>): Account {
  return {
    id: Number(row.id),
    typeId: Number(row.type_id),
    uid: row.uid as string,
    nickname: row.label as string,
    username: (row.username as string | null) ?? null,
    notes: (row.notes as string | null) ?? '',
    tags: parseTags(row.tags),
    hasPassword: Number(row.has_password) === 1,
    hasTotp: Number(row.has_totp) === 1,
    sortOrder: Number(row.sort_order),
    mcpEnabled: Number(row.mcp_enabled) === 1,
    alwaysOn: Number(row.always_on) === 1,
    sleepAfterMinutes: row.sleep_after === null ? null : Number(row.sleep_after),
    closeAfterMinutes: row.close_after === null ? null : Number(row.close_after),
    proxyId: row.proxy_id === null || row.proxy_id === undefined ? null : Number(row.proxy_id),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.edited_at as string | null) ?? (row.updated_at as string),
  }
}

export interface RepositoryOptions {
  /** Danh sách tên điền khi để trống tên gợi nhớ (theo ngôn ngữ app); không có thì để trống. */
  nicknames?: () => readonly string[]
}

export function createRepository(db: DatabaseSync, options: RepositoryOptions = {}): Repository {
  /** Tên hệ thống điền tiếp theo: chưa từng điền và không trùng tên đang có (cả trong Thùng rác). */
  function peekNickname(): string {
    if (!options.nicknames) return ''
    const used = db
      .prepare('SELECT name FROM used_nicknames UNION SELECT label AS name FROM accounts')
      .all()
      .map((row) => String(row.name))
    return nextAnimalName(used, options.nicknames())
  }

  function takeNickname(): string {
    const name = peekNickname()
    if (name !== '') db.prepare('INSERT INTO used_nicknames (name) VALUES (?)').run(name)
    return name
  }

  function getAccountTypeById(id: number): AccountType | undefined {
    const row = db.prepare(`SELECT ${ACCOUNT_TYPE_COLUMNS} FROM account_types WHERE id = ?`).get(id)
    return row ? mapAccountType(row) : undefined
  }

  /** Chạy fn trong một transaction. */
  function tx<T>(fn: () => T): T {
    db.exec('BEGIN')
    try {
      const out = fn()
      db.exec('COMMIT')
      return out
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }

  const placeholders = (n: number): string => Array.from({ length: n }, () => '?').join(', ')

  /** Xóa hẳn các dòng tài khoản (đã chắc là trong Thùng rác); trả uid. */
  function hardDeleteAccounts(where: string, ...params: Array<number | string>): string[] {
    const uids = db
      .prepare(`SELECT uid FROM accounts WHERE ${where}`)
      .all(...params)
      .map((r) => String(r.uid))
    db.prepare(`DELETE FROM accounts WHERE ${where}`).run(...params)
    return uids
  }

  function getAccountById(id: number): Account | undefined {
    const row = db.prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = ?`).get(id)
    return row ? mapAccount(row) : undefined
  }

  /** "Sửa lần cuối" chỉ đổi khi thông tin tài khoản đổi thật, không phải lúc sắp xếp hay bật tắt. */
  function touch(ids: number[], now: string): void {
    const set = db.prepare('UPDATE accounts SET edited_at = ? WHERE id = ?')
    for (const id of ids) set.run(now, id)
  }

  function touchIfEdited(before: Account[], now: string): void {
    const info = (a: Account): string =>
      JSON.stringify([a.nickname, a.username, a.notes, a.tags, a.typeId, a.proxyId])
    touch(
      before.filter((a) => info(a) !== info(getAccountById(a.id) ?? a)).map((a) => a.id),
      now,
    )
  }

  return {
    listAccountTypes(): AccountType[] {
      const rows = db
        .prepare(
          `SELECT ${ACCOUNT_TYPE_COLUMNS} FROM account_types WHERE deleted_at IS NULL ORDER BY sort_order, id`,
        )
        .all()
      return rows.map(mapAccountType)
    },

    createAccountType(input: NewAccountType): AccountType {
      const now = new Date().toISOString()
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM account_types')
        .get()
      const sortOrder = Number(maxRow?.max_order ?? 0) + 1

      const result = db
        .prepare(
          // Loại mới bật sẵn cho AI (chủ dự án, 2026-12-24).
          `INSERT INTO account_types (name, home_url, color, identity_cookie, sort_order, updated_at,
             mcp_enabled, mcp_page_control) VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
        )
        .run(
          input.name,
          input.homeUrl,
          input.color ?? null,
          input.identityCookie ?? '',
          sortOrder,
          now,
        )

      return getAccountTypeById(Number(result.lastInsertRowid))!
    },

    updateAccountType(id: number, patch: AccountTypePatch): AccountType {
      const now = new Date().toISOString()
      const columnByKey: ReadonlyArray<{
        key: keyof AccountTypePatch
        column: string
      }> = [
        { key: 'name', column: 'name' },
        { key: 'homeUrl', column: 'home_url' },
        { key: 'color', column: 'color' },
        { key: 'identityCookie', column: 'identity_cookie' },
      ]

      const setParts: string[] = []
      const values: Array<string | null> = []
      for (const { key, column } of columnByKey) {
        if (key in patch) {
          setParts.push(`${column} = ?`)
          values.push(patch[key] ?? null)
        }
      }
      setParts.push('updated_at = ?')
      values.push(now)

      const result = db
        .prepare(
          `UPDATE account_types SET ${setParts.join(', ')} WHERE id = ? AND deleted_at IS NULL`,
        )
        .run(...values, id)

      if (result.changes === 0) throw new NotFoundError()

      return getAccountTypeById(id)!
    },

    /** Icon riêng (`lucide:<tên>` hoặc PNG data URL); null = quay lại icon tự động. Đã kiểm tra ở IPC. */
    setAccountTypeIcon(id: number, icon: string | null): AccountType {
      const result = db
        .prepare(
          'UPDATE account_types SET icon = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(icon, new Date().toISOString(), id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountTypeById(id)!
    },

    /** Màu nền ô icon (`#rrggbb`) hoặc null. Đã kiểm tra ở IPC. */
    setAccountTypeIconBg(id: number, color: string | null): AccountType {
      const result = db
        .prepare(
          'UPDATE account_types SET icon_bg = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(color, new Date().toISOString(), id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountTypeById(id)!
    },

    /** Favicon tự lấy (PNG data URL) hoặc null. Không đổi updated_at (không phải người dùng sửa). */
    setAccountTypeAutoIcon(id: number, icon: string | null): void {
      db.prepare('UPDATE account_types SET auto_icon = ? WHERE id = ?').run(icon, id)
    },

    removeAccountType(id: number): void {
      const now = new Date().toISOString()
      db.exec('BEGIN')
      try {
        const typeResult = db
          .prepare(
            'UPDATE account_types SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
          )
          .run(now, now, id)

        if (typeResult.changes === 0) throw new NotFoundError()

        db.prepare(
          'UPDATE accounts SET deleted_at = ?, updated_at = ? WHERE type_id = ? AND deleted_at IS NULL',
        ).run(now, now, id)

        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    },

    listAccounts(typeId?: number): Account[] {
      const sql =
        typeId === undefined
          ? `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE deleted_at IS NULL ORDER BY sort_order, id`
          : `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE deleted_at IS NULL AND type_id = ? ORDER BY sort_order, id`
      const rows = typeId === undefined ? db.prepare(sql).all() : db.prepare(sql).all(typeId)
      return rows.map(mapAccount)
    },

    searchAccounts(query: string): Account[] {
      const q = query.trim()
      if (q === '') return []

      const rows = db
        .prepare(
          `SELECT ${ACCOUNT_COLUMNS.split(', ')
            .map((c) => `a.${c}`)
            .join(', ')}
           FROM accounts a
           JOIN account_types t ON t.id = a.type_id
           WHERE a.deleted_at IS NULL AND t.deleted_at IS NULL`,
        )
        .all()

      return rows.map(mapAccount).filter((account) => accountMatches(account, q))
    },

    createAccount(input: NewAccount): Account {
      const typeExists = db
        .prepare('SELECT 1 FROM account_types WHERE id = ? AND deleted_at IS NULL')
        .get(input.typeId)
      if (!typeExists) throw new NotFoundError()

      const now = new Date().toISOString()
      const uid = randomUUID()
      const maxRow = db
        .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM accounts WHERE type_id = ?')
        .get(input.typeId)
      const sortOrder = Number(maxRow?.max_order ?? 0) + 1

      const result = db
        .prepare(
          'INSERT INTO accounts (label, username, notes, tags, type_id, uid, sort_order, mcp_enabled, created_at, edited_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
        )
        .run(
          input.nickname || takeNickname(),
          input.username ?? null,
          input.notes ?? '',
          JSON.stringify(input.tags ?? []),
          input.typeId,
          uid,
          sortOrder,
          now,
          now,
          now,
        )

      return getAccountById(Number(result.lastInsertRowid))!
    },

    updateAccount(id: number, patch: AccountPatch): Account {
      const now = new Date().toISOString()
      const columnByKey: ReadonlyArray<{
        key: keyof AccountPatch
        column: string
      }> = [
        { key: 'nickname', column: 'label' },
        { key: 'username', column: 'username' },
        { key: 'notes', column: 'notes' },
        { key: 'tags', column: 'tags' },
      ]

      const setParts: string[] = []
      const values: Array<string | null> = []
      for (const { key, column } of columnByKey) {
        if (key in patch) {
          setParts.push(`${column} = ?`)
          const value = key === 'nickname' ? patch.nickname || takeNickname() : patch[key]
          values.push(Array.isArray(value) ? JSON.stringify(value) : (value ?? null))
        }
      }
      setParts.push('updated_at = ?')
      values.push(now)
      const before = getAccountById(id)

      const result = db
        .prepare(`UPDATE accounts SET ${setParts.join(', ')} WHERE id = ? AND deleted_at IS NULL`)
        .run(...values, id)

      if (result.changes === 0) throw new NotFoundError()
      if (before) touchIfEdited([before], now)

      return getAccountById(id)!
    },

    touchAccounts(ids: number[]): void {
      touch(ids, new Date().toISOString())
    },

    suggestNickname: peekNickname,

    fillNicknames(): number {
      if (!options.nicknames) return 0
      const blank = db.prepare("SELECT id FROM accounts WHERE label = '' ORDER BY id").all()
      if (blank.length === 0) return 0
      return tx(() => {
        // Không đổi updated_at: không phải người dùng sửa.
        const set = db.prepare('UPDATE accounts SET label = ? WHERE id = ?')
        for (const row of blank) set.run(takeNickname(), Number(row.id))
        return blank.length
      })
    },

    setAccountTypeMcp(id: number, enabled: boolean): AccountType {
      const result = db
        .prepare(
          'UPDATE account_types SET mcp_enabled = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(enabled ? 1 : 0, new Date().toISOString(), id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountTypeById(id)!
    },

    setAccountTypePageControl(id: number, enabled: boolean): AccountType {
      const result = db
        .prepare(
          'UPDATE account_types SET mcp_page_control = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(enabled ? 1 : 0, new Date().toISOString(), id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountTypeById(id)!
    },

    setAccountTypeAiNotes(id: number, notes: string): AccountType {
      const result = db
        .prepare(
          'UPDATE account_types SET ai_notes = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(notes, new Date().toISOString(), id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountTypeById(id)!
    },

    setAccountMcp(id: number, enabled: boolean): Account {
      const result = db
        .prepare(
          'UPDATE accounts SET mcp_enabled = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(enabled ? 1 : 0, new Date().toISOString(), id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountById(id)!
    },

    updateAccounts(ids: number[], patch: BulkAccountPatch): Account[] {
      const live = db.prepare(
        `SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = ? AND deleted_at IS NULL`,
      )
      const targets = ids.flatMap((id) => {
        const row = live.get(id)
        return row ? [mapAccount(row)] : []
      })
      if (targets.length === 0) {
        if (patch.typeId !== undefined && !getAccountTypeById(patch.typeId))
          throw new NotFoundError()
        return []
      }
      if (
        patch.proxyId !== undefined &&
        patch.proxyId !== null &&
        !db.prepare('SELECT id FROM proxies WHERE id = ?').get(patch.proxyId)
      )
        throw new NotFoundError(`proxy ${patch.proxyId} not found`)
      const now = new Date().toISOString()
      db.exec('BEGIN')
      try {
        let nextOrder = 0
        if (patch.typeId !== undefined) {
          const type = db
            .prepare('SELECT id FROM account_types WHERE id = ? AND deleted_at IS NULL')
            .get(patch.typeId)
          if (!type) throw new NotFoundError()
          const row = db
            .prepare(
              'SELECT COALESCE(MAX(sort_order), 0) AS m FROM accounts WHERE type_id = ? AND deleted_at IS NULL',
            )
            .get(patch.typeId)
          nextOrder = Number(row?.m ?? 0)
        }
        for (const account of targets) {
          const sets: string[] = []
          const params: Array<number | string | null> = []
          if (patch.addTags !== undefined || patch.removeTags !== undefined) {
            const remove = new Set((patch.removeTags ?? []).map((t) => t.toLowerCase()))
            const tags = account.tags.filter((t) => !remove.has(t.toLowerCase()))
            for (const tag of patch.addTags ?? []) {
              if (!tags.some((t) => t.toLowerCase() === tag.toLowerCase())) tags.push(tag)
            }
            sets.push('tags = ?')
            params.push(JSON.stringify(tags))
          }
          if (patch.notes !== undefined) {
            sets.push('notes = ?')
            params.push(patch.notes)
          }
          if (patch.alwaysOn !== undefined) {
            sets.push('always_on = ?')
            params.push(patch.alwaysOn ? 1 : 0)
          }
          if (patch.idle !== undefined) {
            sets.push('sleep_after = ?', 'close_after = ?')
            params.push(
              patch.idle?.sleepAfterMinutes ?? null,
              patch.idle?.closeAfterMinutes ?? null,
            )
          }
          if (patch.proxyId !== undefined) {
            sets.push('proxy_id = ?')
            params.push(patch.proxyId)
          }
          if (patch.typeId !== undefined && patch.typeId !== account.typeId) {
            nextOrder += 1
            sets.push('type_id = ?', 'sort_order = ?')
            params.push(patch.typeId, nextOrder)
          }
          sets.push('updated_at = ?')
          params.push(now)
          db.prepare(`UPDATE accounts SET ${sets.join(', ')} WHERE id = ?`).run(
            ...params,
            account.id,
          )
        }
        touchIfEdited(targets, now)
        db.exec('COMMIT')
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
      return targets.map((a) => getAccountById(a.id)!)
    },

    setAccountLifecycle(id: number, patch: AccountLifecyclePatch): Account {
      const sets: string[] = []
      const params: Array<number | string | null> = []
      if (patch.alwaysOn !== undefined) {
        sets.push('always_on = ?')
        params.push(patch.alwaysOn ? 1 : 0)
      }
      if (patch.sleepAfterMinutes !== undefined) {
        sets.push('sleep_after = ?')
        params.push(patch.sleepAfterMinutes)
      }
      if (patch.closeAfterMinutes !== undefined) {
        sets.push('close_after = ?')
        params.push(patch.closeAfterMinutes)
      }
      sets.push('updated_at = ?')
      params.push(new Date().toISOString())
      const result = db
        .prepare(`UPDATE accounts SET ${sets.join(', ')} WHERE id = ? AND deleted_at IS NULL`)
        .run(...params, id)
      if (result.changes === 0) throw new NotFoundError()
      return getAccountById(id)!
    },

    removeAccount(id: number): void {
      const now = new Date().toISOString()
      const result = db
        .prepare(
          'UPDATE accounts SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL',
        )
        .run(now, now, id)

      if (result.changes === 0) throw new NotFoundError()
    },

    removeAccounts(ids: number[]): number {
      const now = new Date().toISOString()
      return Number(
        db
          .prepare(
            `UPDATE accounts SET deleted_at = ?, updated_at = ? WHERE deleted_at IS NULL AND id IN (${placeholders(ids.length)})`,
          )
          .run(now, now, ...ids).changes,
      )
    },

    listTrash(): Trash {
      const types = db
        .prepare(
          `SELECT ${ACCOUNT_TYPE_COLUMNS}, deleted_at,
             (SELECT COUNT(*) FROM accounts a WHERE a.type_id = t.id) AS account_count
           FROM account_types t WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC, id DESC`,
        )
        .all()
        .map((row) => ({
          ...mapAccountType(row),
          deletedAt: row.deleted_at as string,
          accountCount: Number(row.account_count),
        }))
      const accounts = db
        .prepare(
          `SELECT ${ACCOUNT_COLUMNS.split(', ')
            .map((c) => (c.includes(' ') ? c.replace(/^(\w+)/, 'a.$1') : `a.${c}`))
            .join(
              ', ',
            )}, a.deleted_at, t.name AS type_name, t.deleted_at IS NOT NULL AS type_deleted
           FROM accounts a JOIN account_types t ON t.id = a.type_id
           WHERE a.deleted_at IS NOT NULL ORDER BY a.deleted_at DESC, a.id DESC`,
        )
        .all()
        .map((row) => ({
          ...mapAccount(row),
          deletedAt: row.deleted_at as string,
          typeName: row.type_name as string,
          typeDeleted: Number(row.type_deleted) === 1,
        }))
      return { types, accounts }
    },

    restoreAccounts(ids: number[]): number {
      const now = new Date().toISOString()
      return tx(() => {
        const list = placeholders(ids.length)
        db.prepare(
          `UPDATE account_types SET deleted_at = NULL, updated_at = ? WHERE deleted_at IS NOT NULL
             AND id IN (SELECT type_id FROM accounts WHERE deleted_at IS NOT NULL AND id IN (${list}))`,
        ).run(now, ...ids)
        return Number(
          db
            .prepare(
              `UPDATE accounts SET deleted_at = NULL, updated_at = ? WHERE deleted_at IS NOT NULL AND id IN (${list})`,
            )
            .run(now, ...ids).changes,
        )
      })
    },

    restoreAccountType(id: number): void {
      const now = new Date().toISOString()
      tx(() => {
        const row = db
          .prepare('SELECT deleted_at FROM account_types WHERE id = ? AND deleted_at IS NOT NULL')
          .get(id)
        if (!row) throw new NotFoundError()
        db.prepare('UPDATE account_types SET deleted_at = NULL, updated_at = ? WHERE id = ?').run(
          now,
          id,
        )
        // Chỉ khôi phục tài khoản bị xóa cùng lúc với loại (tài khoản xóa riêng trước đó vẫn ở Thùng rác).
        db.prepare(
          'UPDATE accounts SET deleted_at = NULL, updated_at = ? WHERE type_id = ? AND deleted_at = ?',
        ).run(now, id, row.deleted_at as string)
      })
    },

    purgeAccounts(ids: number[]): string[] {
      return tx(() =>
        hardDeleteAccounts(
          `deleted_at IS NOT NULL AND id IN (${placeholders(ids.length)})`,
          ...ids,
        ),
      )
    },

    purgeAccountType(id: number): string[] {
      return tx(() => {
        const row = db
          .prepare('SELECT 1 FROM account_types WHERE id = ? AND deleted_at IS NOT NULL')
          .get(id)
        if (!row) throw new NotFoundError()
        // Loại đã xóa thì mọi tài khoản của nó cũng đã xóa (khôi phục tài khoản kéo theo khôi phục loại).
        const uids = hardDeleteAccounts('type_id = ?', id)
        db.prepare('DELETE FROM account_types WHERE id = ?').run(id)
        return uids
      })
    },

    emptyTrash(): string[] {
      return tx(() => {
        const uids = hardDeleteAccounts(
          'deleted_at IS NOT NULL OR type_id IN (SELECT id FROM account_types WHERE deleted_at IS NOT NULL)',
        )
        db.prepare('DELETE FROM account_types WHERE deleted_at IS NOT NULL').run()
        return uids
      })
    },

    reorderAccounts(typeId: number, ids: number[]): void {
      tx(() => {
        const current = db
          .prepare('SELECT id FROM accounts WHERE type_id = ? AND deleted_at IS NULL')
          .all(typeId)
          .map((r) => Number(r.id))
        const given = new Set(ids)
        if (current.length !== ids.length || current.some((id) => !given.has(id)))
          throw new NotFoundError('ids must be exactly the accounts of the type')
        const now = new Date().toISOString()
        const update = db.prepare('UPDATE accounts SET sort_order = ?, updated_at = ? WHERE id = ?')
        ids.forEach((id, i) => update.run(i + 1, now, id))
      })
    },

    reorderAccountTypes(ids: number[]): void {
      tx(() => {
        const current = db
          .prepare('SELECT id FROM account_types WHERE deleted_at IS NULL')
          .all()
          .map((r) => Number(r.id))
        const given = new Set(ids)
        if (current.length !== ids.length || current.some((id) => !given.has(id)))
          throw new NotFoundError('ids must be exactly the account types')
        const now = new Date().toISOString()
        const update = db.prepare(
          'UPDATE account_types SET sort_order = ?, updated_at = ? WHERE id = ?',
        )
        ids.forEach((id, i) => update.run(i + 1, now, id))
      })
    },
  }
}

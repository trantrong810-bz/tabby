import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Trash } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { accountMatches, normalizeText } from '../../../shared/text'
import { ConfirmDialog } from './ConfirmDialog'
import { CloseIcon } from './icons'
import { SortableTh, useTableSort } from './SortableTh'

export interface TrashDialogProps {
  onClose: () => void
  /** Đã khôi phục hoặc xóa vĩnh viễn: tải lại danh sách ở thanh bên. */
  onChanged: () => void
}

type Item =
  | { key: string; kind: 'type'; id: number; name: string; detail: string; deletedAt: string }
  | { key: string; kind: 'account'; id: number; name: string; detail: string; deletedAt: string }

type Confirm = 'purge' | 'empty' | null

type TrashSortKey = 'name' | 'kind' | 'deletedAt'
const trashSortValue = (item: Item & { kindLabel: string }, key: TrashSortKey): string =>
  key === 'kind' ? item.kindLabel : item[key]

/**
 * Hộp Thùng rác (modal như hộp Cài đặt): loại và tài khoản đã xóa, mới xóa trước.
 * Lọc theo tên/ghi chú/nhãn, chọn nhiều (ô tick, Shift+bấm, "Chọn tất cả" chọn hết kết quả lọc),
 * Khôi phục, Xóa vĩnh viễn (có xác nhận, xóa cả dữ liệu đăng nhập của trang), Dọn sạch.
 */
export function TrashDialog({ onClose, onChanged }: TrashDialogProps) {
  const { t, i18n } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const [trash, setTrash] = useState<Trash | null>(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const anchorRef = useRef<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const load = useCallback(async (): Promise<void> => {
    try {
      setTrash(await window.api.listTrash())
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const fetchTrash = (): void => {
      window.api.listTrash().then(
        (next) => {
          if (cancelled) return
          setTrash(next)
          setFailed(false)
        },
        () => {
          if (!cancelled) setFailed(true)
        },
      )
    }
    fetchTrash()
    const unsubscribe = window.api.onDataChanged(fetchTrash)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const dateFormat = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short', timeStyle: 'short' }),
    [i18n.language],
  )

  const filtered = useMemo<(Item & { kindLabel: string })[]>(() => {
    if (!trash) return []
    const q = filter.trim()
    const fold = normalizeText(q)
    const result: (Item & { kindLabel: string })[] = []
    for (const type of trash.types) {
      if (q !== '' && !normalizeText(type.name).includes(fold)) continue
      result.push({
        key: `t${type.id}`,
        kind: 'type',
        id: type.id,
        name: type.name,
        detail: t('trash.typeDetail', { count: type.accountCount }),
        kindLabel: t('trash.kindType', {
          detail: t('trash.typeDetail', { count: type.accountCount }),
        }),
        deletedAt: type.deletedAt,
      })
    }
    for (const account of trash.accounts) {
      if (q !== '' && !accountMatches(account, q)) continue
      const detail = account.typeDeleted
        ? t('trash.typeAlsoDeleted', { name: account.typeName })
        : account.typeName
      result.push({
        key: `a${account.id}`,
        kind: 'account',
        id: account.id,
        name: accountDisplayName(account),
        detail,
        kindLabel: detail,
        deletedAt: account.deletedAt,
      })
    }
    return result
  }, [trash, filter, t])
  const {
    sort,
    toggle: toggleSort,
    sorted: items,
  } = useTableSort(filtered, trashSortValue, i18n.language)

  const visibleSelected = items.filter((item) => selected.has(item.key))
  const allSelected = items.length > 0 && visibleSelected.length === items.length

  const toggle = (item: Item, event?: MouseEvent): void => {
    const anchor = event?.shiftKey ? anchorRef.current : null
    setSelected((prev) => {
      const next = new Set(prev)
      if (anchor !== null) {
        const keys = items.map((i) => i.key)
        const from = keys.indexOf(anchor)
        const to = keys.indexOf(item.key)
        if (from >= 0 && to >= 0) {
          for (const key of keys.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(key)
          return next
        }
      }
      if (next.has(item.key)) next.delete(item.key)
      else next.add(item.key)
      return next
    })
    anchorRef.current = item.key
  }

  const run = async (action: (chosen: Item[]) => Promise<void>): Promise<void> => {
    setBusy(true)
    try {
      await action(visibleSelected)
      setSelected(new Set())
      await load()
      onChanged()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const restore = (): Promise<void> =>
    run(async (chosen) => {
      for (const item of chosen)
        if (item.kind === 'type') await window.api.restoreAccountType(item.id)
      const ids = chosen.filter((i) => i.kind === 'account').map((i) => i.id)
      if (ids.length > 0) await window.api.restoreAccounts(ids)
    })

  const purge = (): Promise<void> =>
    run(async (chosen) => {
      for (const item of chosen)
        if (item.kind === 'type') await window.api.purgeAccountType(item.id)
      const ids = chosen.filter((i) => i.kind === 'account').map((i) => i.id)
      if (ids.length > 0) await window.api.purgeAccounts(ids)
    })

  const empty = (): Promise<void> =>
    run(async () => {
      await window.api.emptyTrash()
    })

  /** Số tài khoản sẽ bị xóa vĩnh viễn (dòng loại tính mọi tài khoản của loại). */
  const purgeIds = new Set<number>()
  for (const item of visibleSelected) {
    if (item.kind === 'account') purgeIds.add(item.id)
    else
      for (const account of trash?.accounts ?? [])
        if (account.typeId === item.id) purgeIds.add(account.id)
  }
  const purgeCount = purgeIds.size
  const totalCount = trash?.accounts.length ?? 0
  const isEmpty = trash !== null && trash.types.length === 0 && trash.accounts.length === 0

  return (
    <dialog
      ref={ref}
      className={`settings-dialog trash-dialog${isEmpty ? ' is-empty' : ''}`}
      aria-labelledby="trash-title"
      onCancel={(event) => {
        event.preventDefault()
        if (confirm === null) onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="settings-header">
        <h1 id="trash-title" className="settings-title">
          {t('trash.title')}
        </h1>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label={t('trash.close')}
          title={t('trash.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <div className="trash-body">
        {isEmpty ? (
          <div className="empty-state trash-empty">
            <p className="empty-state-title">{t('trash.emptyTitle')}</p>
            <p>{t('trash.emptyHint')}</p>
          </div>
        ) : (
          <>
            <div className="trash-toolbar">
              <input
                type="search"
                className="input"
                aria-label={t('trash.filter')}
                placeholder={t('trash.filter')}
                spellCheck={false}
                autoComplete="off"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy || totalCount + (trash?.types.length ?? 0) === 0}
                onClick={() => setConfirm('empty')}
              >
                {t('trash.emptyAll')}
              </button>
            </div>
            {failed && (
              <p className="notice notice-error" role="alert">
                {t('form.errorGeneric')}
              </p>
            )}
            <div className="trash-list">
              <table className="table">
                <thead>
                  <tr>
                    <th className="col-check">
                      <input
                        type="checkbox"
                        aria-label={t('trash.selectAll', { count: items.length })}
                        title={t('trash.selectAll', { count: items.length })}
                        checked={allSelected}
                        disabled={items.length === 0}
                        onChange={() =>
                          setSelected(allSelected ? new Set() : new Set(items.map((i) => i.key)))
                        }
                      />
                    </th>
                    <SortableTh sortKey="name" sort={sort} onSort={toggleSort}>
                      {t('trash.colName')}
                    </SortableTh>
                    <SortableTh sortKey="kind" sort={sort} onSort={toggleSort}>
                      {t('trash.colKind')}
                    </SortableTh>
                    <SortableTh sortKey="deletedAt" sort={sort} onSort={toggleSort}>
                      {t('trash.colDeleted')}
                    </SortableTh>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const checked = selected.has(item.key)
                    return (
                      <tr
                        key={item.key}
                        aria-selected={checked}
                        onClick={(event) => {
                          if ((event.target as HTMLElement).tagName !== 'INPUT') toggle(item, event)
                        }}
                      >
                        <td className="col-check">
                          <input
                            type="checkbox"
                            aria-label={t('trash.selectItem', { name: item.name })}
                            checked={checked}
                            onClick={(event) => {
                              event.preventDefault()
                              toggle(item, event)
                            }}
                            onChange={() => undefined}
                          />
                        </td>
                        <td className="trash-name" title={item.name}>
                          {item.name}
                        </td>
                        <td className="trash-kind">{item.kindLabel}</td>
                        <td className="trash-kind">
                          {dateFormat.format(new Date(item.deletedAt))}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {items.length === 0 && trash !== null && (
                <p className="palette-empty" role="status">
                  {t('palette.empty')}
                </p>
              )}
            </div>
            <div className="trash-footer">
              <span className="trash-footer-count" role="status">
                {t('trash.selected', { count: visibleSelected.length })}
              </span>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy || visibleSelected.length === 0}
                onClick={() => setConfirm('purge')}
              >
                {t('trash.purge')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                aria-busy={busy || undefined}
                disabled={busy || visibleSelected.length === 0}
                onClick={() => void restore()}
              >
                {t('trash.restore')}
              </button>
            </div>
          </>
        )}
      </div>
      {confirm !== null && (
        <ConfirmDialog
          title={t('trash.purgeTitle')}
          message={
            confirm === 'empty'
              ? t(totalCount === 1 ? 'trash.emptyConfirm_one' : 'trash.emptyConfirm', {
                  count: totalCount,
                })
              : // Tiếng Việt không chia số nhiều nên i18next không tự chọn câu cho 1 tài khoản.
                t(purgeCount === 1 ? 'trash.purgeConfirm_one' : 'trash.purgeConfirm', {
                  count: purgeCount,
                })
          }
          confirmLabel={t('trash.purge')}
          onConfirm={async () => {
            const which = confirm
            setConfirm(null)
            await (which === 'empty' ? empty() : purge())
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </dialog>
  )
}

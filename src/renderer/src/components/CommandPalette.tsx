import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { useCoversPage } from '../hooks/usePageCovers'
import { SearchIcon } from './icons'
import { TypeIcon } from './TypeIcon'
import { TypeName } from './TypeName'

export interface PaletteCommand {
  id: string
  label: string
  run: () => void
}

export interface CommandPaletteProps {
  types: AccountType[]
  accounts: Account[]
  /** Id tài khoản đang có tab, theo thứ tự mở. */
  openAccountIds: number[]
  commands: PaletteCommand[]
  onOpenAccount: (account: Account) => void
  /** "Chọn tất cả kết quả": mở Quản lý tài khoản với chữ đang tìm và chọn mọi tài khoản tìm được. */
  onSelectResults?: (query: string, accounts: Account[]) => void
  onClose: () => void
}

type Item =
  | { kind: 'account'; key: string; account: Account; group: 'open' | 'accounts' }
  | { kind: 'command'; key: string; command: PaletteCommand }
  | { kind: 'selectAll'; key: string; query: string; accounts: Account[] }

/** Bỏ dấu và chữ hoa để "bao mat" khớp "Bảo mật". */
function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

const SEARCH_DELAY_MS = 150
const MAX_ACCOUNTS = 20

/**
 * Bảng tìm nhanh Ctrl+K (DESIGN.md › Components): `<dialog class="palette theme-sidebar">`.
 * Ô tìm là combobox điều khiển listbox kết quả. Chưa gõ: tab đang mở + mọi lệnh. Có chữ: tài khoản
 * (window.api.searchAccounts, tìm theo ID, tên, tên đăng nhập, ghi chú, nhãn), dòng "Chọn tất cả N kết quả"
 * khi có từ 2 kết quả, rồi lệnh khớp chữ. ↑↓ chọn, Enter chạy, Esc đóng.
 */
export function CommandPalette({
  types,
  accounts,
  openAccountIds,
  commands,
  onOpenAccount,
  onSelectResults,
  onClose,
}: CommandPaletteProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  useCoversPage(true)
  const inputRef = useRef<HTMLInputElement>(null)
  const listId = useId()
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ query: string; accounts: Account[] } | null>(null)
  // null = mục mặc định (tài khoản đầu tiên, bỏ qua dòng "Chọn tất cả").
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    inputRef.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const trimmed = query.trim()

  useEffect(() => {
    if (trimmed === '') return
    let cancelled = false
    const timer = setTimeout(() => {
      void window.api.searchAccounts(trimmed).then(
        (results) => {
          if (!cancelled) setFound({ query: trimmed, accounts: results })
        },
        () => {
          if (!cancelled) setFound({ query: trimmed, accounts: [] })
        },
      )
    }, SEARCH_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmed])

  const searching = trimmed !== '' && found?.query !== trimmed

  const items = useMemo<Item[]>(() => {
    const result: Item[] = []
    if (trimmed === '') {
      for (const id of openAccountIds) {
        const account = accounts.find((a) => a.id === id)
        if (account) result.push({ kind: 'account', key: `a${id}`, account, group: 'open' })
      }
      for (const command of commands)
        result.push({ kind: 'command', key: `c${command.id}`, command })
      return result
    }
    if (found?.query === trimmed) {
      if (onSelectResults && found.accounts.length > 1)
        result.push({
          kind: 'selectAll',
          key: 'select-all',
          query: trimmed,
          accounts: found.accounts,
        })
      for (const account of found.accounts.slice(0, MAX_ACCOUNTS))
        result.push({ kind: 'account', key: `a${account.id}`, account, group: 'accounts' })
    }
    const needle = fold(trimmed)
    for (const command of commands) {
      if (fold(command.label).includes(needle))
        result.push({ kind: 'command', key: `c${command.id}`, command })
    }
    return result
  }, [trimmed, found, openAccountIds, accounts, commands, onSelectResults])

  const defaultIndex = items[0]?.kind === 'selectAll' && items.length > 1 ? 1 : 0
  const safeIndex =
    items.length === 0 ? -1 : Math.min(activeIndex ?? defaultIndex, items.length - 1)

  const run = (item: Item): void => {
    onClose()
    if (item.kind === 'account') onOpenAccount(item.account)
    else if (item.kind === 'selectAll') onSelectResults?.(item.query, item.accounts)
    else item.command.run()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (items.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((safeIndex + 1) % items.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((safeIndex - 1 + items.length) % items.length)
    } else if (event.key === 'Enter' && safeIndex >= 0) {
      event.preventDefault()
      run(items[safeIndex]!)
    }
  }

  const typeOf = (account: Account): AccountType | null =>
    types.find((type) => type.id === account.typeId) ?? null
  const openSet = new Set(openAccountIds)

  const headingFor = (item: Item): string =>
    item.kind === 'command'
      ? t('palette.commands')
      : item.kind === 'selectAll' || item.group === 'accounts'
        ? t('palette.accounts')
        : t('palette.openTabs')

  const optionId = (index: number): string => `${listId}-${index}`

  return (
    <dialog
      ref={ref}
      className="palette theme-sidebar"
      aria-label={t('palette.label')}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        // Bấm ra vùng tối bên ngoài bảng thì đóng.
        if (event.target === ref.current) onClose()
      }}
    >
      <div className="palette-search">
        <SearchIcon />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={t('palette.input')}
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={safeIndex >= 0 ? optionId(safeIndex) : undefined}
          placeholder={t('palette.open')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActiveIndex(null)
          }}
          onKeyDown={onKeyDown}
        />
        <kbd className="kbd">Esc</kbd>
      </div>
      <ul className="palette-results" id={listId} role="listbox" aria-label={t('palette.results')}>
        {items.map((item, index) => {
          const showHeading = index === 0 || headingFor(items[index - 1]!) !== headingFor(item)
          const selected = index === safeIndex
          return (
            <li key={item.key} role="presentation">
              {showHeading && (
                <div className="nav-heading" role="presentation">
                  {headingFor(item)}
                </div>
              )}
              <div
                id={optionId(index)}
                role="option"
                aria-selected={selected}
                className="nav-row"
                onMouseMove={(event) => {
                  // Danh sách đổi dưới con trỏ đứng yên cũng nổ mousemove: chỉ tính khi chuột thật sự đi.
                  if (event.movementX === 0 && event.movementY === 0) return
                  if (!selected) setActiveIndex(index)
                }}
                onClick={() => run(item)}
              >
                {item.kind === 'account' ? (
                  <>
                    <TypeIcon
                      type={typeOf(item.account) ?? { name: '', icon: null, autoIcon: null }}
                    />
                    <span className="nav-row-label">{accountDisplayName(item.account)}</span>
                    <span className="nav-row-meta">
                      <TypeName name={typeOf(item.account)?.name ?? ''} />
                      {openSet.has(item.account.id) && ` · ${t('palette.tabOpen')}`}
                    </span>
                  </>
                ) : item.kind === 'selectAll' ? (
                  <span className="nav-row-label palette-select-all">
                    {t('palette.selectAll', { count: item.accounts.length })}
                  </span>
                ) : (
                  <span className="nav-row-label">{item.command.label}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {items.length === 0 && (
        <p className="palette-empty" role="status">
          {searching ? t('palette.searching') : t('palette.empty')}
        </p>
      )}
      <div className="palette-footer" aria-hidden="true">
        <span>{t('palette.hintMove')}</span>
        <span>{t('palette.hintRun')}</span>
        <span>{t('palette.hintClose')}</span>
      </div>
    </dialog>
  )
}

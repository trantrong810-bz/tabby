import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { cookieExportItems, type OnCookieExport } from '../cookie-export'
import { cookieErrorText, cookieFlags, cookieSortValue, type CookieSortKey } from '../cookie-list'
import type { CookieItem } from '../cookie-source'
import { useColumnWidths } from '../hooks/useColumnWidths'
import { useRowTable } from '../hooks/useRowTable'
import type { RowSelection } from '../row-selection'
import { CheckIcon } from './icons'
import { MenuList, type MenuEntry } from './MenuList'
import { SortableTh, useTableSort } from './SortableTh'

export interface CookieTableProps {
  /** Cookie đang hiện (đã lọc, chưa sắp xếp). */
  items: readonly CookieItem[]
  selection: RowSelection
  onSelection: (next: RowSelection) => void
  /** Không có = chỉ xem: menu không có Sửa, nhấp đúp và Enter không làm gì. */
  onEdit?: (item: CookieItem) => void
  /**
   * `next` là hàng đứng kế các hàng bị xóa, để bàn phím đi tiếp từ đó. Không có = chỉ xem: menu không
   * có Xóa, phím Delete không làm gì.
   */
  onRemove?: (items: CookieItem[], next: number | null) => void
  onCopyValue: (item: CookieItem) => void
  /** Xuất các hàng đang chọn. */
  onExport: OnCookieExport
}

const SORTABLE: readonly CookieSortKey[] = ['name', 'value', 'domain', 'path', 'expires', 'flags']

export function CookieTable({
  items,
  selection,
  onSelection,
  onEdit,
  onRemove,
  onCopyValue,
  onExport,
}: CookieTableProps) {
  const { t, i18n } = useTranslation()
  const lang = i18n.language
  // Cột Cờ sắp theo đúng chữ đang hiện.
  const sortValue = useCallback(
    (cookie: CookieItem, key: CookieSortKey) =>
      key === 'flags' ? cookieFlags(t, cookie) : cookieSortValue(cookie, key),
    [t],
  )
  const { sort, toggle, sorted } = useTableSort<CookieItem, CookieSortKey>(items, sortValue, lang)
  const sizing = useColumnWidths('tabby.cookieColumnWidths.v1', SORTABLE)
  const order = useMemo(() => sorted.map((cookie) => cookie.id), [sorted])
  const byId = useMemo(() => new Map(items.map((cookie) => [cookie.id, cookie])), [items])

  const remove = (gone: CookieItem[]): void => {
    const ids = new Set(gone.map((cookie) => cookie.id))
    const last = order.reduce((at, id, i) => (ids.has(id) ? i : at), -1)
    const left = order.filter((id) => !ids.has(id))
    // Mọi hàng bị xóa nằm từ `last` trở lên, nên hàng kế là hàng còn lại thứ (last + 1 - số bị xóa).
    onRemove?.(gone, left[last + 1 - ids.size] ?? left.at(-1) ?? null)
  }

  const { rowProps, tableProps, menuAt, closeMenu } = useRowTable<never>({
    order,
    selection,
    onSelection,
    editable: [],
    ...(onEdit
      ? {
          onOpen: (id: number) => {
            const cookie = byId.get(id)
            if (cookie) onEdit(cookie)
          },
        }
      : {}),
    onDelete: (ids) => remove(sorted.filter((cookie) => ids.includes(cookie.id))),
  })

  const expiry = (cookie: CookieItem): { text: string; title: string | undefined } => {
    const seconds = cookie.session ? null : (cookie.expirationDate ?? null)
    if (seconds === null) return { text: t('cookies.sessionShort'), title: undefined }
    const date = new Date(seconds * 1000)
    return { text: date.toLocaleDateString(lang), title: date.toLocaleString(lang) }
  }

  const exportMenu = (separate: boolean): MenuEntry[] =>
    cookieExportItems(t, onExport).map((entry, index) =>
      index === 0 && separate ? { ...entry, separator: true } : entry,
    )

  const rowMenu = (): MenuEntry[] => {
    const picked = sorted.filter((cookie) => selection.ids.has(cookie.id))
    const single = picked.length === 1 ? picked[0] : undefined
    if (single) {
      const list: MenuEntry[] = []
      if (onEdit)
        list.push({ label: t('common.edit'), shortcut: 'F2', onSelect: () => onEdit(single) })
      list.push({ label: t('cookies.copyValue'), onSelect: () => onCopyValue(single) })
      list.push(...exportMenu(true))
      if (onRemove)
        list.push({
          label: t('common.delete'),
          danger: true,
          separator: true,
          shortcut: 'Delete',
          onSelect: () => remove([single]),
        })
      return list
    }
    const list = exportMenu(false)
    if (onRemove && picked.length > 1)
      list.push({
        label: t('cookies.deleteCount', { count: picked.length }),
        danger: true,
        separator: true,
        shortcut: 'Delete',
        onSelect: () => remove(picked),
      })
    return list
  }

  return (
    <>
      <div className="cookie-table-wrap">
        <table
          className="table accounts-table cookie-table"
          aria-label={t('cookies.tableLabel')}
          {...tableProps}
        >
          <thead>
            <tr>
              {SORTABLE.map((key) => (
                <SortableTh
                  key={key}
                  sortKey={key}
                  sort={sort}
                  onSort={toggle}
                  sizing={sizing}
                  label={t(`cookies.${key}`)}
                >
                  {t(`cookies.${key}`)}
                </SortableTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((cookie) => {
              const when = expiry(cookie)
              const flags = cookieFlags(t, cookie)
              return (
                <tr key={cookie.id} {...rowProps(cookie.id)}>
                  <td className="cookie-name" style={sizing.style('name')}>
                    {selection.ids.has(cookie.id) && <CheckIcon />}
                    <span className="cookie-name-text">{cookie.name}</span>
                    {cookie.error ? (
                      <span className="cookie-error">{cookieErrorText(t, cookie.error)}</span>
                    ) : null}
                  </td>
                  <td className="cookie-value" style={sizing.style('value')} title={cookie.value}>
                    {cookie.value}
                  </td>
                  <td style={sizing.style('domain')} title={cookie.domain}>
                    {cookie.domain}
                  </td>
                  <td style={sizing.style('path')} title={cookie.path}>
                    {cookie.path}
                  </td>
                  <td style={sizing.style('expires')} title={when.title}>
                    {when.text}
                  </td>
                  <td style={sizing.style('flags')} title={flags}>
                    {flags}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {menuAt !== null && (
        <MenuList className="menu" at={menuAt} items={rowMenu()} onClose={closeMenu} />
      )}
    </>
  )
}

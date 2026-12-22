import { useTranslation } from 'react-i18next'
import type { Point } from '../floating'
import type { ProxyServer } from '../../../shared/types'
import { MenuList, type MenuEntry } from './MenuList'

interface ProxyRowMenuProps {
  at: Point
  /** Các proxy đang chọn (menu tác dụng lên cả nhóm). */
  picked: ProxyServer[]
  checking: ReadonlySet<number>
  onClose: () => void
  onCheck: (ids: number[]) => void
  onShowAccounts: (id: number) => void
  onEdit: (id: number) => void
  onDelete: (ids: number[]) => void
}

/** Menu chuột phải của bảng Quản lý proxy (sửa giao diện đợt 4, mục 19). */
export function ProxyRowMenu({
  at,
  picked,
  checking,
  onClose,
  onCheck,
  onShowAccounts,
  onEdit,
  onDelete,
}: ProxyRowMenuProps) {
  const { t } = useTranslation()
  const ids = picked.map((p) => p.id)
  const single = picked.length === 1 ? picked[0] : undefined
  const n = { count: ids.length }
  const items: MenuEntry[] = [
    {
      label: single ? t('proxies.check') : t('proxies.menu.check', n),
      onSelect: () => onCheck(ids),
      disabled: ids.every((id) => checking.has(id)),
    },
  ]
  if (single && single.accountCount > 0)
    items.push({ label: t('proxies.menu.accounts'), onSelect: () => onShowAccounts(single.id) })
  if (single) items.push({ label: t('common.edit'), onSelect: () => onEdit(single.id) })
  items.push({
    label: single ? t('common.delete') : t('proxies.menu.delete', n),
    onSelect: () => onDelete(ids),
    danger: true,
  })
  return <MenuList className="menu" at={at} onClose={onClose} items={items} />
}

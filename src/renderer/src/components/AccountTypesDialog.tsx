import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType } from '../../../shared/types'
import type { Point } from '../floating'
import { Dialog } from './Dialog'
import { MenuList, type MenuEntry } from './MenuList'
import { MoreIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface AccountTypesDialogProps {
  types: AccountType[]
  /** Số tài khoản của loại (không tính Thùng rác). */
  countFor: (typeId: number) => number
  onAdd: () => void
  onEdit: (type: AccountType) => void
  onDelete: (type: AccountType) => void
  /** Thứ tự mới của mọi loại. */
  onReorder: (ids: number[]) => void
  onClose: () => void
  /** Thanh "Hoàn tác" sau khi xóa loại: nằm trong hộp vì nền mờ che thanh bên. */
  undo?: ReactNode
}

interface OpenMenu {
  id: number
  /** Điểm bấm chuột phải; `null` khi mở từ nút ⋯. */
  at: Point | null
}

/** Thêm, sửa, xóa, sắp xếp loại tài khoản; mở từ màn Quản lý tài khoản. */
export function AccountTypesDialog({
  types,
  countFor,
  onAdd,
  onEdit,
  onDelete,
  onReorder,
  onClose,
  undo,
}: AccountTypesDialogProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<OpenMenu | null>(null)
  const moreButtons = useRef(new Map<number, HTMLButtonElement>())
  const openId = open?.id ?? null

  // Bấm ra ngoài ô đang mở menu thì đóng menu, không cần trả focus.
  useEffect(() => {
    if (openId === null) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-open-menu]')) return
      setOpen(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [openId])

  const move = (index: number, by: number): void => {
    const ids = types.map((type) => type.id)
    const other = index + by
    const from = ids[index]
    const to = ids[other]
    if (from === undefined || to === undefined) return
    ids[index] = to
    ids[other] = from
    onReorder(ids)
  }

  const itemsFor = (type: AccountType, index: number): MenuEntry[] => [
    { label: t('common.edit'), onSelect: () => onEdit(type) },
    { label: t('accountTypes.moveUp'), disabled: index === 0, onSelect: () => move(index, -1) },
    {
      label: t('accountTypes.moveDown'),
      disabled: index === types.length - 1,
      onSelect: () => move(index, 1),
    },
    { label: t('common.delete'), danger: true, onSelect: () => onDelete(type) },
  ]

  const footer = (
    <>
      <button type="button" className="btn" onClick={onClose}>
        {t('common.close')}
      </button>
      <button type="button" className="btn btn-primary" onClick={onAdd}>
        {t('sidebar.addType')}
      </button>
    </>
  )

  return (
    <Dialog title={t('accountTypes.title')} onClose={onClose} footer={footer}>
      {types.length === 0 ? (
        <p className="type-manager-empty">{t('accounts.empty')}</p>
      ) : (
        <ul className="type-manager-list">
          {types.map((type, index) => {
            const menu = open?.id === type.id ? open : null
            const more = t('accountTypes.more', { name: type.name })
            return (
              <li
                key={type.id}
                className="type-manager-row"
                onContextMenu={(event) => {
                  event.preventDefault()
                  setOpen({ id: type.id, at: { x: event.clientX, y: event.clientY } })
                }}
              >
                <TypeIcon type={type} />
                <span className="type-manager-name">{type.name}</span>
                <span className="type-manager-count">
                  {t('accountTypes.count', { count: countFor(type.id) })}
                </span>
                <div className="type-manager-menu" data-open-menu={menu ? '' : undefined}>
                  <button
                    ref={(el) => {
                      if (el) moreButtons.current.set(type.id, el)
                      else moreButtons.current.delete(type.id)
                    }}
                    type="button"
                    className="btn btn-ghost btn-icon btn-sm"
                    aria-label={more}
                    title={more}
                    aria-haspopup="menu"
                    aria-expanded={menu !== null}
                    onClick={() => setOpen(menu ? null : { id: type.id, at: null })}
                  >
                    <MoreIcon />
                  </button>
                  {menu && (
                    <MenuList
                      floating
                      at={menu.at}
                      items={itemsFor(type, index)}
                      onClose={() => {
                        setOpen(null)
                        moreButtons.current.get(type.id)?.focus()
                      }}
                    />
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {undo}
    </Dialog>
  )
}

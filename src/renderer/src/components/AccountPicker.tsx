import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType } from '../../../shared/types'
import { accountDisplayName, accountShortName } from '../../../shared/account-name'
import { pickerGroups } from '../browser-list'
import { ChevronDownIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface AccountPickerProps {
  types: AccountType[]
  accounts: Account[]
  /** Tài khoản của tab đang xem; null là "Trống". */
  current: Account | null
  /** Số thứ tự trình duyệt đang mở tài khoản này; null nếu chưa mở. */
  slotFor: (accountId: number) => number | null
  /** Số của trình duyệt đang xem, để ghi rõ tài khoản nào đã có ở đây. */
  viewedSlot?: number
  onPick: (account: Account) => void
  /** Nút chỉ có chữ này (vd "Thêm tài khoản"), không ghi tài khoản đang xem. */
  buttonText?: string
  /** Danh sách mở hay đóng (App ẩn trang web để không che). */
  onPopupChange?: (open: boolean) => void
}

/** ID và tên là hai phần riêng: chỗ hẹp chỉ cắt tên, luôn thấy đủ ID. */
function AccountName({ account }: { account: Account }) {
  const id = `#${account.id}`
  const name = accountShortName(account).slice(id.length).trim()
  return (
    <>
      <span className="picker-id">{id}</span>
      {name !== '' && <span className="picker-name">{name}</span>}
    </>
  )
}

/**
 * Ô chọn tài khoản cạnh thanh địa chỉ: nút ghi tài khoản của tab đang xem, bấm thì hiện mọi tài
 * khoản theo nhóm loại kèm ô tìm. Dùng được chỉ bằng phím: ↑ ↓ chọn, Enter đổi, Esc hoặc Tab đóng.
 */
export function AccountPicker({
  types,
  accounts,
  current,
  slotFor,
  viewedSlot,
  onPick,
  buttonText,
  onPopupChange,
}: AccountPickerProps) {
  const { t } = useTranslation()
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  /** Tài khoản đang được chỉ tới; null = mục mặc định. */
  const [pointed, setPointed] = useState<number | null>(null)

  const groups = useMemo(
    () => (open ? pickerGroups(types, accounts, query) : []),
    [open, types, accounts, query],
  )
  const shown = groups.flatMap((group) => group.accounts)
  const wanted = pointed ?? (query.trim() === '' ? (current?.id ?? null) : null)
  const active = shown.find((a) => a.id === wanted) ?? shown[0]
  const activeId = active?.id
  const optionId = (id: number): string => `${listId}-${id}`

  const popupChange = useRef(onPopupChange)
  useEffect(() => {
    popupChange.current = onPopupChange
  })
  useEffect(() => {
    if (!open) return
    popupChange.current?.(true)
    inputRef.current?.focus()
    const onPointer = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer, true)
    return () => {
      document.removeEventListener('pointerdown', onPointer, true)
      popupChange.current?.(false)
    }
  }, [open])
  useEffect(() => {
    if (activeId === undefined) return
    const option = document.getElementById(`${listId}-${activeId}`)
    // jsdom không có scrollIntoView.
    option?.scrollIntoView?.({ block: 'nearest' })
  }, [listId, activeId])

  const toggle = (): void => {
    setQuery('')
    setPointed(null)
    setOpen((prev) => !prev)
  }
  const closeToButton = (): void => {
    setOpen(false)
    buttonRef.current?.focus()
  }
  const pick = (account: Account): void => {
    closeToButton()
    if (account.id !== current?.id) onPick(account)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      event.nativeEvent.stopImmediatePropagation()
      closeToButton()
    } else if (event.key === 'Tab') {
      setOpen(false)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (active) pick(active)
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && active) {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const index = (shown.indexOf(active) + step + shown.length) % shown.length
      setPointed(shown[index]!.id)
    }
  }

  const type = types.find((item) => item.id === current?.typeId)
  const buttonLabel =
    buttonText ??
    (current ? t('picker.button', { name: accountShortName(current) }) : t('picker.buttonBlank'))
  const metaFor = (account: Account): string | null => {
    if (account.id === current?.id) return t('picker.current')
    const slot = slotFor(account.id)
    if (slot === null) return null
    return slot === viewedSlot ? t('picker.openHere') : t('picker.openAt', { slot })
  }

  return (
    <div className="picker" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-sm picker-button"
        aria-label={buttonLabel}
        title={buttonLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggle}
      >
        {type && <TypeIcon type={type} />}
        {buttonText !== undefined ? (
          buttonText
        ) : current ? (
          <AccountName account={current} />
        ) : (
          <span className="picker-id">{t('sidebar.blank')}</span>
        )}
        <ChevronDownIcon />
      </button>
      {open && (
        <div className="picker-popup menu-list">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            className="input"
            aria-label={t('picker.search')}
            placeholder={t('picker.searchPlaceholder')}
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId === undefined ? undefined : optionId(activeId)}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPointed(null)
            }}
            onKeyDown={onKeyDown}
          />
          <div
            id={listId}
            className="picker-list"
            role="listbox"
            aria-label={buttonText ?? t('picker.label')}
          >
            {groups.map((group) => (
              <div key={group.type.id} role="group" aria-label={group.type.name}>
                <div className="picker-group" aria-hidden="true">
                  <TypeIcon type={group.type} />
                  <span className="picker-name">{group.type.name}</span>
                </div>
                {group.accounts.map((account) => {
                  const meta = metaFor(account)
                  return (
                    <div
                      key={account.id}
                      id={optionId(account.id)}
                      role="option"
                      aria-selected={account.id === activeId}
                      className="picker-option"
                      title={accountDisplayName(account)}
                      onMouseMove={(event) => {
                        // Danh sách cuộn dưới con trỏ đứng yên cũng nổ mousemove.
                        if (event.movementX === 0 && event.movementY === 0) return
                        setPointed(account.id)
                      }}
                      onClick={() => pick(account)}
                    >
                      <AccountName account={account} />
                      {meta !== null && <span className="picker-meta">{meta}</span>}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
          {shown.length === 0 && (
            <p className="picker-empty" role="status">
              {t('picker.empty')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

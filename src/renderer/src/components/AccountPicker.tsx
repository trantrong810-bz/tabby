import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType } from '../../../shared/types'
import { accountDisplayName, accountShortName } from '../../../shared/account-name'
import { pickerGroups } from '../browser-list'
import { usePicker, type PickerValue } from '../hooks/usePicker'
import { PickerFrame, PickerOption } from './PickerFrame'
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
}: AccountPickerProps) {
  const { t } = useTranslation()
  const picker = usePicker()
  const { open, query, pointed } = picker

  const groups = useMemo(
    () => (open ? pickerGroups(types, accounts, query) : []),
    [open, types, accounts, query],
  )
  const shown = groups.flatMap((group) => group.accounts)
  const wanted = pointed ?? (query.trim() === '' ? (current?.id ?? null) : null)
  const activeId = (shown.find((a) => a.id === wanted) ?? shown[0])?.id

  const pick = (id: PickerValue): void => {
    picker.closeToButton()
    const account = shown.find((a) => a.id === id)
    if (account && account.id !== current?.id) onPick(account)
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
    <PickerFrame
      picker={picker}
      label={buttonLabel}
      face={
        <>
          {type && <TypeIcon type={type} />}
          {buttonText !== undefined ? (
            buttonText
          ) : current ? (
            <AccountName account={current} />
          ) : (
            <span className="picker-id">{t('sidebar.blank')}</span>
          )}
        </>
      }
      searchLabel={t('picker.search')}
      searchPlaceholder={t('picker.searchPlaceholder')}
      listLabel={buttonText ?? t('picker.label')}
      emptyText={t('picker.empty')}
      values={shown.map((account) => account.id)}
      active={activeId}
      onPick={pick}
      closeOnTab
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
              <PickerOption
                key={account.id}
                picker={picker}
                value={account.id}
                selected={account.id === activeId}
                title={accountDisplayName(account)}
                onPick={pick}
              >
                <AccountName account={account} />
                {meta !== null && <span className="picker-meta">{meta}</span>}
              </PickerOption>
            )
          })}
        </div>
      ))}
    </PickerFrame>
  )
}

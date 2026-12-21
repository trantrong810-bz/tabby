import { useTranslation } from 'react-i18next'
import type { AccountColumnKey } from '../../../shared/types'
import { ACCOUNT_COLUMN_KEYS } from '../../../shared/account-columns'
import { ChevronDownIcon } from './icons'

/** Cột ID luôn hiện, luôn đứng đầu và ghim bên trái cùng ô chọn (chủ dự án, rà soát giao diện đợt 2). */
export const FIXED_COLUMN: AccountColumnKey = 'id'

/** Đưa cột ID lên đầu (thêm nếu thiếu); giữ thứ tự các cột còn lại. */
export function withFixedColumn(columns: readonly AccountColumnKey[]): AccountColumnKey[] {
  return [FIXED_COLUMN, ...columns.filter((key) => key !== FIXED_COLUMN)]
}

export interface ColumnPickerProps {
  /** Cột đang hiện, đúng thứ tự. */
  columns: AccountColumnKey[]
  onChange: (next: AccountColumnKey[]) => void
  onReset: () => void
}

/**
 * Chọn cột hiện và thứ tự: cột ID cố định ở đầu (không ẩn, không đổi chỗ), rồi các cột đang hiện theo
 * thứ tự hiện, cột ẩn xếp sau.
 */
export function ColumnPicker({ columns, onChange, onReset }: ColumnPickerProps) {
  const { t } = useTranslation()
  const movable = columns.filter((key) => key !== FIXED_COLUMN)
  const hidden = ACCOUNT_COLUMN_KEYS.filter((key) => key !== FIXED_COLUMN && !movable.includes(key))
  const ordered = [FIXED_COLUMN, ...movable, ...hidden]

  const change = (next: AccountColumnKey[]): void => onChange(withFixedColumn(next))
  const toggle = (key: AccountColumnKey): void => {
    if (key === FIXED_COLUMN) return
    if (movable.includes(key)) change(movable.filter((k) => k !== key))
    else change([...movable, key])
  }
  const move = (index: number, delta: -1 | 1): void => {
    const target = index + delta
    if (target < 0 || target >= movable.length) return
    const next = [...movable]
    ;[next[index], next[target]] = [next[target]!, next[index]!]
    change(next)
  }

  return (
    <div className="column-picker" role="group" aria-label={t('accounts.columnsTitle')}>
      <ul className="column-picker-list">
        {ordered.map((key) => {
          const fixed = key === FIXED_COLUMN
          const shown = movable.indexOf(key)
          const name = t(`accounts.col.${key}`)
          return (
            <li key={key} className="column-picker-row">
              <label className="column-picker-label">
                <input
                  type="checkbox"
                  checked={fixed || shown >= 0}
                  disabled={fixed}
                  onChange={() => toggle(key)}
                />
                {name}
              </label>
              {fixed && <span className="column-picker-fixed">{t('accounts.columnFixed')}</span>}
              {shown >= 0 && (
                <span className="column-picker-move">
                  <button
                    type="button"
                    className="btn btn-icon btn-sm icon-up"
                    aria-label={t('accounts.moveUp', { name })}
                    title={t('accounts.moveUp', { name })}
                    disabled={shown === 0}
                    onClick={() => move(shown, -1)}
                  >
                    <ChevronDownIcon />
                  </button>
                  <button
                    type="button"
                    className="btn btn-icon btn-sm"
                    aria-label={t('accounts.moveDown', { name })}
                    title={t('accounts.moveDown', { name })}
                    disabled={shown === movable.length - 1}
                    onClick={() => move(shown, 1)}
                  >
                    <ChevronDownIcon />
                  </button>
                </span>
              )}
            </li>
          )
        })}
      </ul>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onReset}>
        {t('accounts.columnsReset')}
      </button>
    </div>
  )
}

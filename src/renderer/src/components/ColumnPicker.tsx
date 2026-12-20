import { useTranslation } from 'react-i18next'
import type { AccountColumnKey } from '../../../shared/types'
import { ACCOUNT_COLUMN_KEYS } from '../../../shared/account-columns'
import { ChevronDownIcon } from './icons'

export interface ColumnPickerProps {
  /** Cột đang hiện, đúng thứ tự. */
  columns: AccountColumnKey[]
  onChange: (next: AccountColumnKey[]) => void
  onReset: () => void
  /** Cột chọn được của loại (mặc định: mọi cột). */
  available?: readonly AccountColumnKey[]
}

/**
 * Chọn cột hiện và thứ tự: cột đang hiện xếp trước theo thứ tự hiện, cột ẩn xếp sau.
 * Không cho ẩn cột cuối cùng còn hiện.
 */
export function ColumnPicker({
  columns,
  onChange,
  onReset,
  available = ACCOUNT_COLUMN_KEYS,
}: ColumnPickerProps) {
  const { t } = useTranslation()
  const hidden = available.filter((key) => !columns.includes(key))
  const ordered = [...columns, ...hidden]

  const toggle = (key: AccountColumnKey): void => {
    if (columns.includes(key)) {
      if (columns.length > 1) onChange(columns.filter((k) => k !== key))
    } else onChange([...columns, key])
  }
  const move = (index: number, delta: -1 | 1): void => {
    const target = index + delta
    if (target < 0 || target >= columns.length) return
    const next = [...columns]
    ;[next[index], next[target]] = [next[target]!, next[index]!]
    onChange(next)
  }

  return (
    <div className="column-picker" role="group" aria-label={t('accounts.columnsTitle')}>
      <ul className="column-picker-list">
        {ordered.map((key) => {
          const shown = columns.indexOf(key)
          const name = t(`accounts.col.${key}`)
          return (
            <li key={key} className="column-picker-row">
              <label className="column-picker-label">
                <input
                  type="checkbox"
                  checked={shown >= 0}
                  disabled={shown >= 0 && columns.length === 1}
                  onChange={() => toggle(key)}
                />
                {name}
              </label>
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
                    disabled={shown === columns.length - 1}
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

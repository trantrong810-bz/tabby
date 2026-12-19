import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LucideSvg, searchLucide, useLucide } from '../lucide'
import { TypeIcon } from './TypeIcon'

export interface IconPickerProps {
  /** Tên loại (cho xem trước bằng chữ cái đầu). */
  name: string
  /** Icon riêng hiện tại (`lucide:<tên>` hoặc PNG data URL); null = tự động. */
  value: string | null
  /** Favicon tự động (để xem trước). */
  autoIcon: string | null
  /** Chọn một icon Lucide: nhận `lucide:<tên>`. */
  onPickLucide: (icon: string) => void
  /** Bấm "Tải ảnh lên…" (main mở hộp chọn file). */
  onUpload: () => void
  /** Bấm "Dùng icon tự động". */
  onReset: () => void
  /** Đang lưu: tắt các nút. */
  busy?: boolean
}

/**
 * Chọn icon riêng cho loại tài khoản (ui-dot-3), trong hộp Sửa loại: xem trước (`TypeIcon`, 32 px),
 * ô tìm icon Lucide theo tên (`useLucide` + `searchLucide`, tối đa 60 kết quả, mỗi kết quả là một nút
 * nhãn = tên icon, `aria-pressed` khi đang chọn), nút "Tải ảnh lên…" và "Dùng icon tự động".
 * Hợp đồng: IconPicker.test.tsx.
 */
export function IconPicker({
  name,
  value,
  autoIcon,
  onPickLucide,
  onUpload,
  onReset,
  busy = false,
}: IconPickerProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const lucide = useLucide()
  const searchId = useId()

  const trimmed = query.trim()
  const hasQuery = trimmed.length > 0
  const results = hasQuery && lucide ? searchLucide(lucide, query, 60) : []

  return (
    <fieldset className="icon-picker">
      <legend>{t('typeIcon.label')}</legend>

      <div className="icon-picker-preview">
        <TypeIcon type={{ name, icon: value, autoIcon }} size={32} />
        {value === null ? <span>{t('typeIcon.auto')}</span> : null}
      </div>

      <div className="field">
        <label className="field-label" htmlFor={searchId}>
          {t('typeIcon.search')}
        </label>
        <input
          id={searchId}
          className="input"
          type="search"
          value={query}
          placeholder={t('typeIcon.searchPlaceholder')}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {!hasQuery ? (
        <p className="field-hint">{t('typeIcon.searchHint')}</p>
      ) : lucide ? (
        results.length === 0 ? (
          <p className="field-hint">{t('typeIcon.none')}</p>
        ) : (
          <div className="icon-picker-grid">
            {results.map((iconName) => {
              const node = lucide.get(iconName)
              if (!node) return null
              const selected = value === `lucide:${iconName}`
              return (
                <button
                  key={iconName}
                  type="button"
                  className="btn btn-icon"
                  aria-label={iconName}
                  title={iconName}
                  aria-pressed={selected}
                  onClick={() => onPickLucide(`lucide:${iconName}`)}
                >
                  <LucideSvg node={node} size={20} />
                </button>
              )
            })}
          </div>
        )
      ) : null}

      <div className="icon-picker-actions">
        <div>
          <button type="button" className="btn" onClick={onUpload} disabled={busy}>
            {t('typeIcon.upload')}
          </button>
          <p className="field-hint">{t('typeIcon.uploadHint')}</p>
        </div>
        <button type="button" className="btn" onClick={onReset} disabled={busy || value === null}>
          {t('typeIcon.reset')}
        </button>
      </div>
    </fieldset>
  )
}

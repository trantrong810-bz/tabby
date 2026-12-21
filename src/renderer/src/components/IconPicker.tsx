import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LucideSvg, searchLucide, useLucide } from '../lucide'
import { TypeIcon } from './TypeIcon'
import { ICON_BG_COLORS } from '../icon-colors'

export interface IconPickerProps {
  /** Tên loại (cho xem trước bằng chữ cái đầu). */
  name: string
  /** Icon riêng hiện tại (`lucide:<tên>` hoặc PNG data URL); null = tự động. */
  value: string | null
  /** Favicon tự động (để xem trước). */
  autoIcon: string | null
  /** Màu nền ô icon (`#rrggbb`), null = không nền. */
  iconBg?: string | null
  /** Chọn màu nền (null = Mặc định, không nền). Không có thì không hiện phần màu. */
  onPickColor?: (color: string | null, debounce: boolean) => void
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
  iconBg = null,
  onPickColor,
  onPickLucide,
  onUpload,
  onReset,
  busy = false,
}: IconPickerProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const lucide = useLucide()
  const searchId = useId()
  const colorTitleId = useId()
  const customId = useId()
  const isPreset = iconBg === null || ICON_BG_COLORS.some((c) => c.value === iconBg)
  // Ảnh tải lên và favicon không có nền: chỉ icon Lucide và chữ cái (khi không có favicon).
  const colorApplies = value?.startsWith('lucide:') === true || (value === null && !autoIcon)

  const trimmed = query.trim()
  const hasQuery = trimmed.length > 0
  const results = hasQuery && lucide ? searchLucide(lucide, query, 60) : []

  return (
    <fieldset className="icon-picker">
      <legend>{t('typeIcon.label')}</legend>

      <div className="icon-picker-preview">
        <TypeIcon type={{ name, icon: value, autoIcon, iconBg }} size={32} />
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

      {onPickColor && (
        <div className="field">
          <div className="field-label" id={colorTitleId}>
            {t('typeIcon.color')}
          </div>
          <div className="icon-colors" role="group" aria-labelledby={colorTitleId}>
            <button
              type="button"
              className="icon-color icon-color-none"
              aria-label={t('typeIcon.colors.none')}
              title={t('typeIcon.colors.none')}
              aria-pressed={iconBg === null}
              disabled={busy}
              onClick={() => onPickColor(null, false)}
            >
              A
            </button>
            {ICON_BG_COLORS.map((c) => (
              <button
                key={c.key}
                type="button"
                className="icon-color"
                aria-label={t(`typeIcon.colors.${c.key}`)}
                title={t(`typeIcon.colors.${c.key}`)}
                aria-pressed={iconBg === c.value}
                disabled={busy}
                onClick={() => onPickColor(c.value, false)}
              >
                <TypeIcon
                  type={{
                    name,
                    icon: value?.startsWith('lucide:') ? value : null,
                    autoIcon: null,
                    iconBg: c.value,
                  }}
                />
              </button>
            ))}
            <label
              className={`btn btn-sm icon-color-custom${!isPreset ? ' selected' : ''}`}
              htmlFor={customId}
            >
              {!isPreset && iconBg && (
                <TypeIcon type={{ name, icon: null, autoIcon: null, iconBg }} />
              )}
              {t('typeIcon.colors.custom')}
            </label>
            <input
              id={customId}
              className="sr-only"
              type="color"
              defaultValue={iconBg ?? '#2f6f69'}
              disabled={busy}
              onChange={(event) => onPickColor(event.target.value, true)}
            />
          </div>
          <p className="field-hint">
            {colorApplies ? t('typeIcon.colorHint') : t('typeIcon.colorNotApplied')}
          </p>
        </div>
      )}

      <div className="field">
        <div className="icon-picker-actions">
          <button type="button" className="btn" onClick={onUpload} disabled={busy}>
            {t('typeIcon.upload')}
          </button>
          <button type="button" className="btn" onClick={onReset} disabled={busy || value === null}>
            {t('typeIcon.reset')}
          </button>
        </div>
        <p className="field-hint">{t('typeIcon.uploadHint')}</p>
      </div>
    </fieldset>
  )
}

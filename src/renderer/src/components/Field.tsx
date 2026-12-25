import { cloneElement, type ReactElement, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface FieldProps {
  id: string
  label: string
  /** Thêm "(không bắt buộc)" chữ thường, màu nhạt sau nhãn. */
  optional?: boolean
  /** Chữ nhạt sau nhãn thay cho "(không bắt buộc)". */
  note?: string
  hint?: ReactNode
  /** Câu lỗi đã dịch; có thì ô được đánh dấu aria-invalid. */
  error?: string | null
  className?: string
  /** Một ô input / select / textarea. Field tự gắn id, class `input`, aria-invalid, aria-describedby. */
  children: ReactElement<Record<string, unknown>>
}

/**
 * Ô nhập dùng chung cho mọi form (rà soát giao diện đợt 3): nhãn trên, ô dưới, gợi ý và lỗi dưới ô.
 * Không viết `<label>chữ<input/></label>` kiểu cũ: nhãn đậm làm chữ trong ô đậm theo, ô chọn mất mũi
 * tên chung (test `scripts/checks/ui-patterns.test.ts` chặn).
 */
export function Field({ id, label, optional, note, hint, error, className, children }: FieldProps) {
  const { t } = useTranslation()
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined
  const childClass = (children.props.className as string | undefined) ?? ''
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <label className="field-label" htmlFor={id}>
        {label}
        {(optional || note) && (
          <>
            {' '}
            <span className="optional">{note ?? t('common.optional')}</span>
          </>
        )}
      </label>
      {cloneElement(children, {
        id,
        className: childClass.split(' ').includes('input')
          ? childClass
          : `input ${childClass}`.trim(),
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {hint && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field-error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

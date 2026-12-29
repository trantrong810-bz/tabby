import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react'
import { useFloating } from '../floating'
import { IconSelect, type IconOption } from './IconSelect'

export interface CellEditorProps {
  kind: 'text' | 'notes' | 'select' | 'date'
  /** Tên ô cho trình đọc màn hình, ví dụ "Tên: #3 (Thư)". */
  label: string
  /** Giá trị đang lưu. */
  value: string
  /** Chữ gõ dở (nếu ô vừa bị gỡ khỏi DOM khi cuộn). */
  draft?: string | null
  onDraft?: (value: string) => void
  options?: IconOption[]
  maxLength?: number
  /** Chữ mờ khi ô trống. */
  placeholder?: string
  /** Câu lỗi nếu giá trị sai, null nếu đúng. */
  validate?: (value: string) => string | null
  /** Ném lỗi thì ô vẫn mở và báo lỗi. */
  onSave: (value: string) => Promise<void>
  errorText: (err: unknown) => string
  onEnd: (step: -1 | 0 | 1, refocus: boolean) => void
}

/**
 * Sửa một ô ngay trong bảng (sửa giao diện đợt 4, mục 20): Enter hoặc bấm ra ngoài để lưu, Tab lưu rồi
 * sang ô kế, Esc hủy (bảng xử lý). Sai thì ô vẫn mở, viền đỏ, câu lỗi ngay bên dưới, chưa lưu gì.
 */
export function CellEditor({
  kind,
  label,
  value,
  draft = null,
  onDraft,
  options = [],
  maxLength,
  placeholder,
  validate,
  onSave,
  errorText,
  onEnd,
}: CellEditorProps) {
  const [text, setText] = useState(draft ?? value)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const alive = useRef(true)
  useFloating(errorRef, error !== null, { align: 'start' })

  useLayoutEffect(() => {
    alive.current = true
    const field = boxRef.current?.querySelector<HTMLInputElement | HTMLSelectElement>('.input')
    field?.focus({ preventScroll: true })
    if (field instanceof HTMLSelectElement) {
      // Mở luôn danh sách; không được (không có thao tác người dùng gần đây) thì bấm để mở.
      try {
        field.showPicker?.()
      } catch {
        // bỏ qua
      }
    } else if (!(field instanceof HTMLInputElement) || field.type !== 'date') {
      field?.select()
    }
    return () => {
      alive.current = false
    }
  }, [])

  const commit = async (next: string, step: -1 | 0 | 1, refocus: boolean): Promise<void> => {
    if (busy.current) return
    if (next === value) {
      busy.current = true
      onEnd(step, refocus)
      return
    }
    const problem = validate?.(next) ?? null
    if (problem !== null) {
      setError(problem)
      return
    }
    busy.current = true
    setSaving(true)
    setError(null)
    try {
      await onSave(next)
      onEnd(step, refocus)
    } catch (err) {
      busy.current = false
      if (!alive.current) return
      setSaving(false)
      setError(errorText(err))
    }
  }

  // Gõ tiếp sau khi báo lỗi thì bỏ câu lỗi cũ.
  const change = (next: string): void => {
    setText(next)
    setError(null)
    onDraft?.(next)
  }

  const pick = (next: string): void => {
    change(next)
    void commit(next, 0, true)
  }

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Tab') {
      event.preventDefault()
      void commit(text, event.shiftKey ? -1 : 1, true)
    } else if (event.key === 'Enter' && kind !== 'select' && !event.shiftKey) {
      event.preventDefault()
      void commit(text, 0, true)
    }
  }

  const common = {
    'aria-label': label,
    'aria-invalid': error !== null || undefined,
    'aria-busy': saving || undefined,
    onKeyDown,
    onBlur: (event: FocusEvent) => {
      // Danh sách của IconSelect nằm trong ô: con trỏ sang một lựa chọn thì chưa phải rời ô.
      if (event.currentTarget.contains(event.relatedTarget)) return
      void commit(text, 0, false)
    },
  }

  useEffect(() => {
    if (error !== null) boxRef.current?.querySelector<HTMLElement>('.input')?.focus()
  }, [error])

  const hasIcons = options.some((o) => Boolean(o.icon))

  return (
    <div
      ref={boxRef}
      className={`cell-editor cell-editor-${kind}`}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {kind === 'select' ? (
        hasIcons ? (
          <IconSelect
            {...common}
            className="input"
            value={text}
            options={options}
            onChange={(event) => pick(event.target.value)}
          />
        ) : (
          <select
            {...common}
            className="input"
            value={text}
            onChange={(event) => pick(event.target.value)}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )
      ) : kind === 'notes' ? (
        <textarea
          {...common}
          className="input"
          rows={4}
          value={text}
          maxLength={maxLength}
          onChange={(event) => change(event.target.value)}
        />
      ) : (
        <input
          {...common}
          className="input"
          type={kind === 'date' ? 'date' : 'text'}
          min={kind === 'date' ? '2000-01-01' : undefined}
          max={kind === 'date' ? '2100-12-31' : undefined}
          autoComplete="off"
          placeholder={placeholder}
          spellCheck={false}
          value={text}
          maxLength={kind === 'date' ? undefined : maxLength}
          onChange={(event) => change(event.target.value)}
        />
      )}
      {error !== null && (
        <p ref={errorRef} className="cell-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

import { useId, useRef, type KeyboardEvent } from 'react'

export interface ChoiceOption<T> {
  id: T
  label: string
  /** Dòng nhỏ dưới tên. */
  note?: string
  disabled?: boolean
}

export interface ChoiceGroupProps<T> {
  label: string
  value: T
  onChange: (id: T) => void
  options: readonly ChoiceOption<T>[]
}

/** Chọn một trong vài ô cạnh nhau, theo mẫu ARIA radio group: mũi tên chuyển và chọn luôn. */
export function ChoiceGroup<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: ChoiceGroupProps<T>) {
  const labelId = useId()
  const ref = useRef<HTMLDivElement>(null)
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    const usable = options.filter((o) => !o.disabled)
    const at = usable.findIndex((o) => o.id === value)
    const next = usable[(at + step + usable.length) % usable.length]
    if (!next) return
    onChange(next.id)
    ref.current?.querySelector<HTMLElement>(`[data-choice="${next.id}"]`)?.focus()
  }
  return (
    <div className="video-option">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div ref={ref} className="choices" role="radiogroup" aria-labelledby={labelId}>
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            role="radio"
            data-choice={option.id}
            className={`choice${option.note === undefined ? ' choice-line' : ''}`}
            aria-checked={option.id === value}
            tabIndex={option.id === value ? 0 : -1}
            disabled={option.disabled}
            onClick={() => onChange(option.id)}
            onKeyDown={onKeyDown}
          >
            {option.label}
            {option.note !== undefined && <small>{option.note}</small>}
          </button>
        ))}
      </div>
    </div>
  )
}

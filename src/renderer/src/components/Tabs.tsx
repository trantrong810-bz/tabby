import { useRef, type KeyboardEvent } from 'react'

export interface TabItem<T extends string> {
  id: T
  label: string
}

export interface TabsProps<T extends string> {
  /** Nhãn của cả nhóm tab (cho trình đọc màn hình). */
  label: string
  /** Tab có id `<idPrefix>-tab-<id>`, điều khiển vùng `<idPrefix>-panel-<id>` do nơi gọi vẽ. */
  idPrefix: string
  items: readonly TabItem<T>[]
  value: T
  onChange: (id: T) => void
  /** `underline`: tab con của một trang; `segmented`: chọn một trong vài lựa chọn ngắn. */
  variant?: 'underline' | 'segmented'
}

/** Nhóm tab ngang theo mẫu ARIA tabs: mũi tên trái/phải, Home, End chuyển và chọn luôn. */
export function Tabs<T extends string>({
  label,
  idPrefix,
  items,
  value,
  onChange,
  variant = 'underline',
}: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const move = (index: number): void => {
    const next = (index + items.length) % items.length
    onChange(items[next]!.id)
    refs.current[next]?.focus()
  }

  const onKeyDown = (event: KeyboardEvent, index: number): void => {
    if (event.key === 'ArrowRight') move(index + 1)
    else if (event.key === 'ArrowLeft') move(index - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(items.length - 1)
    else return
    event.preventDefault()
  }

  return (
    <div role="tablist" aria-label={label} className={`tabs tabs-${variant}`}>
      {items.map((item, index) => {
        const selected = item.id === value
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[index] = el
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.id}`}
            aria-controls={`${idPrefix}-panel-${item.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className="tabs-item"
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

import { useEffect, type KeyboardEvent, type ReactNode } from 'react'
import type { Picker, PickerValue } from '../hooks/usePicker'
import { ChevronDownIcon } from './icons'

const optionId = (listId: string, value: PickerValue): string => `${listId}-${value ?? 'none'}`

export interface PickerFrameProps {
  picker: Picker
  className?: string
  /** Nhãn và chú thích của nút mở. */
  label: string
  /** Phần trên nút, trước mũi tên. */
  face: ReactNode
  searchLabel: string
  searchPlaceholder: string
  listLabel: string
  /** Hiện khi không có mục nào khớp. */
  emptyText: string
  /** Mọi mục đang hiện, theo thứ tự ↑ ↓. */
  values: readonly PickerValue[]
  /** Mục đang được chỉ tới; undefined khi danh sách trống. */
  active: PickerValue | undefined
  onPick: (value: PickerValue) => void
  /** Phím Tab đóng danh sách (khi ngoài ô tìm không còn gì để tới). */
  closeOnTab?: boolean
  /** Các `PickerOption`. */
  children: ReactNode
  /** Phần dưới danh sách. */
  footer?: ReactNode
}

/**
 * Khung của ô chọn ở thanh công cụ: nút, ô tìm, danh sách. Dùng được chỉ bằng phím: ↑ ↓ chọn, Enter đổi,
 * Esc đóng.
 */
export function PickerFrame({
  picker,
  className,
  label,
  face,
  searchLabel,
  searchPlaceholder,
  listLabel,
  emptyText,
  values,
  active,
  onPick,
  closeOnTab = false,
  children,
  footer,
}: PickerFrameProps) {
  const { listId, open, rootRef, buttonRef, inputRef } = picker
  const activeId = active === undefined ? undefined : optionId(listId, active)
  useEffect(() => {
    if (activeId === undefined) return
    const option = document.getElementById(activeId)
    // jsdom không có scrollIntoView.
    option?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])

  // Esc xử lý ở khung nổi để có tác dụng ở cả ô tìm lẫn phần dưới danh sách.
  const onPopupKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    event.nativeEvent.stopImmediatePropagation()
    picker.closeToButton()
  }
  const onInputKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Tab' && closeOnTab) {
      picker.close()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (active !== undefined) onPick(active)
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && active !== undefined) {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const index = (values.indexOf(active) + step + values.length) % values.length
      picker.setPointed(values[index])
    }
  }

  return (
    <div className={className ? `picker ${className}` : 'picker'} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-sm picker-button"
        aria-label={label}
        title={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={picker.toggle}
      >
        {face}
        <ChevronDownIcon />
      </button>
      {open && (
        <div className="picker-popup menu-list" onKeyDown={onPopupKeyDown}>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            className="input"
            aria-label={searchLabel}
            placeholder={searchPlaceholder}
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            autoComplete="off"
            spellCheck={false}
            value={picker.query}
            onChange={(event) => picker.search(event.target.value)}
            onKeyDown={onInputKeyDown}
          />
          <div id={listId} className="picker-list" role="listbox" aria-label={listLabel}>
            {children}
          </div>
          {values.length === 0 && (
            <p className="picker-empty" role="status">
              {emptyText}
            </p>
          )}
          {footer}
        </div>
      )}
    </div>
  )
}

export interface PickerOptionProps {
  picker: Picker
  value: PickerValue
  selected: boolean
  title?: string
  onPick: (value: PickerValue) => void
  children: ReactNode
}

/** Một mục trong `PickerFrame`. */
export function PickerOption({
  picker,
  value,
  selected,
  title,
  onPick,
  children,
}: PickerOptionProps) {
  return (
    <div
      id={optionId(picker.listId, value)}
      role="option"
      aria-selected={selected}
      className="picker-option"
      title={title}
      onMouseMove={(event) => {
        // Danh sách cuộn dưới con trỏ đứng yên cũng nổ mousemove.
        if (event.movementX === 0 && event.movementY === 0) return
        picker.setPointed(value)
      }}
      onClick={() => onPick(value)}
    >
      {children}
    </div>
  )
}

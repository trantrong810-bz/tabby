import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { FindResult } from '../../../shared/types'
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, SearchIcon } from './icons'

export interface FindBarProps {
  /** Đổi giá trị (Ctrl+F lần nữa) thì về lại ô nhập và chọn hết chữ. */
  focusSignal: number
  /** Số chỗ khớp do main báo; null = chưa có. */
  result: FindResult | null
  /** Chữ trống = bỏ tô màu. Gọi lại với cùng chữ = tới chỗ sau hoặc trước. */
  onFind: (text: string, forward: boolean) => void
  onClose: () => void
}

/** Thanh tìm chữ trong trang (Ctrl+F), một hàng giữa thanh địa chỉ và trang web. */
export function FindBar({ focusSignal, result, onFind, onClose }: FindBarProps) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.focus()
    input.select()
  }, [focusSignal])

  const step = (forward: boolean): void => {
    onFind(text, forward)
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Enter') return
    if (event.nativeEvent.isComposing || text === '') return
    step(!event.shiftKey)
  }

  const empty = text === '' || result === null
  const none = !empty && result.matches === 0
  const count = empty ? '' : none ? t('find.none') : t('find.count', { ...result })
  const disabled = result === null || result.matches === 0

  return (
    <div role="search" aria-label={t('find.label')} className="toolbar find-bar">
      <div className="find-field">
        <SearchIcon />
        <input
          ref={inputRef}
          type="text"
          className="input find-input"
          aria-label={t('find.input')}
          placeholder={t('find.input')}
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            const value = event.target.value
            setText(value)
            onFind(value, true)
          }}
          onKeyDown={onKeyDown}
        />
        <span role="status" className={none ? 'find-count none' : 'find-count'}>
          {count}
        </span>
      </div>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('find.previous')}
        title={t('find.previous')}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => step(false)}
      >
        <ChevronUpIcon />
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('find.next')}
        title={t('find.next')}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => step(true)}
      >
        <ChevronDownIcon />
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('find.close')}
        title={t('find.close')}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </div>
  )
}

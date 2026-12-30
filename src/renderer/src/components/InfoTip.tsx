import { useId, useState } from 'react'
import { InfoIcon } from './icons'
import { Tooltip } from './Tooltip'

export interface InfoTipProps {
  /** Tên nút cho trình đọc màn hình. */
  label: string
  /** Câu giải thích hiện khi di chuột, focus hoặc bấm. */
  text: string
  /** false: phím Tab bỏ qua (chữ (i) trong menu, tới bằng phím mũi tên). */
  tabStop?: boolean
}

/**
 * Chữ (i) nhỏ cạnh một nhãn. Di chuột hoặc focus thì hiện, rời đi thì mất; bấm thì giữ lại tới khi ấn phím
 * bất kỳ hoặc bấm chỗ khác.
 */
export function InfoTip({ label, text, tabStop = true }: InfoTipProps) {
  const [open, setOpen] = useState<'no' | 'hover' | 'pinned'>('no')
  const id = useId()
  const hover = (): void => setOpen((was) => (was === 'pinned' ? was : 'hover'))

  return (
    <span
      className="info-tip"
      onMouseEnter={hover}
      onMouseLeave={() => setOpen((was) => (was === 'pinned' ? was : 'no'))}
      onFocus={hover}
      onBlur={() => setOpen('no')}
    >
      <button
        type="button"
        className="info-tip-button"
        aria-label={label}
        aria-describedby={open === 'no' ? undefined : id}
        tabIndex={tabStop ? undefined : -1}
        onClick={(event) => {
          event.stopPropagation()
          setOpen('pinned')
        }}
        onDoubleClick={(event) => {
          event.stopPropagation()
        }}
      >
        <InfoIcon />
      </button>
      {open !== 'no' && <Tooltip id={id} text={text} onClose={() => setOpen('no')} />}
    </span>
  )
}

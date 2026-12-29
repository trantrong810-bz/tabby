import { Fragment } from 'react'
import { TypeIcon, type TypeIconProps } from './TypeIcon'

/** Đặt vào chỗ tên loại khi dịch câu: `t('saveAccount.existing', { type: TYPE_SLOT })`. */
export const TYPE_SLOT = '\u0001'

export interface TypeTextProps {
  /** Câu đã dịch, có `TYPE_SLOT` ở chỗ tên loại. */
  text: string
  type: TypeIconProps['type']
}

/**
 * Câu có tên loại tài khoản: tên luôn có icon đứng ngay trước (chủ dự án, 2026-12-29). Task 3.
 * Câu không có `TYPE_SLOT` thì hiện nguyên.
 */
export function TypeText({ text, type }: TypeTextProps) {
  const parts = text.split(TYPE_SLOT)
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && (
            <span className="type-text">
              <TypeIcon type={type} />
              {type.name}
            </span>
          )}
          {part}
        </Fragment>
      ))}
    </>
  )
}

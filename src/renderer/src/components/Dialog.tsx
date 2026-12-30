import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useFocusInvalid } from '../hooks/useFocusInvalid'
import { useCoversPage } from '../hooks/usePageCovers'
import { CloseIcon } from './icons'

interface DialogProps {
  title: string
  /** Tiêu đề có icon (vd `TypeText`); `title` vẫn là tên cho trình đọc màn hình. */
  heading?: ReactNode
  onClose: () => void
  /** Phím Esc làm việc khác thay cho đóng (hộp Cookie: bỏ chọn hàng trước). */
  onEscape?: () => void
  /** Nội dung phần body (phần duy nhất cuộn được). */
  children: ReactNode
  /** Nhóm nút ở footer, luôn hiện ở đáy hộp thoại. */
  footer?: ReactNode
  /** Có thì body + footer nằm chung một `<form>`, nút `type="submit"` ở footer gửi form. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void
  noValidate?: boolean
  /** Lớp CSS thêm cho body, ví dụ `form` để giữ kiểu ô nhập. */
  bodyClassName?: string
}

const FOCUSABLE_FIELD = 'input, select, textarea'
const FOCUSABLE_ANY = 'input, select, textarea, button'

/**
 * Hộp thoại modal 3 phần: header (tiêu đề + nút X) và footer (nút) cố định, chỉ body cuộn.
 * Esc, nút X hoặc nút Hủy ở footer để đóng.
 */
export function Dialog({
  title,
  heading,
  onClose,
  onEscape,
  children,
  footer,
  onSubmit,
  noValidate,
  bodyClassName,
}: DialogProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  useCoversPage(true)
  const bodyRef = useRef<HTMLDivElement>(null)
  const armFocusInvalid = useFocusInvalid(bodyRef)
  const [scrolled, setScrolled] = useState({ top: false, bottom: false })

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    const first =
      bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE_FIELD) ??
      dialog.querySelector<HTMLElement>('.dialog-footer button') ??
      bodyRef.current?.querySelector<HTMLElement>(FOCUSABLE_ANY)
    first?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  // Đường kẻ dưới header / trên footer chỉ hiện khi body còn nội dung bị khuất phía đó.
  useEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const update = (): void => {
      const top = body.scrollTop > 0
      const bottom = body.scrollTop + body.clientHeight < body.scrollHeight - 1
      setScrolled((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }))
    }
    update()
    body.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(body)
    for (const child of Array.from(body.children)) observer?.observe(child)
    return () => {
      body.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [])

  const body = (
    <div ref={bodyRef} className={bodyClassName ? `dialog-body ${bodyClassName}` : 'dialog-body'}>
      {children}
    </div>
  )
  const foot =
    footer === undefined ? null : (
      <div className="dialog-footer form-actions" data-shadow={scrolled.bottom || undefined}>
        {footer}
      </div>
    )

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        ;(onEscape ?? onClose)()
      }}
    >
      <div className="dialog-header" data-shadow={scrolled.top || undefined}>
        <h2 className="dialog-title">{heading ?? title}</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon btn-sm dialog-close"
          aria-label={t('common.close')}
          title={t('common.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      {onSubmit ? (
        <form
          className="dialog-form"
          onSubmit={(event) => {
            armFocusInvalid()
            onSubmit(event)
          }}
          noValidate={noValidate}
        >
          {body}
          {foot}
        </form>
      ) : (
        <>
          {body}
          {foot}
        </>
      )}
    </dialog>
  )
}

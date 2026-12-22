import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from './Dialog'

interface ConfirmDialogProps {
  title: string
  message: string
  onConfirm: () => Promise<void>
  onCancel: () => void
  /** Chữ nút xác nhận (mặc định "Xóa"). */
  confirmLabel?: string
  /** Chữ nút không làm (mặc định "Hủy"). */
  cancelLabel?: string
}

export function ConfirmDialog({
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel,
  cancelLabel,
}: ConfirmDialogProps) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const confirm = async (): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try {
      await onConfirm()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={title}
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {cancelLabel ?? t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={() => void confirm()}
          >
            {confirmLabel ?? t('common.delete')}
          </button>
        </>
      }
    >
      <p>{message}</p>
      {failed && (
        <p className="field-error" role="alert">
          {t('form.errorGeneric')}
        </p>
      )}
    </Dialog>
  )
}

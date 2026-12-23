import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { CookieImportResult } from '../../../shared/types'
import { Dialog } from './Dialog'
import { Field } from './Field'

export interface CookieImportDialogProps {
  onText: (text: string) => Promise<CookieImportResult>
  /** null = người dùng hủy hộp chọn file. */
  onFile: () => Promise<CookieImportResult | null>
  /** Đã nhập xong (hộp cha báo kết quả và đóng hộp này). */
  onDone: (result: CookieImportResult) => void
  onClose: () => void
}

export function CookieImportDialog({ onText, onFile, onDone, onClose }: CookieImportDialogProps) {
  const { t } = useTranslation()
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  const importText = async (): Promise<void> => {
    if (busy || pasted.trim() === '') return
    setBusy(true)
    setFailed(false)
    try {
      onDone(await onText(pasted))
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const importFile = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      const result = await onFile()
      if (result !== null) onDone(result)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void importText()
  }

  return (
    <Dialog
      title={t('cookies.importTitle')}
      onClose={onClose}
      onSubmit={submit}
      bodyClassName="form-fields"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => void importFile()}>
            {t('cookies.pickFile')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || pasted.trim() === ''}>
            {t('cookies.importButton')}
          </button>
        </>
      }
    >
      {failed && (
        <p className="notice notice-error" role="alert">
          {t('cookies.importFailed')}
        </p>
      )}
      <Field id="cookie-paste" label={t('cookies.paste')} hint={t('cookies.importHint')}>
        <textarea
          id="cookie-paste"
          className="input cookie-paste"
          value={pasted}
          rows={10}
          spellCheck={false}
          onChange={(e) => setPasted(e.target.value)}
        />
      </Field>
    </Dialog>
  )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  ProxyImportDecisions,
  ProxyImportPreview,
  ProxyImportResult,
  ProxyImportRow,
  ProxyServer,
} from '../../../shared/types'
import { Dialog } from './Dialog'
import { ProxyDot } from './ProxyDot'

export interface ProxyImportDialogProps {
  /** paste: dán nhiều dòng; file: chọn file .txt (hộp chọn file của Windows mở ngay). */
  mode: 'paste' | 'file'
  /** Proxy đang có, để lấy trạng thái cho chấm màu ở dòng trùng. */
  proxies: readonly ProxyServer[]
  onClose: () => void
}

type Step =
  | { kind: 'paste' }
  | { kind: 'loading' }
  | {
      kind: 'duplicate'
      preview: ProxyImportPreview
      index: number
      decisions: ProxyImportDecisions
    }
  | { kind: 'summary'; result: ProxyImportResult; invalid: ProxyImportRow[] }
  | { kind: 'error' }

const MAX_INVALID_SHOWN = 20

/**
 * Nhập nhiều proxy (dán hoặc file). Main kiểm tra từng dòng và giữ mật khẩu; giao diện chỉ thấy dòng
 * đã che mật khẩu. Mỗi dòng trùng (cùng giao thức, host, cổng, tên đăng nhập) hỏi Ghi đè / Ghi đè
 * tất cả / Bỏ qua / Bỏ qua tất cả, xong thì hiện tổng kết (chủ dự án chốt 2026-12-21).
 */
export function ProxyImportDialog({ mode, proxies, onClose }: ProxyImportDialogProps) {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>(mode === 'paste' ? { kind: 'paste' } : { kind: 'loading' })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const started = useRef(false)

  const commit = async (preview: ProxyImportPreview, decisions: ProxyImportDecisions) => {
    setStep({ kind: 'loading' })
    try {
      const result = await window.api.commitProxyImport(preview.token, decisions)
      setStep({
        kind: 'summary',
        result,
        invalid: preview.rows.filter((r) => r.status === 'invalid'),
      })
    } catch {
      setStep({ kind: 'error' })
    }
  }

  const duplicates = (preview: ProxyImportPreview): ProxyImportRow[] =>
    preview.rows.filter((r) => r.status === 'duplicate')

  const start = async (preview: ProxyImportPreview | null): Promise<void> => {
    if (preview === null) {
      onClose()
      return
    }
    if (duplicates(preview).length === 0) await commit(preview, {})
    else setStep({ kind: 'duplicate', preview, index: 0, decisions: {} })
  }

  useEffect(() => {
    if (mode !== 'file' || started.current) return
    started.current = true
    void window.api
      .previewProxyImportFile()
      .then(start)
      .catch(() => setStep({ kind: 'error' }))
    // Chỉ chạy một lần khi mở.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submitPaste = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy || text.trim() === '') return
    setBusy(true)
    try {
      await start(await window.api.previewProxyImport(text))
    } catch {
      setStep({ kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const decide = (choice: 'overwrite' | 'skip', all: boolean): void => {
    if (step.kind !== 'duplicate') return
    const dups = duplicates(step.preview)
    const decisions = { ...step.decisions }
    const rest = all ? dups.slice(step.index) : [dups[step.index]!]
    for (const row of rest) decisions[row.line] = choice
    const next = step.index + rest.length
    if (next >= dups.length) void commit(step.preview, decisions)
    else setStep({ ...step, index: next, decisions })
  }

  const title = mode === 'paste' ? t('proxies.import.pasteTitle') : t('proxies.import.fileTitle')

  if (step.kind === 'paste')
    return (
      <Dialog
        title={title}
        onClose={onClose}
        onSubmit={(e) => void submitPaste(e)}
        footer={
          <>
            <button type="button" className="btn" onClick={onClose}>
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy || text.trim() === ''}
              aria-busy={busy || undefined}
            >
              {t('proxies.import.submit')}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="field-label" htmlFor="proxy-import-text">
            {t('proxies.import.pasteLabel')}
          </label>
          <textarea
            id="proxy-import-text"
            className="input proxy-import-textarea"
            value={text}
            rows={8}
            spellCheck={false}
            autoComplete="off"
            aria-describedby="proxy-import-hint"
            onChange={(e) => setText(e.target.value)}
          />
          <p className="field-hint" id="proxy-import-hint">
            {t('proxies.import.formats')}
          </p>
        </div>
      </Dialog>
    )

  if (step.kind === 'loading')
    return (
      <Dialog title={title} onClose={onClose}>
        <p role="status">{t('proxies.import.working')}</p>
      </Dialog>
    )

  if (step.kind === 'error')
    return (
      <Dialog
        title={title}
        onClose={onClose}
        footer={
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t('common.close')}
          </button>
        }
      >
        <p className="notice notice-error" role="alert">
          {t('proxies.import.failed')}
        </p>
      </Dialog>
    )

  if (step.kind === 'duplicate') {
    const dups = duplicates(step.preview)
    const row = dups[step.index]!
    const existing = row.existing
    const existingProxy =
      existing && existing.id !== null ? proxies.find((p) => p.id === existing.id) : undefined
    return (
      <Dialog
        title={t('proxies.import.dupTitle', { current: step.index + 1, total: dups.length })}
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn" onClick={() => decide('skip', false)}>
              {t('proxies.import.skip')}
            </button>
            <button type="button" className="btn" onClick={() => decide('skip', true)}>
              {t('proxies.import.skipAll')}
            </button>
            <button type="button" className="btn" onClick={() => decide('overwrite', true)}>
              {t('proxies.import.overwriteAll')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => decide('overwrite', false)}
            >
              {t('proxies.import.overwrite')}
            </button>
          </>
        }
      >
        <p>{t('proxies.import.dupMessage')}</p>
        <dl className="proxy-dup-compare">
          <dt>{t('proxies.import.dupLine', { line: row.line })}</dt>
          <dd>{row.text}</dd>
          <dt>{t('proxies.import.dupExisting')}</dt>
          <dd>
            {existing?.id === null ? (
              t('proxies.import.dupEarlierLine', { name: existing.name })
            ) : (
              <>
                {existingProxy && <ProxyDot status={existingProxy.status} />}
                {existing?.name ?? ''}
              </>
            )}
          </dd>
        </dl>
        <p className="field-hint">{t('proxies.import.dupHint')}</p>
      </Dialog>
    )
  }

  const { result, invalid } = step
  return (
    <Dialog
      title={t('proxies.import.summaryTitle')}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t('common.close')}
        </button>
      }
    >
      <ul className="proxy-import-summary" role="status">
        <li>{t('proxies.import.added', { count: result.added })}</li>
        <li>{t('proxies.import.overwritten', { count: result.overwritten })}</li>
        <li>{t('proxies.import.skipped', { count: result.skipped })}</li>
        <li>{t('proxies.import.invalid', { count: result.invalid })}</li>
      </ul>
      {invalid.length > 0 && (
        <>
          <p className="field-hint">{t('proxies.import.invalidLines')}</p>
          <dl className="proxy-dup-compare">
            {invalid.slice(0, MAX_INVALID_SHOWN).map((row) => (
              <div key={row.line} className="proxy-dup-row">
                <dt>{t('proxies.import.dupLine', { line: row.line })}</dt>
                <dd>{row.text}</dd>
              </div>
            ))}
          </dl>
          {invalid.length > MAX_INVALID_SHOWN && (
            <p className="field-hint">
              {t('proxies.import.moreInvalid', { count: invalid.length - MAX_INVALID_SHOWN })}
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}

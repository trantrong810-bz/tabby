import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { VideoCookiesResult, VideoCookiesState } from '../../../shared/videos'
import { ChoiceGroup } from './ChoiceGroup'
import { Dialog } from './Dialog'
import { Field } from './Field'

export interface VideoCookiesDialogProps {
  url: string
  /** Tên miền của trang. */
  site: string
  accounts: VideoCookiesState['accounts']
  onSaved: (state: VideoCookiesState) => void
  onClose: () => void
}

type Source = 'account' | 'paste'
type Problem = 'invalid' | 'noneInAccount' | 'noneInText' | 'failed'

/** Lấy cookie của trang: từ một tài khoản trong Tabby, dán, hoặc mở file. */
export function VideoCookiesDialog({
  url,
  site,
  accounts,
  onSaved,
  onClose,
}: VideoCookiesDialogProps) {
  const { t } = useTranslation()
  const [source, setSource] = useState<Source>(accounts.length > 0 ? 'account' : 'paste')
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 0)
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const pasting = source === 'paste'

  const save = async (call: () => Promise<VideoCookiesResult | null>): Promise<void> => {
    if (busy) return
    setBusy(true)
    setProblem(null)
    try {
      const result = await call()
      if (result === null) return
      if (result.ok) onSaved(result.state)
      else if (result.reason === 'invalid') setProblem('invalid')
      else setProblem(pasting ? 'noneInText' : 'noneInAccount')
    } catch {
      setProblem('failed')
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (!pasting) void save(() => window.api.saveVideoCookiesFromAccount(url, accountId))
    else if (pasted.trim() !== '') void save(() => window.api.saveVideoCookies(url, pasted))
  }
  // Đang lưu thì chờ xong, để không bật cookie sau khi đã bỏ.
  const close = (): void => {
    if (!busy) onClose()
  }

  return (
    <Dialog
      title={t('videos.cookie.title', { site })}
      onClose={close}
      onSubmit={submit}
      bodyClassName="form-fields"
      footer={
        <>
          <button type="button" className="btn" onClick={close}>
            {t('common.cancel')}
          </button>
          {pasting && (
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => void save(() => window.api.saveVideoCookiesFile(url))}
            >
              {t('videos.cookie.openFile')}
            </button>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            aria-busy={busy || undefined}
            disabled={busy || (pasting && pasted.trim() === '')}
          >
            {t('videos.cookie.save')}
          </button>
        </>
      }
    >
      {accounts.length > 0 && (
        <div className="video-cookie-source">
          <ChoiceGroup<Source>
            label={t('videos.cookie.source')}
            value={source}
            onChange={(next) => {
              setSource(next)
              setProblem(null)
            }}
            options={[
              { id: 'account', label: t('videos.cookie.fromAccount') },
              { id: 'paste', label: t('videos.cookie.fromPaste') },
            ]}
          />
        </div>
      )}
      {pasting ? (
        <Field
          id="video-cookie-paste"
          label={t('videos.cookie.paste')}
          hint={t('videos.cookie.pasteHint', { site })}
        >
          <textarea
            className="input cookie-paste"
            value={pasted}
            rows={8}
            spellCheck={false}
            autoComplete="off"
            placeholder={t('videos.cookie.pastePlaceholder')}
            onChange={(event) => {
              setPasted(event.target.value)
              setProblem(null)
            }}
          />
        </Field>
      ) : (
        <Field
          id="video-cookie-account"
          label={t('videos.cookie.account', { site })}
          hint={t('videos.cookie.accountHint', { site })}
        >
          <select
            value={accountId}
            onChange={(event) => {
              setAccountId(Number(event.target.value))
              setProblem(null)
            }}
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </Field>
      )}
      <p className="notice notice-warning">{t('videos.cookie.warning')}</p>
      {problem && (
        <p className="field-error" role="alert">
          {t(`videos.cookie.problem.${problem}`, { site })}
        </p>
      )}
    </Dialog>
  )
}

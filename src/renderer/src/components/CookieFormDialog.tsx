import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { CookieRecord, CookieSameSite } from '../../../shared/types'
import { cookieErrorText } from '../cookie-list'
import type { CookieItem } from '../cookie-source'
import { Dialog } from './Dialog'
import { Field } from './Field'

export interface CookieFormDialogProps {
  /** Cookie đang sửa; null = thêm mới. */
  item: CookieItem | null
  /** Trang đang xem: tên miền và Secure mặc định khi thêm; '' nếu không có trang. */
  pageUrl: string
  /** Lưu; ném lỗi thì form ở lại và báo. */
  onSave: (cookie: CookieRecord) => Promise<void>
  onClose: () => void
}

interface Draft {
  name: string
  value: string
  domain: string
  path: string
  /** true = cả tên miền con (domain có dấu chấm đầu). */
  subdomains: boolean
  secure: boolean
  httpOnly: boolean
  sameSite: CookieSameSite
  session: boolean
  /** `YYYY-MM-DDTHH:mm` theo giờ máy. */
  expires: string
}

const SAME_SITES: CookieSameSite[] = ['unspecified', 'no_restriction', 'lax', 'strict']
const DAY_S = 24 * 60 * 60

function hostOf(url: string): string {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname : ''
  } catch {
    return ''
  }
}

function toLocalInput(seconds: number): string {
  const d = new Date(seconds * 1000)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function toDraft(c: CookieItem): Draft {
  return {
    name: c.name,
    value: c.value,
    domain: c.domain.replace(/^\./, ''),
    path: c.path,
    subdomains: !c.hostOnly,
    secure: c.secure,
    httpOnly: c.httpOnly,
    sameSite: c.sameSite,
    session: c.session,
    expires: c.expirationDate !== undefined ? toLocalInput(c.expirationDate) : '',
  }
}

function newDraft(pageUrl: string): Draft {
  return {
    name: '',
    value: '',
    domain: hostOf(pageUrl),
    path: '/',
    subdomains: false,
    secure: pageUrl === '' || pageUrl.startsWith('https:'),
    httpOnly: false,
    sameSite: 'lax',
    session: true,
    expires: '',
  }
}

function fromDraft(d: Draft): CookieRecord {
  const domain = d.domain.trim().replace(/^\./, '')
  const out: CookieRecord = {
    name: d.name.trim(),
    value: d.value,
    domain: d.subdomains ? `.${domain}` : domain,
    hostOnly: !d.subdomains,
    path: d.path.trim() || '/',
    secure: d.secure,
    httpOnly: d.httpOnly,
    sameSite: d.sameSite,
    session: d.session,
  }
  if (!d.session) {
    const ms = new Date(d.expires).getTime()
    out.expirationDate = Number.isFinite(ms) ? Math.floor(ms / 1000) : NaN
  }
  return out
}

export function CookieFormDialog({ item, pageUrl, onSave, onClose }: CookieFormDialogProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<Draft>(() => (item ? toDraft(item) : newDraft(pageUrl)))
  const [itemError, setItemError] = useState<string | null>(() => item?.error ?? null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  const patch = (p: Partial<Draft>): void => setDraft((d) => ({ ...d, ...p }))

  const save = async (): Promise<void> => {
    setSaving(true)
    setItemError(null)
    setSaveFailed(false)
    try {
      await onSave(fromDraft(draft))
    } catch {
      setSaveFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void save()
  }

  const alert = saveFailed
    ? t('cookies.saveFailed')
    : itemError
      ? cookieErrorText(t, itemError)
      : null

  return (
    <Dialog
      title={item ? t('cookies.editTitle') : t('cookies.addTitle')}
      onClose={onClose}
      onSubmit={submit}
      noValidate
      bodyClassName="form-fields"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {t('common.save')}
          </button>
        </>
      }
    >
      {alert && (
        <p className="notice notice-error" role="alert">
          {alert}
        </p>
      )}
      <Field id="cookie-name" label={t('cookies.name')}>
        <input
          id="cookie-name"
          className="input"
          value={draft.name}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => patch({ name: e.target.value })}
        />
      </Field>
      <Field id="cookie-value" label={t('cookies.value')}>
        <textarea
          id="cookie-value"
          className="input cookie-value-input"
          value={draft.value}
          spellCheck={false}
          rows={3}
          onChange={(e) => patch({ value: e.target.value })}
        />
      </Field>
      <Field id="cookie-domain" label={t('cookies.domain')}>
        <input
          id="cookie-domain"
          className="input"
          value={draft.domain}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => patch({ domain: e.target.value })}
        />
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={draft.subdomains}
          onChange={(e) => patch({ subdomains: e.target.checked })}
        />
        {t('cookies.subdomains')}
      </label>
      <Field id="cookie-path" label={t('cookies.path')}>
        <input
          id="cookie-path"
          className="input"
          value={draft.path}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => patch({ path: e.target.value })}
        />
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={draft.session}
          onChange={(e) =>
            setDraft((d) => ({
              ...d,
              session: e.target.checked,
              expires:
                !e.target.checked && d.expires === ''
                  ? toLocalInput(Date.now() / 1000 + 30 * DAY_S)
                  : d.expires,
            }))
          }
        />
        {t('cookies.session')}
      </label>
      {!draft.session && (
        <Field id="cookie-expires" label={t('cookies.expires')}>
          <input
            id="cookie-expires"
            className="input"
            type="datetime-local"
            value={draft.expires}
            onChange={(e) => patch({ expires: e.target.value })}
          />
        </Field>
      )}
      <Field id="cookie-sameSite" label={t('cookies.sameSite')}>
        <select
          id="cookie-sameSite"
          className="input"
          value={draft.sameSite}
          onChange={(e) => patch({ sameSite: e.target.value as CookieSameSite })}
        >
          {SAME_SITES.map((s) => (
            <option key={s} value={s}>
              {t(`cookies.sameSiteOption.${s}`)}
            </option>
          ))}
        </select>
      </Field>
      <label className="check">
        <input
          type="checkbox"
          checked={draft.secure}
          onChange={(e) => patch({ secure: e.target.checked })}
        />
        {t('cookies.secure')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={draft.httpOnly}
          onChange={(e) => patch({ httpOnly: e.target.checked })}
        />
        {t('cookies.httpOnly')}
      </label>
    </Dialog>
  )
}

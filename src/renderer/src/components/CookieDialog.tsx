import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  CookieExportFormat,
  CookieKey,
  CookieRecord,
  CookieSameSite,
} from '../../../shared/types'
import { cookieSiteOf, filterCookies } from '../../../shared/cookies'
import { Dialog } from './Dialog'

export interface CookieDialogProps {
  accountId: number
  /** Tên đầy đủ của tài khoản (tiêu đề hộp). */
  accountName: string
  /** Địa chỉ trang đang xem: lọc mặc định theo tên miền gốc của nó. */
  pageUrl: string
  onClose: () => void
}

type View =
  { kind: 'list' } | { kind: 'edit'; draft: Draft; original: CookieKey | null } | { kind: 'import' }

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

function siteOf(url: string): string {
  try {
    return hostOf(url) === '' ? '' : cookieSiteOf(url)
  } catch {
    return ''
  }
}

function toLocalInput(seconds: number): string {
  const d = new Date(seconds * 1000)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function toDraft(c: CookieRecord): Draft {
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

const keyOf = (c: CookieRecord): CookieKey => ({
  name: c.name,
  domain: c.domain,
  path: c.path,
  secure: c.secure,
})
const rowKey = (c: CookieRecord): string => `${c.domain}\u0000${c.path}\u0000${c.name}`

/**
 * Hộp Cookie của tài khoản đang mở (chủ dự án duyệt 2026-12-21, K1 N1): xem mọi cookie, lọc theo
 * tên miền (mặc định trang đang xem), thêm/sửa/xóa, nhập JSON hoặc cookies.txt (dán hoặc file),
 * xuất ra clipboard hoặc file. Main kiểm tra lại mọi dữ liệu gửi sang.
 */
export function CookieDialog({ accountId, accountName, pageUrl, onClose }: CookieDialogProps) {
  const { t, i18n } = useTranslation()
  const [cookies, setCookies] = useState<CookieRecord[] | null>(null)
  const [filter, setFilter] = useState(() => siteOf(pageUrl))
  const [view, setView] = useState<View>({ kind: 'list' })
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const [confirmKey, setConfirmKey] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [pasted, setPasted] = useState('')
  const [busy, setBusy] = useState(false)

  const reload = useCallback((): void => {
    void window.api
      .listCookies(accountId)
      .then(setCookies)
      .catch(() => {
        setCookies([])
        setNotice({ kind: 'error', text: t('cookies.loadFailed') })
      })
  }, [accountId, t])

  useEffect(reload, [reload])

  const shown = useMemo(() => filterCookies(cookies ?? [], filter), [cookies, filter])

  const run = async (work: () => Promise<void>): Promise<void> => {
    setBusy(true)
    try {
      await work()
    } finally {
      setBusy(false)
    }
  }

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (view.kind !== 'edit') return
    void run(async () => {
      try {
        await window.api.saveCookie(accountId, fromDraft(view.draft), view.original)
        setNotice({ kind: 'success', text: t('cookies.saved') })
        setView({ kind: 'list' })
        reload()
      } catch {
        setNotice({ kind: 'error', text: t('cookies.saveFailed') })
      }
    })
  }

  const remove = (c: CookieRecord): void => {
    void run(async () => {
      try {
        await window.api.removeCookie(accountId, keyOf(c))
        setConfirmKey(null)
        reload()
      } catch {
        setNotice({ kind: 'error', text: t('cookies.removeFailed') })
      }
    })
  }

  const imported = (result: { imported: number; failed: number } | null): void => {
    if (result === null) return
    setNotice({
      kind: result.imported > 0 ? 'success' : 'error',
      text:
        result.failed > 0
          ? t('cookies.importedSome', { count: result.imported, failed: result.failed })
          : t('cookies.imported', { count: result.imported }),
    })
    setPasted('')
    setView({ kind: 'list' })
    reload()
  }

  const importText = (): void => {
    void run(async () => {
      try {
        imported(await window.api.importCookiesText(accountId, pasted))
      } catch {
        setNotice({ kind: 'error', text: t('cookies.importFailed') })
      }
    })
  }

  const importFile = (): void => {
    void run(async () => {
      try {
        imported(await window.api.importCookiesFile(accountId))
      } catch {
        setNotice({ kind: 'error', text: t('cookies.importFailed') })
      }
    })
  }

  const exportTo = (target: 'copy' | 'file', format: CookieExportFormat): void => {
    setExportOpen(false)
    void run(async () => {
      try {
        const count =
          target === 'copy'
            ? await window.api.exportCookiesText(accountId, filter, format)
            : await window.api.exportCookiesFile(accountId, filter, format)
        if (count !== null)
          setNotice({
            kind: 'success',
            text: t(target === 'copy' ? 'cookies.copied' : 'cookies.savedFile', { count }),
          })
      } catch {
        setNotice({ kind: 'error', text: t('cookies.exportFailed') })
      }
    })
  }

  const noticeEl = notice && (
    <p
      className={`notice notice-${notice.kind} cookie-notice`}
      role={notice.kind === 'error' ? 'alert' : 'status'}
    >
      {notice.text}
    </p>
  )

  if (view.kind === 'edit') {
    const d = view.draft
    const patch = (p: Partial<Draft>): void => setView({ ...view, draft: { ...d, ...p } })
    return (
      <Dialog
        title={view.original ? t('cookies.editTitle') : t('cookies.addTitle')}
        onClose={onClose}
        onSubmit={save}
        noValidate
        bodyClassName="form cookie-form"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setView({ kind: 'list' })}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {t('common.save')}
            </button>
          </>
        }
      >
        {noticeEl}
        <label>
          {t('cookies.name')}
          <input
            className="input"
            value={d.name}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          {t('cookies.value')}
          <textarea
            className="input cookie-value-input"
            value={d.value}
            spellCheck={false}
            rows={3}
            onChange={(e) => patch({ value: e.target.value })}
          />
        </label>
        <label>
          {t('cookies.domain')}
          <input
            className="input"
            value={d.domain}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => patch({ domain: e.target.value })}
          />
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={d.subdomains}
            onChange={(e) => patch({ subdomains: e.target.checked })}
          />
          {t('cookies.subdomains')}
        </label>
        <label>
          {t('cookies.path')}
          <input
            className="input"
            value={d.path}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => patch({ path: e.target.value })}
          />
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={d.session}
            onChange={(e) =>
              patch({
                session: e.target.checked,
                expires:
                  !e.target.checked && d.expires === ''
                    ? toLocalInput(Date.now() / 1000 + 30 * DAY_S)
                    : d.expires,
              })
            }
          />
          {t('cookies.session')}
        </label>
        {!d.session && (
          <label>
            {t('cookies.expires')}
            <input
              className="input"
              type="datetime-local"
              value={d.expires}
              onChange={(e) => patch({ expires: e.target.value })}
            />
          </label>
        )}
        <label>
          {t('cookies.sameSite')}
          <select
            className="input"
            value={d.sameSite}
            onChange={(e) => patch({ sameSite: e.target.value as CookieSameSite })}
          >
            {SAME_SITES.map((s) => (
              <option key={s} value={s}>
                {t(`cookies.sameSiteOption.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={d.secure}
            onChange={(e) => patch({ secure: e.target.checked })}
          />
          {t('cookies.secure')}
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={d.httpOnly}
            onChange={(e) => patch({ httpOnly: e.target.checked })}
          />
          {t('cookies.httpOnly')}
        </label>
      </Dialog>
    )
  }

  if (view.kind === 'import')
    return (
      <Dialog
        title={t('cookies.importTitle')}
        onClose={onClose}
        bodyClassName="form"
        footer={
          <>
            <button type="button" className="btn" onClick={() => setView({ kind: 'list' })}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={importFile}>
              {t('cookies.pickFile')}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || pasted.trim() === ''}
              onClick={importText}
            >
              {t('cookies.importButton')}
            </button>
          </>
        }
      >
        {noticeEl}
        <label>
          {t('cookies.paste')}
          <textarea
            className="input cookie-paste"
            value={pasted}
            rows={10}
            spellCheck={false}
            onChange={(e) => setPasted(e.target.value)}
          />
        </label>
        <p className="hint">{t('cookies.importHint')}</p>
      </Dialog>
    )

  const newDraft = (): Draft => ({
    name: '',
    value: '',
    domain: hostOf(pageUrl),
    path: '/',
    subdomains: false,
    secure: pageUrl.startsWith('https:'),
    httpOnly: false,
    sameSite: 'lax',
    session: true,
    expires: '',
  })

  const exportItems: Array<{ target: 'copy' | 'file'; format: CookieExportFormat; label: string }> =
    [
      { target: 'copy', format: 'json', label: t('cookies.copyJson') },
      { target: 'copy', format: 'netscape', label: t('cookies.copyNetscape') },
      { target: 'copy', format: 'header', label: t('cookies.copyHeader') },
      { target: 'file', format: 'json', label: t('cookies.fileJson') },
      { target: 'file', format: 'netscape', label: t('cookies.fileNetscape') },
    ]

  return (
    <Dialog
      title={t('cookies.title', { name: accountName })}
      onClose={onClose}
      bodyClassName="cookie-body"
      footer={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => setView({ kind: 'edit', draft: newDraft(), original: null })}
          >
            {t('cookies.add')}
          </button>
          <button type="button" className="btn" onClick={() => setView({ kind: 'import' })}>
            {t('cookies.import')}
          </button>
          <div className="cookie-export">
            <button
              type="button"
              className="btn"
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              disabled={busy}
              onClick={() => setExportOpen((o) => !o)}
            >
              {t('cookies.export')}
            </button>
            {exportOpen && (
              <div className="menu menu-list cookie-export-menu" role="menu">
                {exportItems.map((item) => (
                  <button
                    key={`${item.target}-${item.format}`}
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => exportTo(item.target, item.format)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {t('cookies.close')}
          </button>
        </>
      }
    >
      <div className="cookie-toolbar">
        <input
          className="input"
          type="search"
          aria-label={t('cookies.filter')}
          placeholder={t('cookies.filterPlaceholder')}
          value={filter}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="hint">
          {cookies === null ? t('cookies.loading') : t('cookies.count', { count: shown.length })}
        </span>
      </div>
      {noticeEl}
      {cookies !== null && shown.length === 0 && <p className="hint">{t('cookies.none')}</p>}
      {shown.length > 0 && (
        <div className="cookie-table-wrap">
          <table className="table cookie-table">
            <thead>
              <tr>
                <th scope="col">{t('cookies.name')}</th>
                <th scope="col">{t('cookies.value')}</th>
                <th scope="col">{t('cookies.domain')}</th>
                <th scope="col">{t('cookies.path')}</th>
                <th scope="col">{t('cookies.expires')}</th>
                <th scope="col">{t('cookies.flags')}</th>
                <th scope="col" className="col-actions">
                  <span className="sr-only">{t('accounts.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => {
                const key = rowKey(c)
                const flags = [
                  c.secure ? 'Secure' : null,
                  c.httpOnly ? 'HttpOnly' : null,
                  c.sameSite !== 'unspecified' ? t(`cookies.sameSiteShort.${c.sameSite}`) : null,
                ]
                  .filter(Boolean)
                  .join(', ')
                return (
                  <tr key={key}>
                    <td className="cookie-name">{c.name}</td>
                    <td className="cookie-value" title={c.value}>
                      {c.value}
                    </td>
                    <td>{c.domain}</td>
                    <td>{c.path}</td>
                    <td>
                      {c.session || c.expirationDate === undefined
                        ? t('cookies.sessionShort')
                        : new Date(c.expirationDate * 1000).toLocaleString(i18n.language)}
                    </td>
                    <td>{flags}</td>
                    <td className="col-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() =>
                          setView({ kind: 'edit', draft: toDraft(c), original: keyOf(c) })
                        }
                      >
                        {t('common.edit')}
                      </button>
                      {confirmKey === key ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          disabled={busy}
                          onClick={() => remove(c)}
                        >
                          {t('cookies.confirmRemove')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => setConfirmKey(key)}
                        >
                          {t('common.delete')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </Dialog>
  )
}

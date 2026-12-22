import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  CookieExportFormat,
  CookieKey,
  CookieRecord,
  CookieSameSite,
} from '../../../shared/types'
import {
  MAX_COOKIE_QUERY,
  filterCookiesBySites,
  filterCookiesByText,
  siteOfPageUrl,
} from '../../../shared/cookies'
import { Dialog } from './Dialog'
import { EmptyState } from './EmptyState'
import { Field } from './Field'
import { ChevronDownIcon } from './icons'
import { MenuList } from './MenuList'
import { SortableTh, useTableSort } from './SortableTh'

export interface CookieDialogProps {
  accountId: number
  /** Tên đầy đủ của tài khoản (tiêu đề hộp). */
  accountName: string
  /** Địa chỉ trang đang xem (tên miền mặc định khi thêm cookie). */
  pageUrl: string
  /** Các trang đang mở của tài khoản: mỗi trang là một lựa chọn ở ô lọc. */
  pages: Array<{ id: number; title: string; url: string }>
  /** Trang đang xem: được chọn sẵn. */
  activePageId: number
  onClose: () => void
  /**
   * Mở từ bảng tài khoản khi tab của tài khoản đang mở: hiện nút "Tải lại tab" để trang nhận cookie
   * mới (task 4 của docs/plans/nhap-tai-khoan.md). Không có = không hiện nút.
   */
  onReloadTab?: () => void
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

type CookieSortKey = 'name' | 'value' | 'domain' | 'path' | 'expires'
const cookieSortValue = (c: CookieRecord, key: CookieSortKey): string | number | null => {
  if (key === 'expires')
    return c.session || c.expirationDate === undefined ? null : c.expirationDate
  return c[key]
}

/**
 * Hộp Cookie của tài khoản đang mở (chủ dự án duyệt 2026-12-21, K1 N1): xem mọi cookie, lọc theo
 * tên miền (mặc định trang đang xem), tìm theo chữ trong tên, giá trị và tên miền, thêm/sửa/xóa,
 * nhập JSON hoặc cookies.txt (dán hoặc file), xuất ra clipboard hoặc file. Main kiểm tra lại mọi dữ
 * liệu gửi sang.
 */
export function CookieDialog({
  accountId,
  accountName,
  pageUrl,
  pages,
  activePageId,
  onClose,
  onReloadTab,
}: CookieDialogProps) {
  const { t, i18n } = useTranslation()
  const [cookies, setCookies] = useState<CookieRecord[] | null>(null)
  /** Trang web có tên miền (bỏ trang trống, about:, trang lỗi). */
  const webPages = useMemo(
    () => pages.map((p) => ({ ...p, site: siteOfPageUrl(p.url) })).filter((p) => p.site !== ''),
    [pages],
  )
  const [allCookies, setAllCookies] = useState(() => !webPages.some((p) => p.id === activePageId))
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set([activePageId]))
  const [pickerOpen, setPickerOpen] = useState(false)
  const pickerRef = useRef<HTMLDivElement>(null)
  const pickedPages = webPages.filter((p) => picked.has(p.id))
  /** null = mọi cookie. */
  const sites = allCookies ? null : [...new Set(pickedPages.map((p) => p.site))]
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>({ kind: 'list' })
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  /** Mở form thêm/sửa/nhập, hoặc quay về danh sách: thông báo của màn trước không còn đúng chỗ. */
  const show = (next: View): void => {
    setNotice(null)
    setView(next)
  }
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

  const shown = filterCookiesByText(filterCookiesBySites(cookies ?? [], sites), query)
  const { sort, toggle: toggleSort, sorted } = useTableSort(shown, cookieSortValue, i18n.language)
  const countFor = (list: string[] | null): number =>
    filterCookiesBySites(cookies ?? [], list).length

  useEffect(() => {
    if (!pickerOpen) return
    const close = (event: MouseEvent): void => {
      if (!pickerRef.current?.contains(event.target as Node)) setPickerOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [pickerOpen])

  const togglePage = (id: number): void => {
    const next = new Set(allCookies ? [] : picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setAllCookies(false)
    setPicked(next)
  }
  const allPagesPicked =
    !allCookies && webPages.length > 0 && webPages.every((p) => picked.has(p.id))
  const somePagesPicked = !allCookies && pickedPages.length > 0
  const toggleAllPages = (): void => {
    setAllCookies(false)
    setPicked(allPagesPicked ? new Set([activePageId]) : new Set(webPages.map((p) => p.id)))
  }
  const pickerLabel = allCookies
    ? t('cookies.allCookies')
    : pickedPages.length === 0
      ? t('cookies.noPage')
      : pickedPages.length === 1
        ? `${pickedPages[0]!.title || pickedPages[0]!.site} - ${pickedPages[0]!.site}`
        : t('cookies.pagesMore', {
            first: `${pickedPages[0]!.title || pickedPages[0]!.site} - ${pickedPages[0]!.site}`,
            count: pickedPages.length - 1,
          })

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
            ? await window.api.exportCookiesText(accountId, sites, format, query)
            : await window.api.exportCookiesFile(accountId, sites, format, query)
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
        key="edit"
        title={view.original ? t('cookies.editTitle') : t('cookies.addTitle')}
        // Esc và nút X lùi về danh sách như nút Hủy, không đóng cả hộp Cookie (đợt 4, mục 8).
        onClose={() => show({ kind: 'list' })}
        onSubmit={save}
        noValidate
        bodyClassName="form-fields cookie-form"
        footer={
          <>
            <button type="button" className="btn" onClick={() => show({ kind: 'list' })}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {t('common.save')}
            </button>
          </>
        }
      >
        {noticeEl}
        <Field id="cookie-name" label={t('cookies.name')}>
          <input
            className="input"
            value={d.name}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => patch({ name: e.target.value })}
          />
        </Field>
        <Field id="cookie-value" label={t('cookies.value')}>
          <textarea
            className="input cookie-value-input"
            value={d.value}
            spellCheck={false}
            rows={3}
            onChange={(e) => patch({ value: e.target.value })}
          />
        </Field>
        <Field id="cookie-domain" label={t('cookies.domain')}>
          <input
            className="input"
            value={d.domain}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => patch({ domain: e.target.value })}
          />
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={d.subdomains}
            onChange={(e) => patch({ subdomains: e.target.checked })}
          />
          {t('cookies.subdomains')}
        </label>
        <Field id="cookie-path" label={t('cookies.path')}>
          <input
            className="input"
            value={d.path}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => patch({ path: e.target.value })}
          />
        </Field>
        <label className="check">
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
          <Field id="cookie-expires" label={t('cookies.expires')}>
            <input
              className="input"
              type="datetime-local"
              value={d.expires}
              onChange={(e) => patch({ expires: e.target.value })}
            />
          </Field>
        )}
        <Field id="cookie-sameSite" label={t('cookies.sameSite')}>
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
        </Field>
        <label className="check">
          <input
            type="checkbox"
            checked={d.secure}
            onChange={(e) => patch({ secure: e.target.checked })}
          />
          {t('cookies.secure')}
        </label>
        <label className="check">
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
        key="import"
        title={t('cookies.importTitle')}
        onClose={() => show({ kind: 'list' })}
        bodyClassName="form-fields"
        footer={
          <>
            <button type="button" className="btn" onClick={() => show({ kind: 'list' })}>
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
        <Field id="cookie-paste" label={t('cookies.paste')} hint={t('cookies.importHint')}>
          <textarea
            className="input cookie-paste"
            value={pasted}
            rows={10}
            spellCheck={false}
            onChange={(e) => setPasted(e.target.value)}
          />
        </Field>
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
      key="list"
      title={t('cookies.title', { name: accountName })}
      onClose={onClose}
      bodyClassName="cookie-body"
      footer={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => show({ kind: 'edit', draft: newDraft(), original: null })}
          >
            {t('cookies.add')}
          </button>
          <button type="button" className="btn" onClick={() => show({ kind: 'import' })}>
            {t('cookies.import')}
          </button>
          <div className="cookie-export">
            <button
              type="button"
              className="btn"
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              disabled={busy || shown.length === 0}
              onClick={() => setExportOpen((o) => !o)}
            >
              {t('cookies.export')}
            </button>
            {exportOpen && (
              <MenuList
                className="menu cookie-export-menu"
                onClose={() => setExportOpen(false)}
                items={exportItems.map((item) => ({
                  label: item.label,
                  onSelect: () => exportTo(item.target, item.format),
                }))}
              />
            )}
          </div>
          {onReloadTab && (
            <button
              type="button"
              className="btn"
              title={t('accounts.reloadTabHint')}
              onClick={onReloadTab}
            >
              {t('accounts.reloadTab')}
            </button>
          )}
          {/* Đóng là nút phụ: hộp này để xem, không có thao tác chính (6A, rà soát giao diện đợt 3). */}
          <button type="button" className="btn" onClick={onClose}>
            {t('cookies.close')}
          </button>
        </>
      }
    >
      <div className="cookie-toolbar">
        <input
          type="search"
          className="input cookie-search"
          aria-label={t('cookies.search')}
          placeholder={t('cookies.searchPlaceholder')}
          maxLength={MAX_COOKIE_QUERY}
          spellCheck={false}
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(event) => {
            // Esc xóa chữ trước, chỉ đóng hộp thoại khi ô đã trống.
            if (event.key === 'Escape' && query !== '') {
              event.preventDefault()
              event.stopPropagation()
              setQuery('')
            }
          }}
        />
        <div
          className="cookie-picker"
          ref={pickerRef}
          onKeyDown={(event) => {
            // Esc đóng danh sách, không đóng cả hộp thoại.
            if (event.key === 'Escape' && pickerOpen) {
              event.preventDefault()
              event.stopPropagation()
              setPickerOpen(false)
            }
          }}
        >
          <button
            type="button"
            className="btn cookie-picker-button"
            aria-label={`${t('cookies.filter')}: ${pickerLabel}`}
            aria-haspopup="menu"
            aria-expanded={pickerOpen}
            onClick={() => setPickerOpen((o) => !o)}
          >
            <span className="cookie-picker-label">{pickerLabel}</span>
            <ChevronDownIcon />
          </button>
          {pickerOpen && (
            <div
              className="menu menu-list cookie-picker-menu"
              role="menu"
              aria-label={t('cookies.filter')}
            >
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={allCookies}
                className="menu-item cookie-picker-item"
                onClick={() => setAllCookies((v) => !v)}
              >
                <span>{t('cookies.allCookies')}</span>
                <span className="cookie-picker-count">{countFor(null)}</span>
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={allPagesPicked ? true : somePagesPicked ? 'mixed' : false}
                className="menu-item cookie-picker-item"
                onClick={toggleAllPages}
              >
                <span>{t('cookies.allPages')}</span>
                <span className="cookie-picker-count">
                  {countFor([...new Set(webPages.map((p) => p.site))])}
                </span>
              </button>
              <div className="menu-separator" role="separator" />
              {webPages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={!allCookies && picked.has(p.id)}
                  className="menu-item cookie-picker-item"
                  aria-label={`${p.title || p.site} - ${p.site}, ${t('cookies.count', { count: countFor([p.site]) })}`}
                  onClick={() => togglePage(p.id)}
                >
                  <span className="cookie-picker-title">{p.title || p.site}</span>
                  <span className="cookie-picker-site">{p.site}</span>
                  <span className="cookie-picker-count">{countFor([p.site])}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <span className="hint">
          {cookies === null ? t('cookies.loading') : t('cookies.count', { count: shown.length })}
        </span>
      </div>
      {noticeEl}
      {cookies !== null &&
        shown.length === 0 &&
        (cookies.length === 0 ? (
          <EmptyState title={t('cookies.emptyTitle')} hint={t('cookies.emptyHint')} />
        ) : (
          <EmptyState title={t('cookies.none')} />
        ))}
      {shown.length > 0 && (
        <div className="cookie-table-wrap">
          <table className="table cookie-table">
            <thead>
              <tr>
                <SortableTh sortKey="name" sort={sort} onSort={toggleSort}>
                  {t('cookies.name')}
                </SortableTh>
                <SortableTh sortKey="value" sort={sort} onSort={toggleSort}>
                  {t('cookies.value')}
                </SortableTh>
                <SortableTh sortKey="domain" sort={sort} onSort={toggleSort}>
                  {t('cookies.domain')}
                </SortableTh>
                <SortableTh sortKey="path" sort={sort} onSort={toggleSort}>
                  {t('cookies.path')}
                </SortableTh>
                <SortableTh sortKey="expires" sort={sort} onSort={toggleSort}>
                  {t('cookies.expires')}
                </SortableTh>
                <th scope="col">{t('cookies.flags')}</th>
                <th scope="col" className="col-actions">
                  <span className="sr-only">{t('accounts.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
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
                          show({ kind: 'edit', draft: toDraft(c), original: keyOf(c) })
                        }
                      >
                        {t('common.edit')}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        disabled={busy}
                        onClick={() => remove(c)}
                      >
                        {t('common.delete')}
                      </button>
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

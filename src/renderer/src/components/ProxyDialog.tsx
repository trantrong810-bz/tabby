import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  ProxyCheckResult,
  ProxyInput,
  ProxyProtocol,
  ProxyServer,
} from '../../../shared/types'
import { validateProxyInput } from '../../../shared/proxies'
import { ValidationError } from '../../../shared/validation'
import { collectFieldErrors } from '../field-errors'
import { Dialog } from './Dialog'
import { PasswordInput } from './PasswordInput'

export interface ProxyDialogProps {
  /** Có thì là sửa, không thì là thêm. */
  proxy?: ProxyServer
  onClose: () => void
  /** Đã lưu (App/màn tự tải lại qua sự kiện đổi proxy). */
  onSaved: (proxy: ProxyServer) => void
}

const PROTOCOLS: { value: ProxyProtocol; label: string }[] = [
  { value: 'http', label: 'HTTP' },
  { value: 'https', label: 'HTTPS' },
  { value: 'socks5', label: 'SOCKS5' },
]

type Field = 'name' | 'host' | 'port' | 'username' | 'password' | 'notes' | 'expiresOn'
type Problem = { field: Field | null; key: string }

/** Lỗi từ main có dạng "...ValidationError: host: ...". */
function problemFrom(err: unknown): Problem {
  const message = err instanceof Error ? err.message : String(err)
  if (/already exists/.test(message)) return { field: 'host', key: 'proxies.form.duplicate' }
  const field =
    err instanceof ValidationError ? err.field : /ValidationError: (\w+):/.exec(message)?.[1]
  if (
    field === 'host' ||
    field === 'port' ||
    field === 'name' ||
    field === 'notes' ||
    field === 'expiresOn'
  )
    return { field, key: `proxies.form.errors.${field}` }
  if (field === 'username' || field === 'password')
    return { field, key: 'proxies.form.errors.credentials' }
  return { field: null, key: 'form.errorGeneric' }
}

/**
 * Hộp thêm/sửa một proxy (mẫu chủ dự án duyệt 2026-12-21): lưới 2 cột, ghi chú cao 4 dòng, nút
 * Kiểm tra bên trái footer. Khi sửa, ô mật khẩu hiện chấm cho mật khẩu đã lưu (bấm nút mắt để
 * main gửi mật khẩu), không đụng vào thì giữ mật khẩu cũ, xoá trống thì bỏ mật khẩu.
 */
export function ProxyDialog({ proxy, onClose, onSaved }: ProxyDialogProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(proxy?.name ?? '')
  const [protocol, setProtocol] = useState<ProxyProtocol>(proxy?.protocol ?? 'http')
  const [host, setHost] = useState(proxy?.host ?? '')
  const [port, setPort] = useState(proxy ? String(proxy.port) : '')
  const [username, setUsername] = useState(proxy?.username ?? '')
  const [password, setPassword] = useState<string | null>(proxy?.hasPassword ? null : '')
  const [notes, setNotes] = useState(proxy?.notes ?? '')
  const [expiresOn, setExpiresOn] = useState(proxy?.expiresOn ?? '')
  const [problems, setProblems] = useState<Problem[]>([])
  const [busy, setBusy] = useState<'save' | 'test' | null>(null)
  const [check, setCheck] = useState<ProxyCheckResult | null>(null)

  /** Dữ liệu gửi main; sai thì báo lỗi dưới ô và trả null. */
  const build = (): ProxyInput | null => {
    const raw: Record<string, unknown> = {
      name,
      protocol,
      host,
      port: port.trim() === '' ? NaN : Number(port),
      username,
      notes,
      expiresOn: expiresOn === '' ? null : expiresOn,
    }
    // null = chưa đụng tới mật khẩu đã lưu (bỏ khỏi dữ liệu); '' = bỏ mật khẩu.
    if (password !== null) raw.password = password === '' ? null : password
    try {
      return validateProxyInput(raw)
    } catch (err) {
      // Báo hết các ô sai cùng lúc, không chỉ ô đầu (rà soát giao diện đợt 3, mục 18).
      const fields = collectFieldErrors(validateProxyInput, raw, {
        name: { name: '' },
        host: { host: 'proxy.vn' },
        port: { port: 8080 },
        username: { username: '', password: null },
        password: { username: '', password: null },
        notes: { notes: '' },
        expiresOn: { expiresOn: null },
      })
      setProblems(
        fields.length > 0
          ? fields.map((field) => problemFrom(new ValidationError(field, 'invalid')))
          : [problemFrom(err)],
      )
      return null
    }
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy) return
    const input = build()
    if (!input) return
    setBusy('save')
    setProblems([])
    try {
      const saved = proxy
        ? await window.api.updateProxy(proxy.id, input)
        : await window.api.createProxy(input)
      onSaved(saved)
    } catch (err) {
      setProblems([problemFrom(err)])
      setBusy(null)
    }
  }

  const test = async (): Promise<void> => {
    if (busy) return
    const input = build()
    if (!input) return
    setBusy('test')
    setProblems([])
    setCheck(null)
    try {
      setCheck(await window.api.testProxy(input, proxy?.id ?? null))
    } catch (err) {
      setProblems([problemFrom(err)])
    } finally {
      setBusy(null)
    }
  }

  const problemFor = (field: Field): Problem | undefined => problems.find((p) => p.field === field)
  const errorFor = (field: Field) => {
    const problem = problemFor(field)
    return problem ? (
      <p className="field-error" id={`proxy-${field}-error`} role="alert">
        {t(problem.key)}
      </p>
    ) : null
  }
  const invalid = (field: Field) =>
    problemFor(field) ? { 'aria-invalid': true, 'aria-describedby': `proxy-${field}-error` } : {}

  return (
    <Dialog
      title={proxy ? t('proxies.form.editTitle', { name: proxy.name }) : t('proxies.form.addTitle')}
      onClose={onClose}
      onSubmit={(e) => void submit(e)}
      noValidate
      footer={
        <>
          <button
            type="button"
            className="btn proxy-test-button"
            disabled={busy !== null}
            aria-busy={busy === 'test' || undefined}
            onClick={() => void test()}
          >
            {busy === 'test' ? t('proxies.checking') : t('proxies.check')}
          </button>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy !== null}
            aria-busy={busy === 'save' || undefined}
          >
            {proxy ? t('common.save') : t('proxies.form.add')}
          </button>
        </>
      }
    >
      <div className="proxy-form-grid">
        <div className="field span-2">
          <label className="field-label" htmlFor="proxy-name">
            {t('proxies.form.name')} <span className="optional">{t('proxies.form.optional')}</span>
          </label>
          <input
            id="proxy-name"
            className="input"
            value={name}
            maxLength={100}
            autoComplete="off"
            spellCheck={false}
            {...invalid('name')}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="field-hint">{t('proxies.form.nameHint')}</p>
          {errorFor('name')}
        </div>
        <div className="field">
          <label className="field-label" htmlFor="proxy-protocol">
            {t('proxies.form.protocol')}
          </label>
          <select
            id="proxy-protocol"
            className="input"
            value={protocol}
            onChange={(e) => setProtocol(e.target.value as ProxyProtocol)}
          >
            {PROTOCOLS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="proxy-expiresOn">
            {t('proxies.form.expiresOn')}{' '}
            <span className="optional">{t('proxies.form.optional')}</span>
          </label>
          <input
            id="proxy-expiresOn"
            className="input"
            type="date"
            min="2000-01-01"
            max="2100-12-31"
            value={expiresOn}
            {...invalid('expiresOn')}
            aria-describedby={
              problemFor('expiresOn') ? 'proxy-expiresOn-error' : 'proxy-expiresOn-hint'
            }
            onChange={(e) => setExpiresOn(e.target.value)}
          />
          <div className="field-extra">
            {errorFor('expiresOn') ?? (
              <p className="field-hint" id="proxy-expiresOn-hint">
                {t('proxies.form.expiresHint')}
              </p>
            )}
          </div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="proxy-host">
            {t('proxies.form.host')}
          </label>
          <input
            id="proxy-host"
            className="input"
            value={host}
            autoComplete="off"
            spellCheck={false}
            {...invalid('host')}
            onChange={(e) => setHost(e.target.value)}
          />
          <div className="field-extra">{errorFor('host')}</div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="proxy-port">
            {t('proxies.form.port')}
          </label>
          <input
            id="proxy-port"
            className="input"
            inputMode="numeric"
            value={port}
            autoComplete="off"
            {...invalid('port')}
            onChange={(e) => setPort(e.target.value)}
          />
          <div className="field-extra">{errorFor('port')}</div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="proxy-username">
            {t('proxies.form.username')}{' '}
            <span className="optional">{t('proxies.form.optional')}</span>
          </label>
          <input
            id="proxy-username"
            className="input"
            value={username}
            autoComplete="off"
            spellCheck={false}
            {...invalid('username')}
            onChange={(e) => setUsername(e.target.value)}
          />
          <div className="field-extra">{errorFor('username')}</div>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="proxy-password">
            {t('proxies.form.password')}{' '}
            <span className="optional">{t('proxies.form.optional')}</span>
          </label>
          <PasswordInput
            id="proxy-password"
            className="input"
            value={password}
            onChange={setPassword}
            onReveal={proxy ? () => window.api.revealProxyPassword(proxy.id) : undefined}
            {...invalid('password')}
          />
          <div className="field-extra">{errorFor('password')}</div>
        </div>
        <div className="field span-2">
          <label className="field-label" htmlFor="proxy-notes">
            {t('proxies.form.notes')} <span className="optional">{t('proxies.form.optional')}</span>
          </label>
          <textarea
            id="proxy-notes"
            className="input proxy-notes"
            rows={4}
            value={notes}
            maxLength={2000}
            {...invalid('notes')}
            onChange={(e) => setNotes(e.target.value)}
          />
          {errorFor('notes')}
        </div>
        {check && (
          <p
            className={`notice span-2 ${check.ok ? 'notice-success' : 'notice-error'}`}
            role={check.ok ? 'status' : 'alert'}
          >
            {check.ok
              ? t('proxies.checkOk', { ip: check.exitIp ?? '?', ms: check.latencyMs ?? '?' })
              : t('proxies.checkFailed', { reason: check.error ?? '?' })}
            {check.ok && proxy && proxy.accountCount > 0
              ? ` ${t('proxies.form.usedBy', { count: proxy.accountCount })}`
              : ''}
          </p>
        )}
        {problems
          .filter((p) => p.field === null)
          .map((p) => (
            <p key={p.key} className="notice notice-error span-2" role="alert">
              {t(p.key)}
            </p>
          ))}
      </div>
    </Dialog>
  )
}

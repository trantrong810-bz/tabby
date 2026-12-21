import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  Account,
  AccountLifecyclePatch,
  AccountSecretsPatch,
  AccountType,
  ProxyServer,
  TabLifecycleSettings,
} from '../../../shared/types'
import { validateTotpSecret } from '../../../shared/validation'
import { Dialog } from './Dialog'
import { fieldFromError, type FormField } from './form-error'
import { ChevronRightIcon } from './icons'

const ADVANCED_FIELDS: FormField[] = ['notes', 'tags', 'sleepAfterMinutes', 'closeAfterMinutes']

interface AccountFormProps {
  types: AccountType[]
  /** Loại chọn sẵn khi thêm. */
  typeId?: number
  /** Có thì là sửa (không đổi được loại), không thì là thêm. */
  account?: Account
  /** Danh sách proxy dùng chung (ô Proxy). */
  proxies?: ProxyServer[]
  onDone: () => void
  onCancel: () => void
}

export function AccountForm({
  types,
  typeId,
  account,
  proxies = [],
  onDone,
  onCancel,
}: AccountFormProps) {
  const { t } = useTranslation()
  const [label, setLabel] = useState(account?.label ?? '')
  const [username, setUsername] = useState(account?.username ?? '')
  const [notes, setNotes] = useState(account?.notes ?? '')
  const [tagsInput, setTagsInput] = useState((account?.tags ?? []).join(', '))
  const [password, setPassword] = useState('')
  const [totpSecret, setTotpSecret] = useState('')
  const [clearPassword, setClearPassword] = useState(false)
  const [clearTotp, setClearTotp] = useState(false)
  const [selectedTypeId, setSelectedTypeId] = useState(
    account?.typeId ?? typeId ?? types[0]?.id ?? 0,
  )
  const [proxyId, setProxyId] = useState<number | null>(account?.proxyId ?? null)
  const [alwaysOn, setAlwaysOn] = useState(account?.alwaysOn ?? false)
  const [sleepAfter, setSleepAfter] = useState(
    account?.sleepAfterMinutes == null ? '' : String(account.sleepAfterMinutes),
  )
  const [closeAfter, setCloseAfter] = useState(
    account?.closeAfterMinutes == null ? '' : String(account.closeAfterMinutes),
  )
  const [defaults, setDefaults] = useState<TabLifecycleSettings | null>(null)
  const [error, setError] = useState<{ field: FormField | null } | null>(null)
  const [saving, setSaving] = useState(false)
  /** Báo lỗi một ô; ô trong mục Nâng cao thì mở mục đó để thấy lỗi. */
  const fail = (field: FormField | null): void => {
    if (field !== null && ADVANCED_FIELDS.includes(field)) setAdvancedOpen(true)
    setError({ field })
  }
  // Mục "Nâng cao" (ghi chú, nhãn, proxy, tab) thu gọn để hộp ngắn; mở sẵn khi tài khoản đã có giá trị ở đó.
  const [advancedOpen, setAdvancedOpen] = useState(
    Boolean(
      account &&
      (account.notes !== '' ||
        account.tags.length > 0 ||
        account.proxyId !== null ||
        account.alwaysOn ||
        account.sleepAfterMinutes !== null ||
        account.closeAfterMinutes !== null),
    ),
  )

  useEffect(() => {
    let cancelled = false
    void window.api
      .getTabLifecycle()
      .then((s) => {
        if (!cancelled) setDefaults(s)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  /** '' = theo Cài đặt chung (null); số nguyên trong [min, 129600]; sai thì undefined. */
  const minutes = (text: string, min: number): number | null | undefined => {
    const s = text.trim()
    if (s === '') return null
    const n = Number(s)
    return Number.isInteger(n) && n >= min && n <= 129_600 ? n : undefined
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (totpSecret.trim() !== '') {
      try {
        validateTotpSecret(totpSecret)
      } catch {
        fail('totpSecret')
        return
      }
    }
    const sleepAfterMinutes = minutes(sleepAfter, 1)
    if (sleepAfterMinutes === undefined) {
      fail('sleepAfterMinutes')
      return
    }
    const closeAfterMinutes = minutes(closeAfter, 2)
    const effectiveSleep = sleepAfterMinutes ?? defaults?.sleepAfterMinutes ?? 0
    if (
      closeAfterMinutes === undefined ||
      (closeAfterMinutes !== null && closeAfterMinutes <= effectiveSleep)
    ) {
      fail('closeAfterMinutes')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const tags = tagsInput
        .split(',')
        .map((tag) => tag.trim())
        .filter((tag) => tag !== '')
      const data = { label, username, notes, tags }
      let accountId: number
      if (account) {
        await window.api.updateAccount(account.id, data)
        accountId = account.id
      } else {
        const created = await window.api.createAccount({ typeId: selectedTypeId, ...data })
        accountId = created.id
      }
      const secrets: AccountSecretsPatch = {}
      if (password !== '') secrets.password = password
      else if (clearPassword) secrets.password = null
      if (totpSecret.trim() !== '') secrets.totpSecret = totpSecret
      else if (clearTotp) secrets.totpSecret = null
      if (Object.keys(secrets).length > 0) await window.api.setAccountSecrets(accountId, secrets)
      const lifecycle: AccountLifecyclePatch = {}
      if (alwaysOn !== (account?.alwaysOn ?? false)) lifecycle.alwaysOn = alwaysOn
      if (sleepAfterMinutes !== (account?.sleepAfterMinutes ?? null))
        lifecycle.sleepAfterMinutes = sleepAfterMinutes
      if (closeAfterMinutes !== (account?.closeAfterMinutes ?? null))
        lifecycle.closeAfterMinutes = closeAfterMinutes
      if (Object.keys(lifecycle).length > 0)
        await window.api.setAccountLifecycle(accountId, lifecycle)
      if (proxyId !== (account?.proxyId ?? null))
        await window.api.updateAccounts([accountId], { proxyId })
      onDone()
    } catch (err) {
      fail(fieldFromError(err))
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (field: FormField) =>
    error?.field === field ? (
      <p className="field-error" role="alert">
        {t(`form.errors.${field}`)}
      </p>
    ) : null

  return (
    <Dialog
      title={account ? t('account.editTitle') : t('account.addTitle')}
      onClose={onCancel}
      onSubmit={(e) => void submit(e)}
      noValidate
      bodyClassName="form"
      footer={
        <>
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {t('common.save')}
          </button>
        </>
      }
    >
      <label>
        {t('form.label')}
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={100}
          autoComplete="off"
        />
      </label>
      {fieldError('label')}
      <label>
        {t('form.username')}
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          maxLength={200}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      {fieldError('username')}
      <label>
        {t('form.password')}
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          maxLength={1000}
        />
      </label>
      {fieldError('password')}
      {account?.hasPassword && <p className="hint">{t('form.passwordSaved')}</p>}
      {account?.hasPassword && (
        <label className="inline">
          <input
            type="checkbox"
            checked={clearPassword}
            onChange={(e) => setClearPassword(e.target.checked)}
          />
          {t('form.clearPassword')}
        </label>
      )}
      <label>
        {t('form.totpSecret')}
        <input
          value={totpSecret}
          onChange={(e) => setTotpSecret(e.target.value)}
          placeholder={t('form.totpPlaceholder')}
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      {fieldError('totpSecret')}
      {account?.hasTotp && <p className="hint">{t('form.totpSaved')}</p>}
      {account?.hasTotp && (
        <label className="inline">
          <input
            type="checkbox"
            checked={clearTotp}
            onChange={(e) => setClearTotp(e.target.checked)}
          />
          {t('form.clearTotp')}
        </label>
      )}
      {!account && (
        <label>
          {t('form.type')}
          <select
            value={selectedTypeId}
            onChange={(e) => setSelectedTypeId(Number(e.target.value))}
          >
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <details
        className="form-advanced"
        open={advancedOpen}
        onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}
      >
        <summary className="disclosure">
          <ChevronRightIcon />
          {t('form.advanced')}
        </summary>
        <label>
          {t('form.notes')}
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} />
        </label>
        {fieldError('notes')}
        <label>
          {t('form.tags')}
          <input
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {fieldError('tags')}
        <label>
          {t('form.proxy')}
          <select
            value={proxyId ?? ''}
            onChange={(e) => setProxyId(e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="">{t('proxies.none')}</option>
            {proxies.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">{t('form.proxyHint')}</p>
        <fieldset className="form-section">
          <legend>{t('form.tabSection')}</legend>
          <label className="inline">
            <input
              type="checkbox"
              checked={alwaysOn}
              onChange={(e) => setAlwaysOn(e.target.checked)}
            />
            {t('form.alwaysOn')}
          </label>
          <div className="form-row">
            <label>
              {t('form.sleepAfter')}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={129_600}
                value={sleepAfter}
                placeholder={defaults ? String(defaults.sleepAfterMinutes) : ''}
                aria-invalid={error?.field === 'sleepAfterMinutes' || undefined}
                onChange={(e) => setSleepAfter(e.target.value)}
              />
            </label>
            <label>
              {t('form.closeAfter')}
              <input
                type="number"
                inputMode="numeric"
                min={2}
                max={129_600}
                value={closeAfter}
                placeholder={defaults ? String(defaults.closeAfterMinutes) : ''}
                aria-invalid={error?.field === 'closeAfterMinutes' || undefined}
                onChange={(e) => setCloseAfter(e.target.value)}
              />
            </label>
          </div>
          {fieldError('sleepAfterMinutes')}
          {fieldError('closeAfterMinutes')}
          {defaults && (
            <p className="hint">
              {t('form.idleHint', {
                sleep: defaults.sleepAfterMinutes,
                close: defaults.closeAfterMinutes,
              })}
            </p>
          )}
        </fieldset>
      </details>
      {error && error.field === null && (
        <p className="field-error" role="alert">
          {t('form.errorGeneric')}
        </p>
      )}
    </Dialog>
  )
}

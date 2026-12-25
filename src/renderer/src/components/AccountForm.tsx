import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { toCookieJson } from '../../../shared/cookies'
import type {
  Account,
  AccountLifecyclePatch,
  AccountSecretsPatch,
  AccountType,
  ProxyServer,
  TabLifecycleSettings,
} from '../../../shared/types'
import { validateAccountPatch, validateTotpSecret } from '../../../shared/validation'
import { createCookieDraft, type CookieDraft } from '../cookie-draft'
import { collectFieldErrors } from '../field-errors'
import { CookieManagerDialog } from './CookieManagerDialog'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { fieldFromError, type FormField } from './form-error'
import { proxyOptions, typeOptions } from './icon-options'
import { ChevronRightIcon } from './icons'
import { IconSelect } from './IconSelect'
import { PasswordInput } from './PasswordInput'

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
  const [nickname, setNickname] = useState(account?.nickname ?? '')
  const [username, setUsername] = useState(account?.username ?? '')
  const [notes, setNotes] = useState(account?.notes ?? '')
  const [tagsInput, setTagsInput] = useState((account?.tags ?? []).join(', '))
  const [password, setPassword] = useState<string | null>(account?.hasPassword ? null : '')
  const [totpSecret, setTotpSecret] = useState('')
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
  const [error, setError] = useState<{ fields: (FormField | null)[] } | null>(null)
  const [saving, setSaving] = useState(false)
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
  const [suggestedNickname, setSuggestedNickname] = useState('')
  const [cookieCount, setCookieCount] = useState(0)
  const [draft] = useState<CookieDraft | null>(() =>
    account ? null : createCookieDraft(setCookieCount),
  )
  const [cookiesOpen, setCookiesOpen] = useState(false)
  /** Tài khoản đã tạo nhưng bước sau (cookie, proxy…) hỏng: bấm Lưu lại thì sửa tài khoản này. */
  const [createdAccount, setCreatedAccount] = useState<Account | null>(null)
  const [cookieError, setCookieError] = useState(false)
  /** Báo lỗi một ô; ô trong mục Nâng cao thì mở mục đó để thấy lỗi. */
  const fail = (fields: (FormField | null)[]): void => {
    if (fields.some((f) => f !== null && ADVANCED_FIELDS.includes(f))) setAdvancedOpen(true)
    setError({ fields })
  }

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

  useEffect(() => {
    let cancelled = false
    void Promise.resolve()
      .then(() => window.api.suggestNickname())
      .then((name) => {
        if (!cancelled) setSuggestedNickname(name ?? '')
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

  const parseTags = (): string[] =>
    tagsInput
      .split(',')
      .map((tag) => tag.trim())
      .filter((tag) => tag !== '')

  const cancel = (): void => {
    if (createdAccount) onDone()
    else onCancel()
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    // Báo hết các ô sai cùng lúc, không dừng ở ô đầu (rà soát giao diện đợt 3, mục 18).
    const wrong = collectFieldErrors(
      validateAccountPatch,
      { nickname, username, notes, tags: parseTags() },
      {
        nickname: { nickname: '' },
        username: { username: '' },
        notes: { notes: '' },
        tags: { tags: [] },
      },
    ) as FormField[]
    if (totpSecret.trim() !== '') {
      try {
        validateTotpSecret(totpSecret)
      } catch {
        wrong.push('totpSecret')
      }
    }
    const sleepAfterMinutes = minutes(sleepAfter, 1)
    if (sleepAfterMinutes === undefined) wrong.push('sleepAfterMinutes')
    const closeAfterMinutes = minutes(closeAfter, 2)
    const effectiveSleep = sleepAfterMinutes ?? defaults?.sleepAfterMinutes ?? 0
    if (
      closeAfterMinutes === undefined ||
      (closeAfterMinutes !== null && closeAfterMinutes <= effectiveSleep)
    )
      wrong.push('closeAfterMinutes')
    if (wrong.length > 0 || sleepAfterMinutes === undefined || closeAfterMinutes === undefined) {
      fail(wrong)
      return
    }
    setSaving(true)
    setError(null)
    setCookieError(false)
    try {
      const tags = parseTags()
      const data = { nickname, username, notes, tags }
      let accountId: number
      if (account) {
        await window.api.updateAccount(account.id, data)
        accountId = account.id
      } else if (createdAccount) {
        await window.api.updateAccount(createdAccount.id, {
          ...data,
          nickname: nickname.trim() === '' ? createdAccount.nickname : nickname,
        })
        accountId = createdAccount.id
      } else {
        const created = await window.api.createAccount({ typeId: selectedTypeId, ...data })
        accountId = created.id
        setCreatedAccount(created)
      }
      const secrets: AccountSecretsPatch = {}
      if (password !== null) {
        if (password === '') {
          if (account?.hasPassword) secrets.password = null
        } else {
          secrets.password = password
        }
      }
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
      const records = draft?.cookies() ?? []
      if (records.length > 0) {
        try {
          const result = await window.api.importCookiesText(accountId, toCookieJson(records))
          if (result.failed > 0) {
            setCookieError(true)
            return
          }
        } catch {
          setCookieError(true)
          return
        }
      }
      onDone()
    } catch (err) {
      fail([fieldFromError(err)])
    } finally {
      setSaving(false)
    }
  }

  const errorText = (field: FormField): string | null =>
    error?.fields.includes(field) ? t(`form.errors.${field}`) : null

  return (
    <>
      <Dialog
        title={account ? t('account.editTitle') : t('account.addTitle')}
        onClose={cancel}
        onSubmit={(e) => void submit(e)}
        noValidate
        bodyClassName="form-fields"
        footer={
          <>
            <button type="button" className="btn" onClick={cancel}>
              {t('common.cancel')}
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {t('common.save')}
            </button>
          </>
        }
      >
        {!account && (
          <Field id="account-type" label={t('form.type')}>
            <IconSelect
              value={String(selectedTypeId)}
              options={typeOptions(types)}
              disabled={createdAccount !== null}
              onChange={(e) => setSelectedTypeId(Number(e.target.value))}
            />
          </Field>
        )}
        <Field
          id="account-nickname"
          label={t('form.nickname')}
          note={t('form.nicknameNote')}
          error={errorText('nickname')}
        >
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            placeholder={suggestedNickname}
            maxLength={100}
            autoComplete="off"
          />
        </Field>
        <fieldset className="form-section form-login">
          <legend>
            {t('form.loginGroup')} <span className="optional">{t('common.optional')}</span>
          </legend>
          {!account && (
            <>
              <div className="form-cookie">
                <span className="field-label" id="account-cookies-label">
                  {t('form.cookies')}
                </span>
                <div className="form-cookie-row">
                  <button type="button" className="btn" onClick={() => setCookiesOpen(true)}>
                    {t('form.cookiesButton')}
                  </button>
                  <span className="field-hint" role="status">
                    {t('form.cookiesCount', { count: cookieCount })}
                  </span>
                </div>
              </div>
              {cookieError && (
                <p className="field-error" role="alert">
                  {t('form.errors.cookies')}
                </p>
              )}
              <hr className="form-divider" />
            </>
          )}
          <div className="form-row">
            <Field id="account-username" label={t('form.username')} error={errorText('username')}>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                maxLength={200}
                autoComplete="off"
                spellCheck={false}
              />
            </Field>
            <Field id="account-password" label={t('form.password')} error={errorText('password')}>
              <PasswordInput
                value={password}
                onChange={setPassword}
                onReveal={account ? () => window.api.revealAccountPassword(account.id) : undefined}
                maxLength={1000}
              />
            </Field>
          </div>
          <Field
            id="account-totp"
            label={t('form.totpSecret')}
            hint={account?.hasTotp ? t('form.totpSaved') : undefined}
            error={errorText('totpSecret')}
          >
            <input
              value={totpSecret}
              onChange={(e) => setTotpSecret(e.target.value)}
              placeholder={t('form.totpPlaceholder')}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          {account?.hasTotp && (
            <label className="check">
              <input
                type="checkbox"
                checked={clearTotp}
                onChange={(e) => setClearTotp(e.target.checked)}
              />
              {t('form.clearTotp')}
            </label>
          )}
        </fieldset>
        <details
          className="form-advanced"
          open={advancedOpen}
          onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}
        >
          <summary className="disclosure">
            <ChevronRightIcon />
            {t('form.advanced')}
          </summary>
          <Field id="account-notes" label={t('form.notes')} error={errorText('notes')}>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} />
          </Field>
          <Field id="account-tags" label={t('form.tags')} error={errorText('tags')}>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
          <Field id="account-proxy" label={t('form.proxy')} hint={t('form.proxyHint')}>
            <IconSelect
              value={proxyId === null ? '' : String(proxyId)}
              options={proxyOptions(proxies, t)}
              onChange={(e) => setProxyId(e.target.value === '' ? null : Number(e.target.value))}
            />
          </Field>
          <fieldset className="form-section">
            <legend>{t('form.tabSection')}</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={alwaysOn}
                onChange={(e) => setAlwaysOn(e.target.checked)}
              />
              {t('form.alwaysOn')}
            </label>
            <div className="form-row">
              <Field
                id="account-sleep"
                label={t('form.sleepAfter')}
                error={errorText('sleepAfterMinutes')}
              >
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={129_600}
                  value={sleepAfter}
                  placeholder={defaults ? String(defaults.sleepAfterMinutes) : ''}
                  onChange={(e) => setSleepAfter(e.target.value)}
                />
              </Field>
              <Field
                id="account-close"
                label={t('form.closeAfter')}
                error={errorText('closeAfterMinutes')}
              >
                <input
                  type="number"
                  inputMode="numeric"
                  min={2}
                  max={129_600}
                  value={closeAfter}
                  placeholder={defaults ? String(defaults.closeAfterMinutes) : ''}
                  onChange={(e) => setCloseAfter(e.target.value)}
                />
              </Field>
            </div>
            {defaults && (
              <p className="field-hint">
                {t('form.idleHint', {
                  sleep: defaults.sleepAfterMinutes,
                  close: defaults.closeAfterMinutes,
                })}
              </p>
            )}
          </fieldset>
        </details>
        {error?.fields.includes(null) && (
          <p className="field-error" role="alert">
            {t('form.errorGeneric')}
          </p>
        )}
      </Dialog>
      {cookiesOpen && draft && (
        <CookieManagerDialog
          title={t('form.newCookiesTitle')}
          source={draft.source}
          onClose={() => setCookiesOpen(false)}
        />
      )}
    </>
  )
}

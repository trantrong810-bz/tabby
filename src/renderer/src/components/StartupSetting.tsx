/**
 * Cài đặt › Chung › Khi khởi động: mở màn chào, tiếp tục như lần trước, hay các tài khoản chọn sẵn; và tự
 * chạy cùng Windows (docs/plans/khi-khoi-dong.md). Bấm là áp ngay.
 */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { accountShortName } from '../../../shared/account-name'
import {
  STARTUP_MODES,
  type Account,
  type AccountType,
  type AppBehavior,
  type AppBehaviorPatch,
} from '../../../shared/types'
import { AccountPicker } from './AccountPicker'
import { CloseIcon } from './icons'
import { TypeName, TypesContext } from './TypeName'

export function StartupSetting() {
  const { t } = useTranslation()
  const baseId = useId()
  const [behavior, setBehavior] = useState<AppBehavior | null>(null)
  const [types, setTypes] = useState<AccountType[]>([])
  const [accounts, setAccounts] = useState<Account[]>([])
  const [failed, setFailed] = useState(false)
  const mode = behavior?.startupMode

  useEffect(() => {
    let cancelled = false
    void window.api
      .getAppBehavior()
      .then((value) => {
        if (!cancelled) setBehavior(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // Danh sách tài khoản chỉ cần khi đang chọn "Mở các tài khoản chọn sẵn".
  useEffect(() => {
    if (mode !== 'accounts') return
    let cancelled = false
    void Promise.all([window.api.listAccountTypes(), window.api.listAccounts()])
      .then(([nextTypes, nextAccounts]) => {
        if (cancelled) return
        setTypes(nextTypes)
        setAccounts(nextAccounts)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [mode])

  const change = (patch: AppBehaviorPatch): void => {
    setFailed(false)
    void window.api
      .setAppBehavior(patch)
      .then((value) => setBehavior(value))
      .catch(() => setFailed(true))
  }

  const chosenIds = behavior?.startupAccounts ?? []
  const chosen = chosenIds.flatMap((id) => accounts.find((a) => a.id === id) ?? [])
  const setChosen = (ids: number[]): void => change({ startupAccounts: ids })
  const takeOpen = (): void => {
    setFailed(false)
    void window.api
      .listTabs()
      .then(({ tabs }) =>
        setChosen(
          tabs
            .filter((tab) => tab.id > 0)
            .sort((a, b) => a.slot - b.slot)
            .map((tab) => tab.id),
        ),
      )
      .catch(() => setFailed(true))
  }
  const windowsUnavailable = behavior?.startWithWindows === null
  const windowsHintId = `${baseId}-windows`

  return (
    <fieldset className="settings-other">
      <legend className="field-label">{t('startup.label')}</legend>
      {STARTUP_MODES.map((item) => (
        <div key={item} className="alert-toast-setting">
          <label className="check">
            <input
              type="radio"
              name={`${baseId}-mode`}
              checked={mode === item}
              disabled={behavior === null}
              aria-describedby={`${baseId}-${item}`}
              onChange={() => change({ startupMode: item })}
            />
            <span>{t(`startup.${item}`)}</span>
          </label>
          <p className="field-hint" id={`${baseId}-${item}`}>
            {t(`startup.${item}Hint`)}
          </p>
        </div>
      ))}
      {mode === 'accounts' && (
        <TypesContext.Provider value={types}>
          <div className="startup-accounts">
            {chosenIds.length === 0 ? (
              <p className="field-hint">{t('startup.empty')}</p>
            ) : (
              <ul className="startup-list" aria-label={t('startup.listLabel')}>
                {chosen.map((account) => {
                  const remove = t('startup.remove', { name: accountShortName(account) })
                  return (
                    <li key={account.id}>
                      <TypeName name={types.find((x) => x.id === account.typeId)?.name ?? ''} />
                      <span className="startup-name">{accountShortName(account)}</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-sm"
                        aria-label={remove}
                        title={remove}
                        onClick={() => setChosen(chosenIds.filter((id) => id !== account.id))}
                      >
                        <CloseIcon />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            <div className="startup-actions">
              <AccountPicker
                types={types}
                accounts={accounts.filter((a) => !chosenIds.includes(a.id))}
                current={null}
                slotFor={() => null}
                buttonText={t('startup.add')}
                onPick={(account) => setChosen([...chosenIds, account.id])}
              />
              <button type="button" className="btn btn-sm" onClick={takeOpen}>
                {t('startup.useOpen')}
              </button>
            </div>
          </div>
        </TypesContext.Provider>
      )}
      <div className="alert-toast-setting startup-windows">
        <label className="check">
          <input
            type="checkbox"
            checked={behavior?.startWithWindows === true}
            disabled={behavior === null || windowsUnavailable}
            aria-describedby={windowsHintId}
            onChange={(event) => change({ startWithWindows: event.target.checked })}
          />
          <span>{t('background.startup')}</span>
        </label>
        <p className="field-hint" id={windowsHintId}>
          {windowsUnavailable ? t('background.startupUnavailable') : t('background.startupHint')}
        </p>
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {t('background.error')}
        </p>
      )}
    </fieldset>
  )
}

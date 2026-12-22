import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType, BulkAccountPatch, ProxyServer } from '../../../shared/types'
import { Dialog } from './Dialog'

export interface BulkEditDialogProps {
  count: number
  types: AccountType[]
  /** Danh sách proxy dùng chung (mục Proxy). */
  proxies?: ProxyServer[]
  /** Loại chung của các tài khoản đang chọn (bỏ khỏi danh sách chuyển loại); null = nhiều loại. */
  currentTypeId: number | null
  /** Trả số tài khoản đã sửa. */
  onSubmit: (patch: BulkAccountPatch) => Promise<number>
  onClose: () => void
}

type Section = 'tags' | 'notes' | 'alwaysOn' | 'idle' | 'proxy' | 'type'

const splitTags = (text: string): string[] =>
  text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

/** Sửa nhiều tài khoản: chỉ mục được tích "Đổi mục này" mới ghi. */
export function BulkEditDialog({
  count,
  types,
  proxies = [],
  currentTypeId,
  onSubmit,
  onClose,
}: BulkEditDialogProps) {
  const { t } = useTranslation()
  const others = currentTypeId === null ? types : types.filter((type) => type.id !== currentTypeId)
  const [on, setOn] = useState<ReadonlySet<Section>>(() => new Set())
  const [addTags, setAddTags] = useState('')
  const [removeTags, setRemoveTags] = useState('')
  const [notes, setNotes] = useState('')
  const [alwaysOn, setAlwaysOn] = useState(true)
  const [idleDefault, setIdleDefault] = useState(true)
  const [sleep, setSleep] = useState('20')
  const [close, setClose] = useState('60')
  const [proxyId, setProxyId] = useState<number | null>(null)
  const [typeId, setTypeId] = useState<number | null>(others[0]?.id ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)

  const toggle = (section: Section): void =>
    setOn((prev) => {
      const next = new Set(prev)
      if (next.has(section)) next.delete(section)
      else next.add(section)
      return next
    })

  const sleepN = Number(sleep)
  const closeN = Number(close)
  const idleInvalid =
    on.has('idle') &&
    !idleDefault &&
    (!Number.isInteger(sleepN) || !Number.isInteger(closeN) || sleepN < 1 || closeN <= sleepN)

  const build = (): BulkAccountPatch => {
    const patch: BulkAccountPatch = {}
    if (on.has('tags')) {
      const add = splitTags(addTags)
      const remove = splitTags(removeTags)
      if (add.length > 0) patch.addTags = add
      if (remove.length > 0) patch.removeTags = remove
    }
    if (on.has('notes')) patch.notes = notes
    if (on.has('alwaysOn')) patch.alwaysOn = alwaysOn
    if (on.has('idle'))
      patch.idle = idleDefault ? null : { sleepAfterMinutes: sleepN, closeAfterMinutes: closeN }
    if (on.has('proxy')) patch.proxyId = proxyId
    if (on.has('type') && typeId !== null) patch.typeId = typeId
    return patch
  }
  const patch = build()
  const empty = Object.keys(patch).length === 0

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (empty || idleInvalid || busy) return
    setBusy(true)
    setError(null)
    try {
      setDone(await onSubmit(patch))
    } catch {
      setError(t('accounts.bulk.failed'))
    } finally {
      setBusy(false)
    }
  }

  // 5A (rà soát giao diện đợt 3): mỗi mục là một ô tick mang tên mục; tick thì hiện ô nhập ngay
  // bên dưới. Không còn khung viền kiểu cũ và 6 ô "Đổi mục này" giống nhau.
  const section = (key: Section, legend: string, body: ReactNode) => (
    <div className={`bulk-section${on.has(key) ? ' on' : ''}`} role="group" aria-label={legend}>
      <label className="check bulk-change">
        <input type="checkbox" checked={on.has(key)} onChange={() => toggle(key)} />
        {legend}
      </label>
      {on.has(key) && <div className="bulk-body">{body}</div>}
    </div>
  )

  if (done !== null)
    return (
      <Dialog
        title={t('accounts.bulk.title', { count })}
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn btn-primary" onClick={onClose}>
              {t('accounts.bulk.close')}
            </button>
          </>
        }
      >
        <p className="notice notice-success" role="status">
          {t('accounts.bulk.done', { count: done })}
        </p>
      </Dialog>
    )

  return (
    <Dialog
      title={t('accounts.bulk.title', { count })}
      onClose={onClose}
      onSubmit={(e) => void submit(e)}
      bodyClassName="bulk-form"
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={empty || idleInvalid}
            aria-busy={busy || undefined}
          >
            {t('common.save')}
          </button>
        </>
      }
    >
      {section(
        'tags',
        t('accounts.bulk.tags'),
        <>
          <div className="field">
            <label className="field-label" htmlFor="bulk-add-tags">
              {t('accounts.bulk.addTags')}
            </label>
            <input
              id="bulk-add-tags"
              className="input"
              value={addTags}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setAddTags(e.target.value)}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="bulk-remove-tags">
              {t('accounts.bulk.removeTags')}
            </label>
            <input
              id="bulk-remove-tags"
              className="input"
              value={removeTags}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setRemoveTags(e.target.value)}
            />
            <p className="field-hint">{t('accounts.bulk.tagsHint')}</p>
          </div>
        </>,
      )}
      {section(
        'notes',
        t('accounts.bulk.notes'),
        <textarea
          className="input"
          aria-label={t('accounts.bulk.notes')}
          value={notes}
          rows={3}
          onChange={(e) => setNotes(e.target.value)}
        />,
      )}
      {section(
        'alwaysOn',
        t('accounts.bulk.alwaysOn'),
        <div className="radio-row">
          <label>
            <input type="radio" checked={alwaysOn} onChange={() => setAlwaysOn(true)} />
            {t('accounts.bulk.on')}
          </label>
          <label>
            <input type="radio" checked={!alwaysOn} onChange={() => setAlwaysOn(false)} />
            {t('accounts.bulk.off')}
          </label>
        </div>,
      )}
      {section(
        'idle',
        t('accounts.bulk.idle'),
        <>
          <div className="radio-row">
            <label>
              <input type="radio" checked={idleDefault} onChange={() => setIdleDefault(true)} />
              {t('accounts.bulk.idleDefault')}
            </label>
            <label>
              <input type="radio" checked={!idleDefault} onChange={() => setIdleDefault(false)} />
              {t('accounts.bulk.idleCustom')}
            </label>
          </div>
          {!idleDefault && (
            <div className="bulk-idle">
              <div className="field">
                <label className="field-label" htmlFor="bulk-sleep">
                  {t('accounts.bulk.sleepAfter')}
                </label>
                <input
                  id="bulk-sleep"
                  className="input"
                  inputMode="numeric"
                  value={sleep}
                  aria-invalid={idleInvalid}
                  aria-describedby={idleInvalid ? 'bulk-idle-error' : undefined}
                  onChange={(e) => setSleep(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="bulk-close">
                  {t('accounts.bulk.closeAfter')}
                </label>
                <input
                  id="bulk-close"
                  className="input"
                  inputMode="numeric"
                  value={close}
                  aria-invalid={idleInvalid}
                  aria-describedby={idleInvalid ? 'bulk-idle-error' : undefined}
                  onChange={(e) => setClose(e.target.value)}
                />
              </div>
              {idleInvalid && (
                <p id="bulk-idle-error" className="field-error" role="alert">
                  {t('accounts.bulk.idleError')}
                </p>
              )}
            </div>
          )}
        </>,
      )}
      {section(
        'proxy',
        t('accounts.bulk.proxy'),
        <>
          <select
            className="input"
            aria-label={t('accounts.bulk.proxy')}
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
          <p className="field-hint">{t('accounts.bulk.proxyHint')}</p>
        </>,
      )}
      {others.length > 0 &&
        section(
          'type',
          t('accounts.bulk.type'),
          <select
            className="input"
            aria-label={t('accounts.bulk.type')}
            value={typeId ?? ''}
            onChange={(e) => setTypeId(Number(e.target.value))}
          >
            {others.map((type) => (
              <option key={type.id} value={type.id}>
                {type.name}
              </option>
            ))}
          </select>,
        )}
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}

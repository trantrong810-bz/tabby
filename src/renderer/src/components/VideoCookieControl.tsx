import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VideoDraft } from '../hooks/useVideoDraft'
import { VideoCookiesDialog } from './VideoCookiesDialog'

function savedDay(iso: string, today: string, locale: string): string {
  const date = new Date(iso)
  return date.toDateString() === new Date().toDateString() ? today : date.toLocaleDateString(locale)
}

/** Cookie của trang: lưu mới, bật cho lần tải này, đổi, xóa, cho AI dùng. */
export function VideoCookieControl({ draft }: { draft: VideoDraft }) {
  const { t, i18n } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const state = draft.cookieState
  if (!state) return null
  const { site, saved } = state
  const url = draft.link.trim()

  const act = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try {
      await action()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const allowAi = (allowed: boolean): Promise<void> =>
    act(async () => draft.setCookieState(await window.api.setVideoCookiesAi(url, allowed)))
  const remove = (): Promise<void> =>
    act(async () => {
      draft.setCookieState(await window.api.removeVideoCookies(url))
      draft.setCookies(false)
    })

  return (
    <div className="video-cookie">
      {saved ? (
        <>
          <div className="video-cookie-line">
            <label className="check">
              <input
                type="checkbox"
                checked={draft.cookies}
                onChange={(event) => draft.setCookies(event.target.checked)}
              />
              {t('videos.cookie.use', { site })}
            </label>
            <span className="video-cookie-note">
              {t('videos.cookie.saved', {
                count: saved.count,
                date: savedDay(saved.savedAt, t('videos.cookie.today'), i18n.language),
              })}
            </span>
            <span className="video-cookie-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setEditing(true)}
              >
                {t('videos.cookie.change')}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label={t('videos.cookie.removeLabel')}
                disabled={busy}
                onClick={() => void remove()}
              >
                {t('videos.cookie.remove')}
              </button>
            </span>
          </div>
          <label className="check">
            <input
              type="checkbox"
              checked={saved.ai}
              disabled={busy}
              onChange={(event) => void allowAi(event.target.checked)}
            />
            {t('videos.cookie.ai')}
          </label>
        </>
      ) : (
        <div className="video-cookie-line">
          <button type="button" className="btn" onClick={() => setEditing(true)}>
            {t('videos.cookie.add')}
          </button>
          <span className="video-cookie-note">{t('videos.cookie.addHint', { site })}</span>
        </div>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {t('videos.actionFailed')}
        </p>
      )}
      {editing && (
        <VideoCookiesDialog
          url={url}
          site={site}
          accounts={state.accounts}
          onSaved={(next) => {
            setEditing(false)
            draft.cookiesSaved(next)
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  )
}

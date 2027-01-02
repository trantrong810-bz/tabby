import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VideoSite } from '../../../shared/videos'
import { Dialog } from './Dialog'

/** Bỏ hoa, dấu, khoảng trắng và dấu câu: "fptplay" tìm ra "FPT Play". */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]/gu, '')

/** Các trang yt-dlp trên máy hỗ trợ, có ô tìm. */
export function VideoSitesDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const [sites, setSites] = useState<VideoSite[] | 'failed' | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')

  useEffect(() => {
    let cancelled = false
    window.api.getVideoSites().then(
      (found) => {
        if (!cancelled) setSites(found)
      },
      () => {
        if (!cancelled) setSites('failed')
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const keyed = useMemo(
    () => (Array.isArray(sites) ? sites.map((site) => ({ site, key: plain(site.name) })) : []),
    [sites],
  )
  const wanted = plain(query)
  const found = keyed.filter((k) => k.key.includes(wanted)).map((k) => k.site)
  const groups = [
    { title: t('videos.sites.tested'), rows: found.filter((s) => s.tested) },
    { title: t('videos.sites.others'), rows: found.filter((s) => !s.tested) },
  ].filter((group) => group.rows.length > 0)

  return (
    <Dialog
      title={t('videos.sites.title')}
      onClose={onClose}
      bodyClassName="video-sites"
      footer={<p className="video-sites-note">{t('videos.sites.note')}</p>}
    >
      <div className="video-sites-search">
        <input
          type="search"
          className="input"
          spellCheck={false}
          autoComplete="off"
          aria-label={t('videos.sites.search')}
          placeholder={t('videos.sites.searchPlaceholder')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {sites === null ? (
        <div className="video-sites-state" role="status" aria-label={t('videos.sites.loading')}>
          <span className="spinner" aria-hidden="true" />
        </div>
      ) : sites === 'failed' ? (
        <div className="video-sites-state">
          <p className="notice notice-error" role="alert">
            {t('videos.sites.failed')}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setSites(null)
              setAttempt((n) => n + 1)
            }}
          >
            {t('videos.retry')}
          </button>
        </div>
      ) : groups.length === 0 ? (
        <p className="video-sites-state" role="status">
          {t('videos.sites.empty')}
        </p>
      ) : (
        groups.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            <ul>
              {group.rows.map((site) => (
                <li key={site.name}>
                  <span>{site.name}</span>
                  {site.broken ? (
                    <span className="video-site-broken">{t('videos.sites.broken')}</span>
                  ) : (
                    site.tested && (
                      <span className="video-site-tested">{t('videos.sites.badge')}</span>
                    )
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </Dialog>
  )
}

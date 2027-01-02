import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VideoSite } from '../../../shared/videos'
import { Dialog } from './Dialog'
import { VideoSiteIcon } from './VideoSiteIcon'

/** Bỏ hoa, dấu, khoảng trắng và dấu câu: "fptplay" tìm ra "FPT Play". */
const plain = (text: string): string =>
  text
    .normalize('NFD')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]/gu, '')

/** Các trang tải video được, có ô tìm. */
export function VideoSitesDialog({ onClose }: { onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const headingId = useId()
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

  const keyed = useMemo(() => {
    if (!Array.isArray(sites)) return []
    const { compare } = new Intl.Collator(i18n.language, { sensitivity: 'base' })
    return sites
      .map((site) => ({ site, key: plain(site.name) }))
      .sort((a, b) => compare(a.site.name, b.site.name))
  }, [sites, i18n.language])
  const wanted = plain(query)
  const found = keyed.filter((k) => k.key.includes(wanted)).map((k) => k.site)
  // Giữ thứ tự nhận được, không xếp theo tên như danh sách đầy đủ.
  const popular = Array.isArray(sites) ? sites.filter((site) => site.popular) : []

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
          placeholder={
            Array.isArray(sites)
              ? t('videos.sites.searchPlaceholder', { count: sites.length })
              : t('videos.sites.search')
          }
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
      ) : found.length === 0 ? (
        <p className="video-sites-state" role="status">
          {t('videos.sites.empty')}
        </p>
      ) : (
        <>
          {wanted === '' && (
            <ul className="video-sites-popular" aria-label={t('videos.sites.popular')}>
              {popular.map((site) => (
                <li key={site.id}>
                  <VideoSiteIcon id={site.id} name={site.name} size={40} />
                  <span>{site.name}</span>
                </li>
              ))}
            </ul>
          )}
          <section>
            <h3 id={headingId}>
              {wanted === ''
                ? t('videos.sites.all', { count: found.length })
                : t('videos.sites.found', { count: found.length })}
            </h3>
            <ul className="video-sites-list" aria-labelledby={headingId}>
              {found.map((site) => (
                <li key={site.id}>
                  <VideoSiteIcon id={site.id} name={site.name} size={20} />
                  <span className="video-site-name">{site.name}</span>
                  {site.broken && (
                    <span className="video-site-broken">{t('videos.sites.broken')}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Dialog>
  )
}

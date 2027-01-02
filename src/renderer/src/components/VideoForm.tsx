import { useCallback, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  VIDEO_FORMATS,
  VIDEO_QUALITIES,
  VIDEO_SUBTITLES,
  type VideoErrorCode,
  type VideoFormat,
  type VideoInfo,
  type VideoQuality,
} from '../../../shared/videos'
import type { VideoDraft } from '../hooks/useVideoDraft'
import { formatBytes } from '../format'
import { qualityName, videoErrorText, videoLength } from '../video-text'
import { Field } from './Field'
import { VideoCookieControl } from './VideoCookieControl'
import { VideoPlaylist } from './VideoPlaylist'
import { VideoSitesDialog } from './VideoSitesDialog'
import { VideoIcon } from './icons'

/** Lỗi mà dùng cookie có thể sửa được. */
const COOKIE_ERRORS: readonly VideoErrorCode[] = ['login', 'bot', 'cookieExpired', 'cookieMissing']

/** Dán link, xem video, chọn cách tải. */
export function VideoForm({ draft }: { draft: VideoDraft }) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const [nothingToPaste, setNothingToPaste] = useState(false)
  const [showSites, setShowSites] = useState(false)
  const inputId = useId()
  const noteId = useId()
  const { link, look } = draft
  const error = look?.status === 'error' ? videoErrorText(t, look.error) : null

  const change = (next: string): void => {
    setNothingToPaste(false)
    draft.setLink(next)
  }
  const paste = async (): Promise<void> => {
    const copied = await window.api.pasteVideoLink().catch(() => null)
    if (copied === null) setNothingToPaste(true)
    else change(copied)
  }

  return (
    <>
      <div className="field">
        <div className="video-link-head">
          <label className="field-label" htmlFor={inputId}>
            {t('videos.link')}
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowSites(true)}>
            {t('videos.sites.open')}
          </button>
        </div>
        <div className="video-link">
          <input
            ref={inputRef}
            id={inputId}
            className="input"
            type="text"
            inputMode="url"
            spellCheck={false}
            autoComplete="off"
            autoFocus
            placeholder={t('videos.linkPlaceholder')}
            value={link}
            aria-invalid={error !== null}
            aria-describedby={noteId}
            onChange={(event) => change(event.target.value)}
          />
          {link === '' ? (
            <button type="button" className="btn" onClick={() => void paste()}>
              {t('videos.paste')}
            </button>
          ) : (
            <button
              type="button"
              className="btn"
              onClick={() => {
                change('')
                inputRef.current?.focus()
              }}
            >
              {t('videos.clear')}
            </button>
          )}
        </div>
        {error !== null ? (
          <p className="field-error" id={noteId} role="alert">
            {error}
          </p>
        ) : look?.status === 'looking' ? (
          <p className="field-hint video-looking" id={noteId} role="status">
            <span className="spinner" aria-hidden="true" />
            {t('videos.looking')}
          </p>
        ) : look === null ? (
          <p className="field-hint" id={noteId}>
            {nothingToPaste ? t('videos.pasteEmpty') : t('videos.hint')}
          </p>
        ) : null}
        {look?.status === 'error' && (draft.cookies || COOKIE_ERRORS.includes(look.error)) && (
          <VideoCookieControl draft={draft} />
        )}
      </div>
      {showSites && <VideoSitesDialog onClose={() => setShowSites(false)} />}
      {look?.status === 'ready' && <VideoOptions draft={draft} info={look.info} />}
    </>
  )
}

function VideoOptions({ draft, info }: { draft: VideoDraft; info: VideoInfo }) {
  const { t, i18n } = useTranslation()
  const ids = useId()
  const [starting, setStarting] = useState(false)
  const [failed, setFailed] = useState(false)
  const { format, quality, subtitles, picked, cookies } = draft
  const audio = format === 'mp3'
  const bytes = audio
    ? info.audioBytes
    : (info.options.find((o) => o.quality === quality)?.bytes ?? null)
  const { playlist } = info
  // Chỉ chọn đúng video của link thì tải như một link thường.
  const one = playlist === null || (picked.size === 1 && picked.has(playlist.current ?? ''))
  // Link một video mà không thấy nó trong playlist: chưa chọn gì thì vẫn tải được video của link.
  const linkOnly = playlist !== null && playlist.current === null && !info.playlistOnly
  const nothing = !one && picked.size === 0 && !linkOnly
  const label = one
    ? t(audio ? 'videos.startAudio' : 'videos.start')
    : picked.size === 0 && linkOnly
      ? t('videos.startThis')
      : t('videos.startAll', { count: picked.size })

  const thumbnail = useCallback(
    (id: string) => window.api.getPlaylistThumbnail(info.url, cookies, id),
    [info.url, cookies],
  )
  const qualityLabel = (id: VideoQuality): string => {
    const option = info.options.find((o) => o.quality === id)
    if (!option) return t('videos.qualityMissing', { quality: qualityName(id) })
    if (option.bytes === null) return qualityName(id)
    const size = formatBytes(option.bytes, i18n.language)
    return t('videos.qualitySize', { quality: qualityName(id), size })
  }

  const start = async (): Promise<void> => {
    setStarting(true)
    setFailed(false)
    try {
      await window.api.startVideo({
        url: info.url,
        format,
        quality,
        subtitles: audio ? [] : subtitles,
        videos: one || picked.size === 0 ? null : [...picked],
        cookies,
      })
      draft.setLink('')
    } catch {
      setFailed(true)
      setStarting(false)
    }
  }

  return (
    <>
      <div className="video-card">
        <div className="video-thumb">
          {info.thumbnail ? (
            <img src={info.thumbnail} alt={t('videos.thumbnail')} />
          ) : (
            <VideoIcon />
          )}
          {info.seconds !== null && (
            <span className="video-length">{videoLength(info.seconds)}</span>
          )}
        </div>
        <div className="video-about">
          <h2 className="video-title">{info.title}</h2>
          <p>{[info.site, info.uploader].filter((x) => x !== '').join(' · ')}</p>
        </div>
      </div>

      {playlist && (
        <VideoPlaylist
          playlist={playlist}
          picked={picked}
          onPicked={draft.setPicked}
          bytesPerSecond={bytes !== null && info.seconds ? bytes / info.seconds : null}
          thumbnail={thumbnail}
        />
      )}

      <div className="video-selects">
        <Field id={`${ids}-format`} label={t('videos.format')}>
          <select
            value={format}
            onChange={(event) => draft.setFormat(event.target.value as VideoFormat)}
          >
            {VIDEO_FORMATS.map((id) => (
              <option key={id} value={id}>
                {t(`videos.formats.${id}`)}
              </option>
            ))}
          </select>
        </Field>
        {!audio && (
          <Field id={`${ids}-quality`} label={t('videos.quality')}>
            <select
              value={quality}
              onChange={(event) => draft.setQuality(Number(event.target.value) as VideoQuality)}
            >
              {VIDEO_QUALITIES.map((id) => (
                <option
                  key={id}
                  value={id}
                  disabled={!info.options.some((option) => option.quality === id)}
                >
                  {qualityLabel(id)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      {!audio && (
        <div className="field" role="group" aria-labelledby={`${ids}-subtitles`}>
          <span className="field-label" id={`${ids}-subtitles`}>
            {t('videos.subtitles')}
          </span>
          <div className="video-checks">
            {VIDEO_SUBTITLES.map((language) => (
              <label key={language} className="check">
                <input
                  type="checkbox"
                  checked={subtitles.includes(language)}
                  onChange={() => draft.toggleSubtitle(language)}
                />
                {t(`videos.subtitle.${language}`)}
              </label>
            ))}
          </div>
        </div>
      )}
      {draft.cookieState && (
        <div className="field" role="group" aria-label="Cookie">
          <span className="field-label" aria-hidden="true">
            Cookie
          </span>
          <VideoCookieControl draft={draft} />
        </div>
      )}

      {cookies && <p className="notice notice-warning">{t('videos.cookie.warning')}</p>}

      <div className="video-start">
        <button
          type="button"
          className="btn btn-primary"
          aria-busy={starting || undefined}
          disabled={starting || nothing}
          onClick={() => void start()}
        >
          {label}
        </button>
        <p className={failed ? 'field-error' : undefined} role={failed ? 'alert' : undefined}>
          {t(failed ? 'videos.startFailed' : nothing ? 'videos.playlist.none' : 'videos.folder')}
        </p>
      </div>
    </>
  )
}

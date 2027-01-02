import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  VIDEO_FORMATS,
  VIDEO_QUALITIES,
  VIDEO_SUBTITLES,
  type VideoErrorCode,
  type VideoInfo,
} from '../../../shared/videos'
import type { VideoDraft } from '../hooks/useVideoDraft'
import { formatBytes } from '../format'
import { playlistBytes, qualityName, videoErrorText, videoLength } from '../video-text'
import { ChoiceGroup } from './ChoiceGroup'
import { VideoCookieControl } from './VideoCookieControl'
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
  const error = look?.status === 'error' ? videoErrorText(t, look.error, look.text) : null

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
  const [starting, setStarting] = useState(false)
  const [failed, setFailed] = useState(false)
  const { format, quality, subtitles, playlist, cookies } = draft
  const size = (n: number): string => formatBytes(n, i18n.language)
  const audio = format === 'mp3'
  const bytes = audio
    ? info.audioBytes
    : (info.options.find((o) => o.quality === quality)?.bytes ?? null)
  const count = info.playlist?.count ?? 0
  const all = playlistBytes(info, bytes)

  const start = async (): Promise<void> => {
    setStarting(true)
    setFailed(false)
    try {
      await window.api.startVideo({
        url: info.url,
        format,
        quality,
        subtitles: audio ? [] : subtitles,
        playlist,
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

      {info.playlist && (
        <fieldset className="video-playlist">
          <legend>
            {t(info.playlistOnly ? 'videos.isPlaylist' : 'videos.inPlaylist', {
              name: info.playlist.title,
              count,
            })}
          </legend>
          {info.playlist.cut && <p className="field-hint">{t('videos.cut', { count })}</p>}
          {!info.playlistOnly && (
            <>
              <label className="check">
                <input
                  type="radio"
                  name="video-playlist"
                  checked={!playlist}
                  onChange={() => draft.setWhole(false)}
                />
                {t('videos.onlyThis')}
              </label>
              <label className="check">
                <input
                  type="radio"
                  name="video-playlist"
                  checked={playlist}
                  onChange={() => draft.setWhole(true)}
                />
                {all === null
                  ? t('videos.all', { count })
                  : t('videos.allSize', {
                      count,
                      size: size(all),
                      quality: audio ? 'MP3' : qualityName(quality),
                    })}
              </label>
            </>
          )}
        </fieldset>
      )}

      <div className="video-options">
        <ChoiceGroup
          label={t('videos.format')}
          value={format}
          onChange={draft.setFormat}
          options={VIDEO_FORMATS.map((id) => ({ id, label: t(`videos.formats.${id}`) }))}
        />
        {!audio && (
          <>
            <ChoiceGroup
              label={t('videos.quality')}
              value={quality}
              onChange={draft.setQuality}
              options={VIDEO_QUALITIES.map((id) => {
                const option = info.options.find((o) => o.quality === id)
                return {
                  id,
                  label: qualityName(id),
                  disabled: option === undefined,
                  note: !option
                    ? t('videos.notAvailable')
                    : option.bytes !== null
                      ? size(option.bytes)
                      : t('videos.sizeUnknown'),
                }
              })}
            />
            <div className="video-option" role="group" aria-label={t('videos.subtitles')}>
              <span className="field-label" aria-hidden="true">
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
          </>
        )}
        {draft.cookieState && (
          <div className="video-option video-option-top" role="group" aria-label="Cookie">
            <span className="field-label" aria-hidden="true">
              Cookie
            </span>
            <VideoCookieControl draft={draft} />
          </div>
        )}
      </div>

      {cookies && <p className="notice notice-warning">{t('videos.cookie.warning')}</p>}

      <div className="video-start">
        <p className={failed ? 'field-error' : undefined} role={failed ? 'alert' : undefined}>
          {t(failed ? 'videos.startFailed' : 'videos.folder')}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          aria-busy={starting || undefined}
          disabled={starting}
          onClick={() => void start()}
        >
          {playlist
            ? t('videos.startAll', { count })
            : t(audio ? 'videos.startAudio' : 'videos.start')}
        </button>
      </div>
    </>
  )
}

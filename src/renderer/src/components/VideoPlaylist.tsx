// Danh sách video của một playlist để chọn: tìm, chọn tất cả, ảnh bìa lấy dần.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { normalizeText } from '../../../shared/text'
import type { PlaylistVideo, VideoInfo } from '../../../shared/videos'
import { formatBytes } from '../format'
import { totalSeconds, videoLength } from '../video-text'
import { VideoIcon } from './icons'

export interface VideoPlaylistProps {
  playlist: NonNullable<VideoInfo['playlist']>
  picked: ReadonlySet<string>
  onPicked: (next: ReadonlySet<string>) => void
  /** Để đoán dung lượng; null thì không đoán. */
  bytesPerSecond: number | null
  /** Ảnh bìa của một video, lấy khi hàng hiện ra. */
  thumbnail: (id: string) => Promise<string | null>
}

type LoadThumbnail = (id: string) => Promise<string | null>

function Thumbnail({ id, load }: { id: string; load: LoadThumbnail }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [image, setImage] = useState<{ id: string; load: LoadThumbnail; src: string | null }>()

  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    let alive = true
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      observer.disconnect()
      load(id).then(
        (src) => {
          if (alive) setImage({ id, load, src })
        },
        () => {},
      )
    })
    observer.observe(element)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [id, load])

  // Ảnh của playlist trước không được hiện cho playlist mới.
  const src = image && image.id === id && image.load === load ? image.src : null
  return (
    <span ref={ref} className="video-thumb video-thumb-xs" aria-hidden="true">
      {src ? <img src={src} alt="" /> : <VideoIcon />}
    </span>
  )
}

interface RowProps {
  video: PlaylistVideo
  number: number
  checked: boolean
  onToggle: (id: string, checked: boolean) => void
  load: LoadThumbnail
}

const Row = memo(function Row({ video, number, checked, onToggle, load }: RowProps) {
  return (
    <li>
      <label>
        <input
          type="checkbox"
          aria-label={video.title}
          checked={checked}
          onChange={(event) => onToggle(video.id, event.target.checked)}
        />
        <span className="video-playlist-number" aria-hidden="true">
          {number}
        </span>
        <Thumbnail id={video.id} load={load} />
        <span className="video-playlist-title" title={video.title}>
          {video.title}
        </span>
        {video.seconds !== null && (
          <span className="video-playlist-length" aria-hidden="true">
            {videoLength(video.seconds)}
          </span>
        )}
      </label>
    </li>
  )
})

export function VideoPlaylist({
  playlist,
  picked,
  onPicked,
  bytesPerSecond,
  thumbnail,
}: VideoPlaylistProps) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')
  const { videos } = playlist

  // Hàng nhận hàm cố định để tick một video không vẽ lại cả danh sách.
  const latest = useRef({ picked, onPicked, thumbnail })
  useLayoutEffect(() => {
    latest.current = { picked, onPicked, thumbnail }
  })
  const toggle = useCallback((id: string, checked: boolean) => {
    const next = new Set(latest.current.picked)
    if (checked) next.add(id)
    else next.delete(id)
    latest.current.onPicked(next)
  }, [])

  // Hàng bị ô tìm ẩn rồi hiện lại thì không lấy ảnh lần nữa; playlist khác thì bỏ hết.
  const cache = useRef<{ playlist: object; images: Map<string, Promise<string | null>> }>(null)
  const load = useCallback<LoadThumbnail>(
    (id) => {
      if (cache.current?.playlist !== playlist) cache.current = { playlist, images: new Map() }
      const { images } = cache.current
      let image = images.get(id)
      if (!image) {
        image = latest.current.thumbnail(id)
        images.set(id, image)
      }
      return image
    },
    [playlist],
  )

  const searchable = useMemo(
    () =>
      videos.map((video, index) => ({
        video,
        number: index + 1,
        text: normalizeText(video.title),
      })),
    [videos],
  )
  const needle = normalizeText(query.trim())
  const shown = needle ? searchable.filter(({ text }) => text.includes(needle)) : searchable

  const shownPicked = shown.filter(({ video }) => picked.has(video.id)).length
  const all = shown.length > 0 && shownPicked === shown.length
  const some = shownPicked > 0 && !all

  const chosen = videos.filter((video) => picked.has(video.id))
  const seconds = totalSeconds(chosen)
  const summary = [t('videos.playlist.picked', { picked: chosen.length, count: videos.length })]
  if (seconds !== null && seconds > 0) {
    summary.push(videoLength(seconds))
    if (bytesPerSecond !== null) {
      const size = formatBytes(Math.round(seconds * bytesPerSecond), i18n.language)
      summary.push(t('videos.playlist.size', { size }))
    }
  }

  const selectAll = (checked: boolean): void => {
    const next = new Set(picked)
    for (const { video } of shown) {
      if (checked) next.add(video.id)
      else next.delete(video.id)
    }
    onPicked(next)
  }

  return (
    <fieldset className="video-playlist">
      <legend>{t('videos.playlist.title', { name: playlist.title, count: videos.length })}</legend>
      {playlist.cut && <p className="field-hint">{t('videos.cut', { count: videos.length })}</p>}
      <input
        type="search"
        className="input"
        aria-label={t('videos.playlist.search')}
        placeholder={t('videos.playlist.search')}
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="video-playlist-bar">
        <label className="check">
          <input
            type="checkbox"
            ref={(element) => {
              if (element) element.indeterminate = some
            }}
            checked={all}
            onChange={(event) => selectAll(event.target.checked)}
          />
          {t('videos.playlist.all')}
        </label>
        <span className="video-playlist-count" role="status">
          {summary.join(' · ')}
        </span>
      </div>
      {shown.length > 0 ? (
        <ul className="video-playlist-list">
          {shown.map(({ video, number }) => (
            <Row
              key={video.id}
              video={video}
              number={number}
              checked={picked.has(video.id)}
              onToggle={toggle}
              load={load}
            />
          ))}
        </ul>
      ) : (
        <p role="status" className="video-playlist-empty">
          {t('videos.playlist.empty')}
        </p>
      )}
    </fieldset>
  )
}

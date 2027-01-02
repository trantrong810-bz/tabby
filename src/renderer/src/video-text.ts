// Chữ của tiện ích Tải video: độ dài, thời gian còn lại, dòng mô tả. Hàm thuần.
import type { TFunction } from 'i18next'
import type { VideoErrorCode, VideoInfo, VideoJob, VideoQuality } from '../../shared/videos'
import { formatBytes } from './format'

export const qualityName = (quality: VideoQuality): string =>
  quality === 2160 ? '4K' : `${quality}p`

/** Giây → "8:24" hoặc "1:02:03". */
export function videoLength(seconds: number): string {
  const total = Math.round(seconds)
  const pad = (n: number): string => String(n).padStart(2, '0')
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const rest = pad(total % 60)
  return hours > 0 ? `${hours}:${pad(minutes)}:${rest}` : `${minutes}:${rest}`
}

/** "còn 25 giây", "còn 3 phút". */
export function timeLeft(t: TFunction, seconds: number): string {
  return seconds < 60
    ? t('videos.seconds', { count: Math.max(1, Math.round(seconds)) })
    : t('videos.minutes', { count: Math.round(seconds / 60) })
}

export function videoErrorText(t: TFunction, error: VideoErrorCode, detail: string): string {
  const reason = t(`videos.error.${error}`)
  return detail === '' ? reason : `${reason} (${detail})`
}

/** Dung lượng ước tính của cả playlist theo video đang xem; null nếu không đủ số liệu. */
export function playlistBytes(info: VideoInfo, bytes: number | null): number | null {
  const all = info.playlist?.seconds ?? null
  if (bytes === null || all === null || info.seconds === null) return null
  return Math.round((bytes / info.seconds) * all)
}

/** Dòng nhỏ dưới tên video trong danh sách. */
export function videoMeta(t: TFunction, job: VideoJob, locale: string): string {
  const size = (n: number): string => formatBytes(n, locale)
  const parts = [job.site]
  if (job.state !== 'failed') parts.push(job.format === 'mp3' ? 'MP3' : qualityName(job.quality))
  if (job.state === 'failed') parts.push(videoErrorText(t, job.error ?? 'unknown', job.errorText))
  else if (job.state === 'done') {
    parts.push(
      size(job.receivedBytes),
      t(job.missing ? 'videos.state.missing' : 'videos.state.done'),
    )
  } else if (job.state !== 'running') parts.push(t(`videos.state.${job.state}`))
  else if (job.finishing) parts.push(t('videos.state.finishing'))
  else if (job.receivedBytes === 0) parts.push(t('videos.state.starting'))
  else {
    parts.push(
      job.totalBytes > 0
        ? t('videos.progress', { received: size(job.receivedBytes), total: size(job.totalBytes) })
        : size(job.receivedBytes),
    )
    if (job.speed !== null) parts.push(t('videos.speed', { speed: size(job.speed) }))
    if (job.etaSeconds !== null) parts.push(timeLeft(t, job.etaSeconds))
  }
  return parts.filter((p) => p !== '').join(' · ')
}

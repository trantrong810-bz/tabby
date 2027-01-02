// Chữ của tiện ích Tải video: độ dài, thời gian còn lại, dòng mô tả. Hàm thuần.
import type { TFunction } from 'i18next'
import type { PlaylistVideo, VideoErrorCode, VideoJob, VideoQuality } from '../../shared/videos'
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

export const videoErrorText = (t: TFunction, error: VideoErrorCode): string =>
  t(`videos.error.${error}`)

/** Tổng độ dài; null nếu có video không rõ độ dài. */
export const totalSeconds = (videos: readonly PlaylistVideo[]): number | null =>
  videos.reduce<number | null>(
    (sum, { seconds }) => (sum === null || seconds === null ? null : sum + seconds),
    0,
  )

/** Chữ ở cột Trạng thái. Lượt đang tải: đã tải bao nhiêu, tốc độ, còn bao lâu. */
export function videoStatus(t: TFunction, job: VideoJob, locale: string): string {
  if (job.state === 'failed') return videoErrorText(t, job.error ?? 'unknown')
  if (job.state !== 'running')
    return t(
      job.state === 'done' && job.missing ? 'videos.state.missing' : `videos.state.${job.state}`,
    )
  if (job.finishing) return t('videos.state.finishing')
  if (job.receivedBytes === 0) return t('videos.state.starting')
  const size = (n: number): string => formatBytes(n, locale)
  // Thời gian còn lại đứng đầu: cột hẹp thì phần đuôi bị cắt.
  const parts = job.etaSeconds === null ? [] : [timeLeft(t, job.etaSeconds)]
  parts.push(
    job.totalBytes > 0
      ? t('videos.progress', { received: size(job.receivedBytes), total: size(job.totalBytes) })
      : size(job.receivedBytes),
  )
  if (job.speed !== null) parts.push(t('videos.speed', { speed: size(job.speed) }))
  return parts.join(' · ')
}

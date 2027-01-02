import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { VideoKitState } from '../../../shared/videos'
import type { VideoDraft } from '../hooks/useVideoDraft'
import { useVideoState } from '../hooks/useVideoState'
import { formatBytes } from '../format'
import { timeLeft } from '../video-text'
import { VideoForm } from './VideoForm'
import { VideoList } from './VideoList'
import { VideoIcon } from './icons'

export interface VideoUtilityProps {
  draft: VideoDraft
  /** Đóng tab của tiện ích. */
  onClose: () => void
}

/** Tiện ích Tải video (docs/plans/tien-ich-tai-video.md). Lần đầu thì tải bộ công cụ trước. */
export function VideoUtility({ draft, onClose }: VideoUtilityProps) {
  const state = useVideoState()
  const status = state?.kit.status
  // Mở tiện ích là tải ngay, một lần mỗi lần mở: bấm Hủy thì không tự tải lại.
  const asked = useRef(false)
  useEffect(() => {
    if (status !== 'missing' || asked.current) return
    asked.current = true
    void window.api.installVideoKit().catch(() => undefined)
  }, [status])

  if (!state) return null
  if (state.kit.status !== 'ready')
    return (
      <VideoKitLoader
        kit={state.kit}
        onCancel={() => {
          void window.api.cancelVideoKit().catch(() => undefined)
          onClose()
        }}
      />
    )
  return (
    <div className="video-utility">
      <div className="video-new">
        <VideoForm draft={draft} />
      </div>
      <div className="video-list">
        <VideoList jobs={state.jobs} />
      </div>
    </div>
  )
}

function VideoKitLoader({
  kit,
  onCancel,
}: {
  kit: Exclude<VideoKitState, { status: 'ready' }>
  onCancel: () => void
}) {
  const { t, i18n } = useTranslation()
  const size = (n: number): string => formatBytes(n, i18n.language)
  const icon = (
    <span className="utility-icon utility-icon-lg" aria-hidden="true">
      <VideoIcon />
    </span>
  )
  if (kit.status === 'failed')
    return (
      <div className="utility-loader">
        {icon}
        <h2>{t('videos.kit.failedTitle')}</h2>
        <p role="alert">{t(`videos.kit.error.${kit.error}`)}</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void window.api.installVideoKit().catch(() => undefined)}
        >
          {t('videos.kit.retry')}
        </button>
      </div>
    )
  const received = kit.status === 'installing' ? kit.receivedBytes : 0
  const eta = kit.status === 'installing' ? kit.etaSeconds : null
  const amount = t('videos.progress', { received: size(received), total: size(kit.totalBytes) })
  const percent = `${Math.min(100, Math.floor((received * 100) / Math.max(1, kit.totalBytes)))}%`
  return (
    <div className="utility-loader">
      {icon}
      <h2 role="status">{t('videos.kit.loading')}</h2>
      <progress
        className="downloads-progress"
        aria-label={t('videos.kit.loading')}
        max={kit.totalBytes}
        value={received}
      />
      <p>{[percent, amount, ...(eta === null ? [] : [timeLeft(t, eta)])].join(' · ')}</p>
      <p>{t('videos.kit.once')}</p>
      <button type="button" className="btn" onClick={onCancel}>
        {t('videos.kit.cancel')}
      </button>
    </div>
  )
}

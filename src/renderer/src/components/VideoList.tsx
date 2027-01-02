import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VideoJob } from '../../../shared/videos'
import { videoMeta } from '../video-text'
import { EmptyState } from './EmptyState'
import { CloseIcon, FolderIcon, VideoIcon } from './icons'

/** Danh sách tải của tiện ích; các lượt này cũng có ở hộp Tải về. */
export function VideoList({ jobs }: { jobs: VideoJob[] }) {
  const { t } = useTranslation()
  const [failed, setFailed] = useState(false)
  const act = (action: () => Promise<unknown>): void => {
    setFailed(false)
    action().catch(() => setFailed(true))
  }
  if (jobs.length === 0)
    return <EmptyState title={t('videos.emptyTitle')} hint={t('videos.emptyHint')} />
  const busy = (job: VideoJob): boolean => job.state === 'waiting' || job.state === 'running'
  return (
    <section className="video-list" aria-label={t('videos.list')}>
      <div className="video-list-head">
        <h2>{t('videos.list')}</h2>
        {!jobs.every(busy) && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => act(() => window.api.clearVideos())}
          >
            {t('videos.clearDone')}
          </button>
        )}
      </div>
      {failed && (
        <p className="notice notice-error" role="alert">
          {t('videos.actionFailed')}
        </p>
      )}
      <ul className="downloads-list">
        {jobs.map((job) => (
          <VideoRow key={job.id} job={job} busy={busy(job)} act={act} />
        ))}
      </ul>
    </section>
  )
}

/** Trạng thái theo tên của hộp Tải về, để dùng chung kiểu dòng. */
const ROW_STATE = {
  waiting: 'waiting',
  running: 'progressing',
  done: 'completed',
  failed: 'interrupted',
  cancelled: 'cancelled',
} as const

function VideoRow({
  job,
  busy,
  act,
}: {
  job: VideoJob
  busy: boolean
  act: (action: () => Promise<unknown>) => void
}) {
  const { t, i18n } = useTranslation()
  const { id, title, state, missing } = job
  const usable = state === 'done' && !missing
  const meta = videoMeta(t, job, i18n.language)
  const remove = t(busy ? 'videos.cancel' : 'videos.remove')
  const knownSize = job.totalBytes > 0 && !job.finishing
  return (
    <li className="downloads-row" data-state={missing ? 'missing' : ROW_STATE[state]}>
      <VideoThumb id={id} state={state} />
      <div className="downloads-info">
        {usable ? (
          <button
            type="button"
            className="downloads-name downloads-name-link"
            title={job.path}
            onClick={() => act(() => window.api.openVideo(id))}
          >
            {title}
          </button>
        ) : (
          <span className="downloads-name" title={title}>
            {title}
          </span>
        )}
        <span className="downloads-meta" title={meta}>
          {meta}
        </span>
        {state === 'running' && (
          <progress
            className="downloads-progress"
            aria-label={title}
            max={knownSize ? job.totalBytes : undefined}
            value={knownSize ? job.receivedBytes : undefined}
          />
        )}
      </div>
      <div className="downloads-actions">
        {(state === 'failed' || state === 'cancelled') && (
          <button
            type="button"
            className="btn"
            onClick={() => act(() => window.api.retryVideo(id))}
          >
            {t('videos.retry')}
          </button>
        )}
        {usable && (
          <>
            <button
              type="button"
              className="btn"
              onClick={() => act(() => window.api.openVideo(id))}
            >
              {t('videos.open')}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              aria-label={t('videos.showInFolder')}
              title={t('videos.showInFolder')}
              onClick={() => act(() => window.api.showVideoInFolder(id))}
            >
              <FolderIcon />
            </button>
          </>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label={remove}
          title={remove}
          onClick={() =>
            act(() => (busy ? window.api.cancelVideo(id) : window.api.removeVideo(id)))
          }
        >
          <CloseIcon />
        </button>
      </div>
    </li>
  )
}

/** Ảnh bìa; video trong playlist có ảnh sau khi bắt đầu tải nên hỏi lại khi đổi trạng thái. */
function VideoThumb({ id, state }: { id: number; state: VideoJob['state'] }) {
  const [image, setImage] = useState<string | null>(null)
  const wanted = image === null
  useEffect(() => {
    if (!wanted) return
    let cancelled = false
    window.api.getVideoThumbnail(id).then(
      (found) => {
        if (!cancelled) setImage(found)
      },
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [id, state, wanted])
  return (
    <span className="video-thumb video-thumb-sm" aria-hidden="true">
      {image ? <img src={image} alt="" /> : <VideoIcon />}
    </span>
  )
}

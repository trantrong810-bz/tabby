import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { siteId } from '../../../shared/video-sites'
import type { VideoJob } from '../../../shared/videos'
import { formatBytes } from '../format'
import { removeInParts } from '../remove-in-parts'
import type { TransferFilter } from '../transfer-filter'
import { qualityName, videoStatus } from '../video-text'
import { EmptyState } from './EmptyState'
import type { MenuEntry } from './MenuList'
import { TransferDate } from './TransferDate'
import { TransferStatus } from './TransferStatus'
import { TransferTable, type TransferColumn } from './TransferTable'
import { VideoSiteIcon } from './VideoSiteIcon'
import { CloseIcon, ReloadIcon, VideoIcon } from './icons'

const busy = (job: VideoJob): boolean => job.state === 'waiting' || job.state === 'running'
const usable = (job: VideoJob): boolean => job.state === 'done' && !job.missing
const canRetry = (job: VideoJob): boolean => job.state === 'failed' || job.state === 'cancelled'

const STATES = ['active', 'done', 'failed', 'cancelled', 'missing'] as const
const stateOf = (job: VideoJob): (typeof STATES)[number] => {
  if (job.state === 'waiting' || job.state === 'running') return 'active'
  return job.state === 'done' && job.missing ? 'missing' : job.state
}

/** Danh sách tải của tiện ích; các lượt này cũng có ở hộp Tải về. */
export function VideoList({ jobs }: { jobs: VideoJob[] }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const [failed, setFailed] = useState(false)
  const act = useCallback((action: () => Promise<unknown>): void => {
    setFailed(false)
    action().catch(() => setFailed(true))
  }, [])

  const columns = useMemo<TransferColumn<VideoJob>[]>(
    () => [
      {
        key: 'title',
        label: t('videos.table.col.title'),
        value: (job) => job.title,
        title: (job) => job.title,
        cell: (job) => (
          <>
            <VideoThumb id={job.id} state={job.state} />
            <span className="transfer-title">{job.title}</span>
          </>
        ),
      },
      {
        key: 'site',
        label: t('videos.table.col.site'),
        className: 'transfer-site',
        value: (job) => job.site,
        title: (job) => job.site,
        cell: (job) =>
          job.site !== '' && (
            <>
              <VideoSiteIcon id={siteId(job.site)} name={job.site} size={16} />
              <span>{job.site}</span>
            </>
          ),
      },
      {
        key: 'quality',
        label: t('videos.table.col.quality'),
        className: 'transfer-wide transfer-short',
        value: (job) => (job.format === 'mp3' ? 0 : job.quality),
        cell: (job) => (job.format === 'mp3' ? 'MP3' : qualityName(job.quality)),
      },
      {
        key: 'size',
        label: t('videos.table.col.size'),
        className: 'transfer-wide transfer-short num',
        value: (job) => (job.state === 'done' ? job.receivedBytes : job.totalBytes) || null,
        cell: (job) => (job.state === 'done' ? formatBytes(job.receivedBytes, locale) : ''),
      },
      {
        key: 'date',
        label: t('videos.table.col.date'),
        className: 'transfer-date',
        value: (job) => Date.parse(job.createdAt) || null,
        cell: (job) => <TransferDate at={job.createdAt} />,
      },
      {
        key: 'state',
        label: t('videos.table.col.state'),
        className: 'transfer-state',
        value: (job) => videoStatus(t, { ...job, receivedBytes: 0, finishing: false }, locale),
        title: (job) => videoStatus(t, job, locale),
        cell: (job) => (
          <TransferStatus
            name={job.title}
            text={videoStatus(t, job, locale)}
            tone={job.state === 'failed' ? 'error' : job.state === 'done' ? 'plain' : 'muted'}
            progress={
              job.state !== 'running'
                ? null
                : { value: job.receivedBytes, max: job.finishing ? 0 : job.totalBytes }
            }
          >
            {busy(job) && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={t('videos.cancel')}
                title={t('videos.cancel')}
                onClick={() => act(() => window.api.cancelVideo(job.id))}
              >
                <CloseIcon />
              </button>
            )}
            {canRetry(job) && (
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                aria-label={t('videos.retry')}
                title={t('videos.retry')}
                onClick={() => act(() => window.api.retryVideo(job.id))}
              >
                <ReloadIcon />
              </button>
            )}
          </TransferStatus>
        ),
      },
    ],
    [t, locale, act],
  )

  const filters = useMemo<TransferFilter<VideoJob>[]>(
    () => [
      {
        key: 'state',
        label: t('filters.status'),
        value: stateOf,
        name: (state) => t(`filters.transfer.${state}`),
        order: STATES,
      },
      {
        key: 'kind',
        label: t('filters.videoKind'),
        value: (job) => (job.format === 'mp3' ? 'audio' : 'video'),
        name: (kind) => t(`filters.fileKind.${kind}`),
        order: ['video', 'audio'],
      },
      {
        key: 'site',
        label: t('videos.table.col.site'),
        value: (job) => job.site,
        name: (site) => site,
        icon: (site) => <VideoSiteIcon id={siteId(site)} name={site} size={16} />,
        search: t('filters.findSite'),
      },
    ],
    [t],
  )

  const open = (job: VideoJob): void => {
    if (usable(job)) act(() => window.api.openVideo(job.id))
  }
  const remove = (gone: VideoJob[]): void =>
    act(() => removeInParts(gone, (ids) => window.api.removeVideos(ids)))

  const menu = (picked: VideoJob[]): MenuEntry[] => {
    const list: MenuEntry[] = []
    const [job] = picked
    if (job && picked.length === 1) {
      if (usable(job))
        list.push(
          { label: t('videos.open'), onSelect: () => open(job) },
          {
            label: t('videos.showInFolder'),
            onSelect: () => act(() => window.api.showVideoInFolder(job.id)),
          },
        )
      if (canRetry(job))
        list.push({
          label: t('videos.retry'),
          onSelect: () => act(() => window.api.retryVideo(job.id)),
        })
    }
    const running = picked.filter(busy)
    if (running.length > 0)
      list.push({
        label: t('videos.cancel'),
        onSelect: () => act(() => Promise.all(running.map((j) => window.api.cancelVideo(j.id)))),
      })
    const done = picked.filter((j) => !busy(j))
    if (done.length > 0)
      list.push({
        label:
          done.length === 1
            ? t('videos.remove')
            : t('videos.table.removeCount', { count: done.length }),
        separator: list.length > 0,
        shortcut: 'Delete',
        onSelect: () => remove(done),
      })
    return list
  }

  if (jobs.length === 0)
    return <EmptyState title={t('videos.emptyTitle')} hint={t('videos.emptyHint')} />
  return (
    <>
      {failed && (
        <p className="notice notice-error" role="alert">
          {t('videos.actionFailed')}
        </p>
      )}
      <TransferTable
        label={t('videos.table.label')}
        rows={jobs}
        columns={columns}
        defaultSort={{ key: 'date', dir: 'desc' }}
        storageKey="tabby.videoColumnWidths.v1"
        searchPlaceholder={t('videos.table.search')}
        searchText={(job) => job.title}
        filters={filters}
        date={(job) => job.createdAt}
        noMatch={t('videos.table.empty')}
        total={(count) => t('videos.table.total', { count })}
        busy={busy}
        menu={menu}
        clearLabel={t('videos.clearDone')}
        onOpen={open}
        onRemove={remove}
        onClear={() => act(() => window.api.clearVideos())}
      />
    </>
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

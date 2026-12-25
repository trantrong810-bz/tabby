import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MuseUsage } from '../../../shared/types'
import {
  formatTokens,
  isOldChats,
  isOldUsage,
  museTone,
  shortDate,
  shortTime,
  videoLength,
} from '../muse-format'
import { ColumnTip } from './ColumnTip'

export interface MuseCellProps {
  usage: MuseUsage
  /** Đồng hồ, để test. */
  now?: Date
}

function percentText(used: number): string {
  if (used > 0 && used < 1) return '<1%'
  if (used < 100) return `${Math.min(99, Math.max(0, Math.round(used)))}%`
  return '100%'
}

/** Cột Hạn mức: thanh Tuần, thanh Bổ sung, ngày đặt lại và giờ đọc. */
export function MuseQuotaCell({ usage, now = new Date() }: MuseCellProps) {
  const { t, i18n } = useTranslation()
  const tipId = useId()
  const [extraTipOpen, setExtraTipOpen] = useState(false)
  const quota = usage.quota
  if (!quota) {
    let text = t('muse.never')
    if (usage.reading) text = t('muse.reading')
    else if (usage.error === 'signedOut') text = t('muse.signedOutShort')
    else if (usage.error === 'offline') text = t('muse.offline')
    else if (usage.error === 'unreadable') text = t('muse.unreadable')
    return (
      <div className="muse-cell muse-quota">
        <span className="table-muted">{text}</span>
      </div>
    )
  }

  const language = i18n.language
  const tone = museTone(usage)
  const allOut = tone === 'allOut'
  const old = isOldUsage(usage, now)
  const readAt = usage.readAt
  const title = old && readAt !== null ? t('muse.old', { time: shortTime(readAt, now) }) : undefined

  const weekUsed = quota.weekUsed
  const weekOut = weekUsed !== null && weekUsed >= 100
  const weekRounded = weekUsed === null ? 0 : Math.max(0, Math.min(100, Math.round(weekUsed)))
  let weekText: string
  if (weekUsed === null) weekText = t('muse.unknown')
  else weekText = t('muse.used', { value: percentText(weekUsed) })
  const weekTone = weekOut ? ' used-up' : tone === 'weekLow' ? ' week-low' : ''
  const weekValueClass = `muse-value${weekTone}`
  const weekBarClass = `muse-bar${weekTone}`
  const weekWidth = `${weekRounded}%`

  const extraUsed = quota.extraUsed
  const extraLeft = quota.extraLeft
  const noExtra = extraUsed === null && extraLeft === null
  const extraOut =
    !noExtra && ((extraLeft !== null && extraLeft <= 0) || (extraUsed !== null && extraUsed >= 100))
  const extraTone = extraOut && allOut ? ' used-up' : ''
  const extraValueClass = `muse-value${extraTone}`
  const extraBarClass = extraTone ? `muse-bar${extraTone}` : 'muse-bar extra'
  let extraText: string
  if (extraLeft !== null) {
    extraText = t('muse.tokensLeft', { value: formatTokens(extraLeft, language) })
  } else if (extraUsed !== null) {
    extraText = t('muse.used', { value: percentText(extraUsed) })
  } else {
    extraText = t('muse.noExtra')
  }
  const extraRounded = extraOut
    ? 100
    : extraUsed === null
      ? 0
      : Math.max(0, Math.min(100, Math.round(extraUsed)))
  const extraWidth = `${extraRounded}%`
  const extraDetail =
    extraUsed !== null && extraLeft !== null
      ? t('muse.extraDetail', {
          used: percentText(extraUsed),
          left: formatTokens(extraLeft, language),
        })
      : null

  let note: string | null = null
  if (usage.reading) {
    note = t('muse.reading')
  } else if (usage.error === 'offline') {
    note = t('muse.offline')
  } else if (usage.error === 'unreadable') {
    note = t('muse.unreadable')
  } else if (old) {
    note = readAt === null ? null : t('muse.old', { time: shortTime(readAt, now) })
  } else if (readAt !== null) {
    const read = t('muse.readAt', { time: shortTime(readAt, now) })
    note =
      quota.weekResetsOn === null
        ? read
        : `${t('muse.resets', { date: shortDate(quota.weekResetsOn) })} · ${read}`
  }

  return (
    <div className={old ? 'muse-cell muse-quota muse-old' : 'muse-cell muse-quota'} title={title}>
      <div className="muse-line">
        <span>{t('muse.week')}</span>
        <span className={weekValueClass}>{weekText}</span>
      </div>
      <div
        role="meter"
        aria-label={t('muse.week')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={weekRounded}
        className={weekBarClass}
      >
        <span style={{ width: weekWidth }} />
      </div>
      <div
        className="muse-extra"
        onMouseEnter={() => {
          setExtraTipOpen(true)
        }}
        onMouseLeave={() => {
          setExtraTipOpen(false)
        }}
      >
        <div className="muse-line">
          <span>{t('muse.extra')}</span>
          <span className={extraValueClass}>{extraText}</span>
        </div>
        <div
          role="meter"
          aria-label={t('muse.extra')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={extraRounded}
          aria-valuetext={extraDetail ?? undefined}
          className={extraBarClass}
        >
          <span style={{ width: extraWidth }} />
        </div>
        {extraDetail !== null && extraTipOpen && (
          <ColumnTip id={tipId} text={extraDetail} onClose={() => setExtraTipOpen(false)} />
        )}
      </div>
      {note !== null && <span className="muse-note">{note}</span>}
    </div>
  )
}

/** Phần chưa đọc của hai ô Video và Tác vụ: một dòng mờ duy nhất. */
function UnreadNote({ usage }: { usage: MuseUsage }) {
  const { t } = useTranslation()
  let text: string
  if (usage.chatsReading) text = t('muse.reading')
  else if (usage.chatsError === 'signedOut') text = t('muse.signedOutShort')
  else if (usage.chatsError === 'offline') text = t('muse.offline')
  else if (usage.chatsError === 'unreadable') text = t('muse.chatsUnread')
  else text = t('muse.never')
  return <span className="table-muted">{text}</span>
}

/** Cột Video: số video hôm nay, tổng độ dài, số video chưa rõ độ dài và giờ đọc khung chat. */
export function MuseVideosCell({ usage, now = new Date() }: MuseCellProps) {
  const { t } = useTranslation()
  const old = isOldChats(usage, now)
  const className = old ? 'muse-cell muse-old' : 'muse-cell'
  const title = t('muse.videosHint')
  const readAt = usage.chatsReadAt
  if (readAt === null) {
    return (
      <div className={className} title={title}>
        <UnreadNote usage={usage} />
      </div>
    )
  }

  const note = usage.chatsReading
    ? t('muse.reading')
    : t('muse.updated', { time: shortTime(readAt, now) })
  let errorText: string | null = null
  if (!usage.chatsReading && usage.chatsError !== null) {
    if (usage.chatsError === 'offline') errorText = t('muse.offline')
    else if (usage.chatsError === 'signedOut') errorText = t('muse.signedOutShort')
    else if (usage.chatsError === 'unreadable') errorText = t('muse.chatsUnread')
    else if (usage.chatsError === 'partial') errorText = t('muse.chatsPartial')
  }

  return (
    <div className={className} title={title}>
      <strong>{`${usage.videosToday} / ${videoLength(usage)}`}</strong>
      {usage.videosWithoutLength > 0 && (
        <span className="muse-note">
          {t('muse.lengthMissing', { count: usage.videosWithoutLength })}
        </span>
      )}
      <span className="muse-note">{note}</span>
      {errorText !== null && <span className="muse-note muse-unread">{errorText}</span>}
    </div>
  )
}

/** Cột Tác vụ: số yêu cầu tạo video hôm nay và số yêu cầu đã có video. */
export function MuseTasksCell({ usage, now = new Date() }: MuseCellProps) {
  const { t } = useTranslation()
  const old = isOldChats(usage, now)
  const className = old ? 'muse-cell muse-old' : 'muse-cell'
  const title = t('muse.requestsHint')
  if (usage.chatsReadAt === null) {
    return (
      <div className={className} title={title}>
        <UnreadNote usage={usage} />
      </div>
    )
  }

  return (
    <div className={className} title={title}>
      <strong>{t('muse.requests', { count: usage.requestsToday })}</strong>
      {usage.requestsToday > 0 && (
        <span className="muse-note">
          {t('muse.requestsWithVideo', { count: usage.requestsWithVideo })}
        </span>
      )}
    </div>
  )
}

/** Dòng "Cookie tốt" / "Hết đăng nhập" ở cột Cookie; chưa biết thì không hiện gì. */
export function MuseLoginMark({ usage }: MuseCellProps) {
  const { t } = useTranslation()
  if (usage.error === 'signedOut') {
    return <span className="muse-signed-out">{t('muse.signedOut')}</span>
  }
  if (usage.error === null && usage.readAt !== null) {
    return <span className="muse-signed-in">{t('muse.signedIn')}</span>
  }
  return null
}

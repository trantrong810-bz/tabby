import { useTranslation } from 'react-i18next'
import type { AiTabActivity } from '../../../shared/types'
import { aiActionText, aiState } from '../ai-text'
import { AiMark } from './AiMark'

export interface AiPillProps {
  tab: AiTabActivity
  onStop: () => void
  onResume: () => void
}

/** Dòng báo nổi ở giữa phía trên trang web AI đang dùng (trang `#ai-pill`). */
export function AiPill({ tab, onStop, onResume }: AiPillProps) {
  const { t } = useTranslation()
  const state = aiState(tab)
  const stopped = state === 'stopped'
  return (
    <div className={'ai-pill ' + state} role="status">
      <AiMark state={state} />
      <b>{t(`ai.pill.${state}`)}</b>
      {!stopped && <span className="ai-pill-action">{aiActionText(t, tab, true)}</span>}
      {stopped ? (
        <button type="button" className="btn btn-sm" onClick={onResume}>
          {t('ai.resumeTab')}
        </button>
      ) : (
        <button type="button" className="btn btn-sm" onClick={onStop}>
          {t('ai.stopTab')}
        </button>
      )}
    </div>
  )
}

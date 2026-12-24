import type { PointerEvent as ReactPointerEvent } from 'react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AiTabActivity } from '../../../shared/types'
import type { AiState } from '../ai-text'
import { aiActionText, aiName, aiState } from '../ai-text'
import { AiMark } from './AiMark'
import { ChevronDownIcon } from './icons'

export interface AiPanelProps {
  /** Ít nhất một tab. */
  tabs: AiTabActivity[]
  onStop: (browserId: number) => void
  onResume: (browserId: number) => void
  onStopAll: () => void
  onResumeAll: () => void
  onOpen: (browserId: number) => void
  /** Kéo bảng: chênh lệch so với lần gọi trước (px màn hình). */
  onMove: (dx: number, dy: number) => void
}

/** Bảng bị gỡ khi AI nghỉ: lần sau hiện lại vẫn thu nhỏ hay mở như người dùng đã để. */
const COLLAPSED_KEY = 'aiPanelCollapsed'

/** Bảng nổi góc dưới phải, như TeamViewer: mọi tab AI đang dùng và nút Dừng (trang `#ai-panel`). */
export function AiPanel({
  tabs,
  onStop,
  onResume,
  onStopAll,
  onResumeAll,
  onOpen,
  onMove,
}: AiPanelProps) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1')
  const drag = useRef<{ x: number; y: number } | null>(null)

  const runningTabs = tabs.filter((tab) => !tab.stopped)
  const running = runningTabs.length
  const mark: AiState =
    running === 0 ? 'stopped' : runningTabs.every((tab) => tab.kind === 'view') ? 'view' : 'control'
  const toggleLabel = collapsed ? t('ai.expand') : t('ai.collapse')

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    if (event.target instanceof Element && event.target.closest('button')) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    drag.current = { x: event.screenX, y: event.screenY }
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const last = drag.current
    if (!last) return
    drag.current = { x: event.screenX, y: event.screenY }
    onMove(event.screenX - last.x, event.screenY - last.y)
  }

  const endDrag = () => {
    drag.current = null
  }

  return (
    <section
      className={'ai-panel' + (running === 0 ? ' stopped' : '') + (collapsed ? ' collapsed' : '')}
      aria-label={t('ai.panel')}
    >
      <div
        className="ai-panel-head"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <AiMark state={mark} />
        <span className="ai-panel-title" role="status">
          {running > 0
            ? t('ai.using', { count: running })
            : t('ai.stoppedCount', { count: tabs.length })}
        </span>
        <button
          type="button"
          className="btn btn-icon ai-panel-toggle"
          aria-expanded={!collapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          onClick={() => {
            localStorage.setItem(COLLAPSED_KEY, collapsed ? '0' : '1')
            setCollapsed(!collapsed)
          }}
        >
          <ChevronDownIcon />
        </button>
      </div>
      {!collapsed && (
        <>
          <ul className="ai-panel-list">
            {tabs.map((tab) => {
              const state = aiState(tab)
              const name = aiName(t, tab)
              const stopped = state === 'stopped'
              return (
                <li className="ai-panel-row" key={tab.browserId}>
                  <AiMark state={state} />
                  <button
                    type="button"
                    className="ai-panel-go"
                    title={name}
                    onClick={() => onOpen(tab.browserId)}
                  >
                    <span className="ai-panel-name">{name}</span>
                    <span className="ai-panel-action">{aiActionText(t, tab, false)}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={stopped ? t('ai.resumeName', { name }) : t('ai.stopName', { name })}
                    onClick={() => (stopped ? onResume(tab.browserId) : onStop(tab.browserId))}
                  >
                    {stopped ? t('ai.resume') : t('ai.stop')}
                  </button>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            className="btn ai-panel-all"
            onClick={running > 0 ? onStopAll : onResumeAll}
          >
            {running > 0 ? t('ai.stopAll') : t('ai.resumeAll')}
          </button>
        </>
      )}
    </section>
  )
}

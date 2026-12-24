import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { AiOverlayPart } from '../../shared/types'
import { AiPanel } from './components/AiPanel'
import { AiPill } from './components/AiPill'
import { useAiActivity } from './hooks/useAiActivity'
import { LANGUAGE_STORAGE_KEY } from './i18n'

/**
 * Trang của lớp nổi trên trang web (`#ai-pill`, `#ai-panel`): nền trong suốt, tự báo cỡ nội dung cho
 * main đặt vùng vừa khít.
 */
export function AiOverlayApp({ part }: { part: AiOverlayPart }) {
  const { i18n } = useTranslation()
  const { tabs, shownId } = useAiActivity()
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('ai-overlay')
    return () => root.classList.remove('ai-overlay')
  }, [])

  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const report = (): void => {
      const rect = box.getBoundingClientRect()
      const width = Math.ceil(rect.width)
      const height = Math.ceil(rect.height)
      if (width === 0 || height === 0) return
      void window.api.setAiOverlaySize(part, { width, height }).catch(() => undefined)
    }
    const observer = new ResizeObserver(report)
    observer.observe(box)
    return () => observer.disconnect()
  }, [part])

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== LANGUAGE_STORAGE_KEY) return
      const next = event.newValue
      if (next !== 'vi' && next !== 'en') return
      void i18n.changeLanguage(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [i18n])

  const shown = part === 'pill' ? tabs.find((tab) => tab.browserId === shownId) : undefined
  const stop = (ids: number[] | null): void => {
    void window.api.stopAi(ids).catch(() => undefined)
  }
  const resume = (ids: number[] | null): void => {
    void window.api.resumeAi(ids).catch(() => undefined)
  }

  return (
    <div className={'ai-overlay-box ' + part} ref={boxRef}>
      {part === 'panel' && tabs.length > 0 && (
        <AiPanel
          tabs={tabs}
          onStop={(id) => stop([id])}
          onResume={(id) => resume([id])}
          onStopAll={() => stop(null)}
          onResumeAll={() => resume(null)}
          onOpen={(id) => void window.api.goToAiTab(id).catch(() => undefined)}
          onMove={(dx, dy) => void window.api.moveAiPanel(dx, dy).catch(() => undefined)}
        />
      )}
      {part === 'pill' && shown && (
        <AiPill
          tab={shown}
          onStop={() => stop([shown.browserId])}
          onResume={() => resume([shown.browserId])}
        />
      )}
    </div>
  )
}

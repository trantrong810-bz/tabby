import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MetricsSample, TabState } from '../../../shared/types'
import { formatMB } from '../format'

export interface MetricsPanelProps {
  sample: MetricsSample | null
  /** Tab đang có (để đếm theo trạng thái: chạy, ngủ, đã đóng). */
  tabs?: TabState[]
  /** Mở n tab thử; trả số tab đã mở thêm. */
  onOpenTestTabs: (n: number) => Promise<number>
  /** Xuất CSV; trả đường dẫn đã lưu hoặc null nếu hủy. */
  onExport: () => Promise<string | null>
}

/**
 * Màn hình đo RAM, `<section aria-labelledby>` với tiêu đề `<h2>` t('metrics.title'):
 * - sample null → t('metrics.waiting').
 * - Ba số (dùng formatMB từ '../format' với ngôn ngữ hiện tại): t('metrics.appTotal') = appMemoryKB,
 *   t('metrics.freeSystem') = freeSystemKB, t('metrics.tabCount') = tabCount; mỗi số là
 *   `<dl>`: `<dt>` nhãn, `<dd>` giá trị.
 * - Bảng `<table>` cột t('metrics.account'), t('metrics.memory'): mỗi tab một dòng, sắp RAM giảm dần;
 *   không có tab → t('metrics.none') thay cho bảng.
 * - Ô số `<input type="number" min=1 max=60>` nhãn t('metrics.testCount'), mặc định 10; nút
 *   t('metrics.openTest', { n }) gọi onOpenTestTabs(n), xong hiện t('metrics.opened', { n: kết quả }).
 *   Nút bị disabled khi giá trị không phải số nguyên 1..60.
 * - Nút t('metrics.export') gọi onExport; có đường dẫn thì hiện t('metrics.exported', { path }).
 * - Dòng ghi chú t('metrics.note').
 * - GĐ 2 đợt 4: thêm trần RAM (ramCapKB), số tab theo trạng thái (đang chạy gồm tab đang xem, đang
 *   ngủ, đã đóng) và thông báo khi đang luân phiên (sample.rotating).
 */
export function MetricsPanel({
  sample,
  tabs: openTabs = [],
  onOpenTestTabs,
  onExport,
}: MetricsPanelProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const countId = `${titleId}-count`
  const [countText, setCountText] = useState('10')
  const [opened, setOpened] = useState<number | null>(null)
  const [exported, setExported] = useState<string | null>(null)

  const parsed = Number(countText)
  const countValid =
    countText.trim() !== '' && Number.isInteger(parsed) && parsed >= 1 && parsed <= 60

  const openTest = async () => {
    if (!countValid) return
    const openedCount = await onOpenTestTabs(parsed)
    setOpened(openedCount)
  }

  const handleExport = async () => {
    const path = await onExport()
    if (path) setExported(path)
  }

  const count = (status: TabState['status']): number =>
    openTabs.filter((tab) => tab.status === status).length
  const tabs = sample ? [...sample.tabs].sort((a, b) => b.memoryKB - a.memoryKB) : []

  return (
    <section className="metrics-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('metrics.title')}</h2>
      {sample === null ? (
        <p>{t('metrics.waiting')}</p>
      ) : (
        <>
          <dl className="metrics-summary">
            <dt>{t('metrics.appTotal')}</dt>
            <dd>{formatMB(sample.appMemoryKB, i18n.language)}</dd>
            <dt>{t('metrics.freeSystem')}</dt>
            <dd>{formatMB(sample.freeSystemKB, i18n.language)}</dd>
            <dt>{t('metrics.ramCap')}</dt>
            <dd>{formatMB(sample.ramCapKB, i18n.language)}</dd>
            <dt>{t('metrics.tabCount')}</dt>
            <dd>{sample.tabCount}</dd>
          </dl>
          {openTabs.length > 0 && (
            <dl className="metrics-summary" aria-label={t('metrics.byStatus')}>
              <dt>{t('metrics.statusRunning')}</dt>
              <dd>{count('active') + count('running')}</dd>
              <dt>{t('metrics.statusSleeping')}</dt>
              <dd>{count('sleeping')}</dd>
              <dt>{t('metrics.statusUnloaded')}</dt>
              <dd>{count('unloaded')}</dd>
            </dl>
          )}
          {sample.rotating && (
            <p className="notice notice-warning" role="status">
              {t('metrics.rotating')}
            </p>
          )}
          {tabs.length === 0 ? (
            <p>{t('metrics.none')}</p>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>{t('metrics.account')}</th>
                  <th>{t('metrics.memory')}</th>
                </tr>
              </thead>
              <tbody>
                {tabs.map((tab) => (
                  <tr key={tab.accountId}>
                    <td>{tab.label}</td>
                    <td>{formatMB(tab.memoryKB, i18n.language)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
      <div className="metrics-actions">
        {/* Nhãn trên, ô dưới như mọi ô khác (rà soát giao diện đợt 3, mục 11). */}
        <div className="field">
          <label className="field-label" htmlFor={countId}>
            {t('metrics.testCount')}
          </label>
          <input
            id={countId}
            className="input"
            type="number"
            min={1}
            max={60}
            value={countText}
            onChange={(event) => setCountText(event.target.value)}
          />
        </div>
        <button
          type="button"
          className="btn"
          disabled={!countValid}
          onClick={() => void openTest()}
        >
          {t('metrics.openTest', { n: countValid ? parsed : '…' })}
        </button>
        <button type="button" className="btn" onClick={() => void handleExport()}>
          {t('metrics.export')}
        </button>
      </div>
      {opened !== null && <p>{t('metrics.opened', { n: opened })}</p>}
      {exported !== null && <p>{t('metrics.exported', { path: exported })}</p>}
      <p className="metrics-note">{t('metrics.note')}</p>
    </section>
  )
}

import { useTranslation } from 'react-i18next'
import type { McpAuditEntry } from '../../../shared/types'
import { useColumnWidths } from '../hooks/useColumnWidths'
import { EmptyState } from './EmptyState'
import { SortableTh, useTableSort } from './SortableTh'

export interface McpAuditLogProps {
  /** Mới nhất trước (giữ nguyên thứ tự). */
  entries: McpAuditEntry[]
  onRefresh: () => void
}

type AuditSortKey = 'at' | 'client' | 'tool' | 'args' | 'result'
const COLS: readonly AuditSortKey[] = ['at', 'client', 'tool', 'args', 'result']
const auditSortValue = (e: McpAuditEntry, key: AuditSortKey): string | null => e[key]

/**
 * Bấm tiêu đề cột để sắp xếp (mặc định mới nhất trước). Không tự cập nhật: bấm "Làm mới" để tải lệnh mới.
 * <section className="mcp-audit" aria-labelledby=…>: <h3> t('mcp.audit') + nút t('mcp.refresh') → onRefresh().
 * Không có dòng → <p> t('mcp.auditEmpty'). Có → <table> cột: t('mcp.time'), t('mcp.client'), t('mcp.tool'),
 * t('mcp.args'), t('mcp.result'). Thời điểm: new Date(at).toLocaleString(i18n.language).
 * client null → '—'. Tham số trong <code>. Dòng có result khác 'ok' thêm className "mcp-audit-bad".
 */
export function McpAuditLog({ entries, onRefresh }: McpAuditLogProps) {
  const { t, i18n } = useTranslation()
  const { sort, toggle, sorted } = useTableSort(entries, auditSortValue, i18n.language)
  const sizing = useColumnWidths('tabby.auditColumnWidths.v1', COLS)
  const label: Record<AuditSortKey, string> = {
    at: t('mcp.time'),
    client: t('mcp.client'),
    tool: t('mcp.tool'),
    args: t('mcp.args'),
    result: t('mcp.result'),
  }

  return (
    <section className="mcp-audit" aria-labelledby="mcp-audit-title">
      <h3 id="mcp-audit-title" className="sr-only">
        {t('mcp.audit')}
      </h3>
      <div className="mcp-audit-head">
        <p className="mcp-audit-hint">{t('mcp.auditRetention', { days: 90 })}</p>
        <button type="button" className="btn btn-sm" onClick={onRefresh}>
          {t('mcp.refresh')}
        </button>
      </div>
      {entries.length === 0 ? (
        <EmptyState title={t('mcp.auditEmpty')} hint={t('mcp.auditEmptyHint')} />
      ) : (
        <div className="mcp-audit-scroll">
          <table className="mcp-audit-table">
            <thead>
              <tr>
                {COLS.map((key) => (
                  <SortableTh
                    key={key}
                    sortKey={key}
                    sort={sort}
                    onSort={toggle}
                    sizing={sizing}
                    label={label[key]}
                  >
                    {label[key]}
                  </SortableTh>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((entry) => (
                <tr key={entry.id} className={entry.result !== 'ok' ? 'mcp-audit-bad' : undefined}>
                  <td style={sizing.style('at')}>
                    {new Date(entry.at).toLocaleString(i18n.language)}
                  </td>
                  <td style={sizing.style('client')}>{entry.client ?? '—'}</td>
                  <td style={sizing.style('tool')}>{entry.tool}</td>
                  <td style={sizing.style('args')}>
                    <code>{entry.args}</code>
                  </td>
                  <td style={sizing.style('result')}>{entry.result}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

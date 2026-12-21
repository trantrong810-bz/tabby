// KHUNG – DeepSeek viết thân. Không đổi tên/props.
import { useTranslation } from 'react-i18next'
import type { McpAuditEntry } from '../../../shared/types'

export interface McpAuditLogProps {
  /** Mới nhất trước (giữ nguyên thứ tự). */
  entries: McpAuditEntry[]
  onRefresh: () => void
}

/**
 * <section className="mcp-audit" aria-labelledby=…>: <h3> t('mcp.audit') + nút t('mcp.refresh') → onRefresh().
 * Không có dòng → <p> t('mcp.auditEmpty'). Có → <table> cột: t('mcp.time'), t('mcp.client'), t('mcp.tool'),
 * t('mcp.args'), t('mcp.result'). Thời điểm: new Date(at).toLocaleString(i18n.language).
 * client null → '—'. Tham số trong <code>. Dòng có result khác 'ok' thêm className "mcp-audit-bad".
 */
export function McpAuditLog({ entries, onRefresh }: McpAuditLogProps) {
  const { t, i18n } = useTranslation()

  return (
    <section className="mcp-audit" aria-labelledby="mcp-audit-title">
      <div className="mcp-audit-head">
        <h3 id="mcp-audit-title" className="sr-only">
          {t('mcp.audit')}
        </h3>
        <button type="button" className="btn" onClick={onRefresh}>
          {t('mcp.refresh')}
        </button>
      </div>
      <p className="mcp-audit-hint">{t('mcp.auditRetention', { days: 90 })}</p>
      {entries.length === 0 ? (
        <p>{t('mcp.auditEmpty')}</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">{t('mcp.time')}</th>
              <th scope="col">{t('mcp.client')}</th>
              <th scope="col">{t('mcp.tool')}</th>
              <th scope="col">{t('mcp.args')}</th>
              <th scope="col">{t('mcp.result')}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className={entry.result !== 'ok' ? 'mcp-audit-bad' : undefined}>
                <td>{new Date(entry.at).toLocaleString(i18n.language)}</td>
                <td>{entry.client ?? '—'}</td>
                <td>{entry.tool}</td>
                <td>
                  <code>{entry.args}</code>
                </td>
                <td>{entry.result}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

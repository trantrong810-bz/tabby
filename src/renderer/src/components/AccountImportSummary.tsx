import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountImportRowResult } from '../../../shared/types'
import { ImportTypeCell, type AccountImportTableProps } from './AccountImportTable'

type RowResult = AccountImportRowResult | 'importing' | undefined

interface SummaryRow {
  key: string
  name: string
  typeId: number | null
  ok: number
  failed: number
}

function isOk(result: RowResult): boolean {
  return result !== undefined && result !== 'importing' && result.ok
}

function groupKey(typeId: number | null | undefined, typeName: string): string {
  if (typeId !== null && typeId !== undefined) return `id:${typeId}`
  return `name:${typeName}`
}

/** Bảng tổng kết theo loại. */
export function AccountImportSummary({
  rows,
  results,
  types,
}: Pick<AccountImportTableProps, 'rows' | 'results' | 'types'>) {
  const { t } = useTranslation()

  const summary = useMemo(() => {
    const byKey = new Map<string, SummaryRow>()
    for (const row of rows) {
      const key = groupKey(row.typeId, row.typeName)
      let entry = byKey.get(key)
      if (!entry) {
        entry = { key, name: row.typeName, typeId: row.typeId, ok: 0, failed: 0 }
        byKey.set(key, entry)
      }
      if (isOk(results.get(row.index))) entry.ok += 1
      else entry.failed += 1
    }
    return Array.from(byKey.values())
  }, [rows, results])

  const totalOk = summary.reduce((sum, row) => sum + row.ok, 0)
  const totalFailed = summary.reduce((sum, row) => sum + row.failed, 0)

  return (
    <table className="table">
      <thead>
        <tr>
          <th scope="col">{t('accountImport.summaryCol.type')}</th>
          <th scope="col">{t('accountImport.summaryCol.ok')}</th>
          <th scope="col">{t('accountImport.summaryCol.failed')}</th>
        </tr>
      </thead>
      <tbody>
        {summary.map((row) => (
          <tr key={row.key}>
            <td>
              <ImportTypeCell typeId={row.typeId} typeName={row.name} types={types} />
            </td>
            <td>{row.ok}</td>
            <td>{row.failed}</td>
          </tr>
        ))}
        <tr>
          <td>{t('accountImport.summaryCol.total')}</td>
          <td>{totalOk}</td>
          <td>{totalFailed}</td>
        </tr>
      </tbody>
    </table>
  )
}

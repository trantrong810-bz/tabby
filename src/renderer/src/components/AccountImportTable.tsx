import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { AccountImportRow, AccountImportRowResult } from '../../../shared/types'
import { accountImportReason } from '../account-import-reason'

export interface AccountImportTableProps {
  rows: AccountImportRow[]
  results: ReadonlyMap<number, AccountImportRowResult | 'importing'>
  onOpenAccount: (accountId: number) => void
  onViewCookies: (row: AccountImportRow) => void
}

type RowResult = AccountImportRowResult | 'importing' | undefined

function statusText(t: TFunction, row: AccountImportRow, result: RowResult): string {
  if (result === 'importing') return t('accountImport.status.importing')
  if (result) {
    if (result.ok) {
      if (result.cookiesFailed > 0) {
        return t('accountImport.status.importedCookiesFailed', { count: result.cookiesFailed })
      }
      return t('accountImport.status.imported')
    }
    if (result.reason === 'duplicate') {
      return t('accountImport.status.duplicateAccount', { id: result.duplicateOfAccount })
    }
    return t('accountImport.status.failed')
  }
  if (row.status === 'error') {
    return t('accountImport.status.error', { reason: accountImportReason(t, row) })
  }
  if (row.status === 'duplicate') {
    if (row.duplicateOfAccount !== undefined) {
      return t('accountImport.status.duplicateAccount', { id: row.duplicateOfAccount })
    }
    return t('accountImport.status.duplicateRow', { stt: row.duplicateOfStt ?? '' })
  }
  const valid = t('accountImport.status.valid')
  return row.noDuplicateCheck ? `${valid} · ${t('accountImport.status.noCheck')}` : valid
}

interface RowProps {
  row: AccountImportRow
  result: RowResult
  onOpenAccount: (accountId: number) => void
  onViewCookies: (row: AccountImportRow) => void
}

const Row = memo(function Row({ row, result, onOpenAccount, onViewCookies }: RowProps) {
  const { t } = useTranslation()
  const accountId = result && result !== 'importing' && result.ok ? result.accountId : null
  return (
    <tr>
      <td>{row.stt}</td>
      <td>
        {accountId !== null && (
          <button
            type="button"
            className="link-button"
            aria-label={t('accountImport.openAccount', { id: accountId })}
            onClick={() => onOpenAccount(accountId)}
          >
            #{accountId}
          </button>
        )}
      </td>
      <td>{row.label}</td>
      <td>{row.typeName}</td>
      <td>{row.username}</td>
      <td>{row.hasPassword ? t('accountImport.yes') : t('accountImport.no')}</td>
      <td title={row.notes}>{row.notes}</td>
      <td>
        {row.cookieCount > 0 && (
          <button
            type="button"
            className="link-button"
            aria-label={t('accountImport.viewCookies', { stt: row.stt })}
            onClick={() => onViewCookies(row)}
          >
            {row.cookieCount}
          </button>
        )}
      </td>
      <td>{statusText(t, row, result)}</td>
    </tr>
  )
})

export function AccountImportTable({
  rows,
  results,
  onOpenAccount,
  onViewCookies,
}: AccountImportTableProps) {
  const { t } = useTranslation()
  return (
    <table className="table">
      <thead>
        <tr>
          <th scope="col">{t('accountImport.col.stt')}</th>
          <th scope="col">{t('accountImport.col.id')}</th>
          <th scope="col">{t('accountImport.col.label')}</th>
          <th scope="col">{t('accountImport.col.type')}</th>
          <th scope="col">{t('accountImport.col.username')}</th>
          <th scope="col">{t('accountImport.col.password')}</th>
          <th scope="col">{t('accountImport.col.notes')}</th>
          <th scope="col">{t('accountImport.col.cookies')}</th>
          <th scope="col">{t('accountImport.col.status')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <Row
            key={row.index}
            row={row}
            result={results.get(row.index)}
            onOpenAccount={onOpenAccount}
            onViewCookies={onViewCookies}
          />
        ))}
      </tbody>
    </table>
  )
}

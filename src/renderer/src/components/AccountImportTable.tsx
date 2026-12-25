import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { AccountImportRow, AccountImportRowResult, AccountType } from '../../../shared/types'
import { TypeIcon } from './TypeIcon'
import { accountImportReason } from '../account-import-reason'

export interface AccountImportTableProps {
  rows: AccountImportRow[]
  results: ReadonlyMap<number, AccountImportRowResult | 'importing'>
  onOpenAccount: (accountId: number) => void
  onViewCookies: (row: AccountImportRow) => void
  /** Loại trong app, để ô Loại có icon và tên đúng như trong app. */
  types?: readonly AccountType[]
}

/**
 * Ô Loại: luôn có icon đằng trước (chủ dự án 2026-12-22). Loại có trong app thì dùng icon và tên của
 * app; loại chưa có thì icon chữ cái đầu và tên như trong file.
 */
export function ImportTypeCell({
  typeId,
  typeName,
  types = [],
  iconOnly = false,
}: {
  typeId: number | null
  typeName: string
  types?: readonly AccountType[]
  /** Chỉ icon (chip lọc có chữ riêng). */
  iconOnly?: boolean
}) {
  const type = typeId === null ? undefined : types.find((x) => x.id === typeId)
  const name = type?.name ?? typeName
  const icon = <TypeIcon type={type ?? { name, icon: null, autoIcon: null }} />
  if (iconOnly) return icon
  return (
    <span className="table-type">
      {icon}
      <span>{name}</span>
    </span>
  )
}

type RowResult = AccountImportRowResult | 'importing' | undefined

/** Chữ ở cột Trạng thái (cũng dùng cho ô tìm của hộp nhập). */
export function importStatusText(t: TFunction, row: AccountImportRow, result: RowResult): string {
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

/** Nhóm màu của ô Trạng thái (chủ dự án 2026-12-22: "cần có màu để phân biệt các trạng thái"). */
type StatusKind = 'valid' | 'error' | 'duplicate' | 'importing' | 'imported' | 'partial'

function statusKind(row: AccountImportRow, result: RowResult): StatusKind {
  if (result === 'importing') return 'importing'
  if (result) {
    if (result.ok) return result.cookiesFailed > 0 ? 'partial' : 'imported'
    return result.reason === 'duplicate' ? 'duplicate' : 'error'
  }
  if (row.status === 'error') return 'error'
  if (row.status === 'duplicate') return 'duplicate'
  return 'valid'
}

interface RowProps {
  row: AccountImportRow
  result: RowResult
  onOpenAccount: (accountId: number) => void
  onViewCookies: (row: AccountImportRow) => void
  types?: readonly AccountType[]
}

const Row = memo(function Row({ row, result, onOpenAccount, onViewCookies, types }: RowProps) {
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
      <td className="account-import-cut" title={row.nickname}>
        {row.nickname || <span className="table-muted">{t('accountImport.autoNickname')}</span>}
      </td>
      <td>
        <ImportTypeCell typeId={row.typeId} typeName={row.typeName} types={types} />
      </td>
      <td className="account-import-cut" title={row.username}>
        {row.username}
      </td>
      <td>{row.hasPassword ? t('accountImport.yes') : t('accountImport.no')}</td>
      <td className="account-import-cut" title={row.notes}>
        {row.notes}
      </td>
      <td>
        {/* Cả dòng chưa có cookie cũng mở được: thêm hoặc nhập cookie cho dòng đó. */}
        {(row.cookieCount > 0 || !result) && (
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
      <td className="account-import-status">
        <span className={`import-status import-status-${statusKind(row, result)}`}>
          {importStatusText(t, row, result)}
        </span>
      </td>
    </tr>
  )
})

export function AccountImportTable({
  rows,
  results,
  onOpenAccount,
  onViewCookies,
  types,
}: AccountImportTableProps) {
  const { t } = useTranslation()
  return (
    <div className="account-import-table-wrap">
      <table className="table account-import-table">
        <thead>
          <tr>
            <th scope="col">{t('accountImport.col.stt')}</th>
            <th scope="col">{t('accountImport.col.id')}</th>
            <th scope="col">{t('accountImport.col.nickname')}</th>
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
              types={types}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

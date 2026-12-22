import type { AccountImportRow, AccountImportRowResult } from '../../../shared/types'

export interface AccountImportTableProps {
  rows: AccountImportRow[]
  results: ReadonlyMap<number, AccountImportRowResult | 'importing'>
  onOpenAccount: (accountId: number) => void
  onViewCookies: (row: AccountImportRow) => void
}
export function AccountImportTable(props: AccountImportTableProps) {
  void props
  return null
}

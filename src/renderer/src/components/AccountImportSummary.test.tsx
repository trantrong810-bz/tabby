import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { expect, it } from 'vitest'
import type { AccountImportRow, AccountImportRowResult } from '../../../shared/types'
import { initI18n } from '../i18n'
import { AccountImportSummary } from './AccountImportSummary'

/** Chữ của ô, bỏ icon loại (chữ cái đầu chỉ để nhìn, trình đọc màn hình bỏ qua). */
const visibleText = (el: Element): string => {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.type-icon').forEach((icon) => icon.remove())
  return copy.textContent ?? ''
}

// Task 3b của docs/plans/nhap-tai-khoan.md: bảng tổng kết theo loại.
const row = (index: number, typeName: string, typeId: number | null): AccountImportRow => ({
  index,
  stt: String(index),
  nickname: '',
  typeName,
  typeId,
  username: '',
  hasPassword: false,
  notes: '',
  cookieCount: 0,
  status: 'valid',
  noDuplicateCheck: false,
})

it('counts imported and other rows per type, in file order, with a total', async () => {
  const i18n = await initI18n()
  const rows = [
    row(1, 'Muse', 2),
    row(2, 'Facebook', 1),
    row(3, 'muse', 2),
    row(4, 'Zalo', null),
    row(5, 'Facebook', 1),
  ]
  const results = new Map<number, AccountImportRowResult | 'importing'>([
    [1, { ok: true, accountId: 100, cookiesFailed: 0 }],
    [2, { ok: false, reason: 'failed' }],
    [3, { ok: true, accountId: 101, cookiesFailed: 1 }],
  ])
  render(
    <I18nextProvider i18n={i18n}>
      <AccountImportSummary rows={rows} results={results} />
    </I18nextProvider>,
  )
  const cells = screen
    .getAllByRole('row')
    .map((r) => Array.from(r.querySelectorAll('th, td')).map(visibleText))
  expect(cells).toEqual([
    ['Loại', 'Thành công', 'Lỗi'],
    ['Muse', '2', '0'],
    ['Facebook', '0', '2'],
    ['Zalo', '0', '1'],
    ['Tổng', '2', '3'],
  ])
})

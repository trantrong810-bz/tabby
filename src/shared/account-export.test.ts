import { describe, expect, it } from 'vitest'
import {
  buildAccountExportCsv,
  exportCookieCell,
  validateExportIds,
  type AccountExportRow,
} from './account-export'
import { parseImportRows } from './account-import'
import type { AccountType } from './types'
import { ValidationError } from './validation'

function type(id: number, name: string, homeUrl: string): AccountType {
  return {
    id,
    name,
    homeUrl,
    color: null,
    icon: null,
    autoIcon: null,
    iconBg: null,
    sortOrder: id,
    mcpEnabled: false,
    mcpPageControl: false,
    aiNotes: '',
    identityCookie: '',
    updatedAt: '2026-12-22T00:00:00.000Z',
  }
}

const TYPES = [
  type(1, 'Facebook', 'https://www.facebook.com/'),
  type(2, 'Muse', 'https://muse.ai/'),
]

const cookie = (name: string, value: string, extra: object = {}) => ({
  name,
  value,
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  session: false,
  expirationDate: 1893456000,
  sameSite: 'no_restriction',
  ...extra,
})

const row = (patch: Partial<AccountExportRow> = {}): AccountExportRow => ({
  nickname: 'Shop A',
  typeName: 'Facebook',
  username: 'a@x.vn',
  password: 'p@ss',
  notes: '',
  cookies: [],
  ...patch,
})

describe('buildAccountExportCsv', () => {
  it('writes the import header, a BOM and one numbered row per account', () => {
    const file = buildAccountExportCsv([row(), row({ nickname: '', typeName: 'Muse' })], 'vi')
    expect(file.text.startsWith('\uFEFFStt,Tên gợi nhớ (không bắt buộc),Loại,')).toBe(true)
    const lines = file.text.slice(1).split('\r\n')
    expect(lines[1]).toBe('1,Shop A,Facebook,a@x.vn,p@ss,,')
    expect(lines[2]).toBe('2,,Muse,a@x.vn,p@ss,,')
    expect(file.count).toBe(2)
  })

  it('uses the English header for an English app', () => {
    expect(buildAccountExportCsv([], 'en').text).toBe(
      '\uFEFFNo.,Nickname (optional),Type,Username,Password,Notes,Cookies (JSON)\r\n',
    )
  })

  it('round-trips through the import parser cell for cell', () => {
    const tricky = row({
      nickname: 'Tên, có "ngoặc"',
      username: '  có khoảng trắng  ',
      password: 'a,b;c"d\te\nf',
      notes: 'Dòng 1\nDòng 2; còn nữa',
      cookies: [cookie('c_user', '1000'), cookie('xs', 'abc%3Adef', { session: true })],
    })
    const file = buildAccountExportCsv([tricky, row({ typeName: 'Muse', cookies: [] })], 'vi')
    const rows = parseImportRows(file.text, TYPES)
    expect(rows).toHaveLength(2)
    const [first, second] = rows
    expect(first).toMatchObject({
      stt: '1',
      nickname: 'Tên, có "ngoặc"',
      typeId: 1,
      username: 'có khoảng trắng',
      password: 'a,b;c"d\te\nf',
      notes: 'Dòng 1\nDòng 2; còn nữa',
      cookieCount: 2,
      status: 'valid',
    })
    expect(first!.records.map((r) => [r.name, r.value, r.session])).toEqual([
      ['c_user', '1000', false],
      ['xs', 'abc%3Adef', true],
    ])
    expect(first!.records[0]).toMatchObject({
      domain: '.facebook.com',
      secure: true,
      httpOnly: true,
      sameSite: 'no_restriction',
      expirationDate: 1893456000,
    })
    expect(second).toMatchObject({ stt: '2', typeId: 2, status: 'valid', cookieCount: 0 })
  })

  it('counts dropped cookies and accounts whose cookies were left out', () => {
    const many = Array.from({ length: 5001 }, (_, i) => cookie(`c${i}`, 'v'))
    const file = buildAccountExportCsv(
      [
        row({
          cookies: [
            cookie('ok', '1'),
            cookie('bad', 'v', { sameSite: 'no_restriction', secure: false }),
          ],
        }),
        row({ cookies: many }),
      ],
      'vi',
    )
    expect(file.droppedCookies).toBe(1)
    expect(file.skippedCookieRows).toBe(1)
    const rows = parseImportRows(file.text, TYPES)
    expect(rows[0]).toMatchObject({ status: 'valid', cookieCount: 1 })
    expect(rows[1]).toMatchObject({ status: 'valid', cookieCount: 0 })
  })
})

describe('exportCookieCell', () => {
  it('writes compact JSON on one line', () => {
    const cell = exportCookieCell([cookie('c_user', '1')])
    expect(cell.text).not.toContain('\n')
    expect(JSON.parse(cell.text)).toEqual([
      {
        domain: '.facebook.com',
        expirationDate: 1893456000,
        hostOnly: false,
        httpOnly: true,
        name: 'c_user',
        path: '/',
        sameSite: 'no_restriction',
        secure: true,
        session: false,
        value: '1',
      },
    ])
  })

  it('leaves the cell empty when every cookie is invalid', () => {
    expect(exportCookieCell([cookie('', 'v')])).toEqual({ text: '', dropped: 1, skipped: false })
    expect(exportCookieCell([])).toEqual({ text: '', dropped: 0, skipped: false })
  })
})

describe('validateExportIds', () => {
  it('accepts positive unique integers', () => {
    expect(validateExportIds([3, 1, 2])).toEqual([3, 1, 2])
  })

  it.each([[[]], [[0]], [[1.5]], [['1']], [[1, 1]], ['1'], [null]])('rejects %j', (v) => {
    expect(() => validateExportIds(v)).toThrow(ValidationError)
  })

  it('rejects more than 10000 ids', () => {
    expect(() => validateExportIds(Array.from({ length: 10001 }, (_, i) => i + 1))).toThrow(
      ValidationError,
    )
  })
})

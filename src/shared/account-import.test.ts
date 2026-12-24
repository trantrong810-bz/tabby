import { describe, expect, it } from 'vitest'
import {
  buildErrorRowsTsv,
  buildImportSampleCsv,
  detectDelimiter,
  duplicateKeys,
  markDuplicates,
  parseDelimited,
  parseImportCookies,
  parseImportRows,
  readImportTable,
  toPreviewRow,
  type ExistingAccountSignals,
} from './account-import'
import type { AccountType } from './types'
import { ValidationError } from './validation'

function type(id: number, name: string, homeUrl: string, identityCookie = ''): AccountType {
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
    identityCookie,
    updatedAt: '2026-12-22T00:00:00.000Z',
  }
}

const TYPES = [
  type(1, 'Facebook', 'https://www.facebook.com/', 'c_user'),
  type(2, 'Muse', 'https://muse.ai/'),
  type(3, 'Gmail', 'https://mail.google.com/'),
]

const fb = (user: string, extra: object[] = []): string =>
  JSON.stringify([{ domain: '.facebook.com', name: 'c_user', value: user, path: '/' }, ...extra])
const csvCell = (s: string): string => `"${s.replace(/"/g, '""')}"`
const HEADER = 'Stt,Tên gợi nhớ (không bắt buộc),Loại,Tên đăng nhập,Mật khẩu,Ghi chú,Cookies (JSON)'

describe('parseDelimited / detectDelimiter', () => {
  it('reads quoted cells with commas, quotes and line breaks', () => {
    expect(parseDelimited('a,"b,c","say ""hi""","x\ny"\r\n1,2,3,4\n', ',')).toEqual([
      ['a', 'b,c', 'say "hi"', 'x\ny'],
      ['1', '2', '3', '4'],
    ])
  })

  it('strips the BOM and keeps a last row without line break', () => {
    expect(parseDelimited('\uFEFFa,b\n1,2', ',')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('detects Tab (pasted from Excel), semicolon (Vietnamese Excel) and comma', () => {
    expect(detectDelimiter('a\tb\tc\n1,2')).toBe('\t')
    expect(detectDelimiter('a;b;c\n1,2,3,4,5')).toBe(';')
    expect(detectDelimiter('a,b,c')).toBe(',')
    expect(detectDelimiter('"a;b",c,d')).toBe(',')
  })
})

describe('readImportTable', () => {
  it('drops the header row, empty rows and extra columns, pads short rows', () => {
    const rows = readImportTable(`${HEADER}\n\n1,,Muse,u,p,,,extra\n2,a,Muse\n`)
    expect(rows).toEqual([
      ['1', '', 'Muse', 'u', 'p', '', ''],
      ['2', 'a', 'Muse', '', '', '', ''],
    ])
  })

  it('keeps the first row when it starts with a number (no header)', () => {
    expect(readImportTable('1\tA\tMuse\tu\tp\t\t')).toHaveLength(1)
  })

  it('keeps a first data row whose Stt is not a number (only a real header is dropped)', () => {
    expect(readImportTable('A1,,Muse,u,p,,\nA2,,Muse,v,p,,')).toEqual([
      ['A1', '', 'Muse', 'u', 'p', '', ''],
      ['A2', '', 'Muse', 'v', 'p', '', ''],
    ])
    expect(readImportTable('No.,Name,Type,User,Pass,Notes,Cookies\nA1,,Muse,u,p,,')).toHaveLength(1)
    expect(readImportTable('#\tTên\tLoại\nA1\t\tMuse\tu\tp')).toHaveLength(1)
  })

  it('refuses empty text and non-strings', () => {
    expect(() => readImportTable(HEADER)).toThrow(ValidationError)
    expect(() => readImportTable(42)).toThrow(ValidationError)
  })
})

describe('parseImportCookies', () => {
  it('reads Cookie-Editor JSON', () => {
    const r = parseImportCookies(fb('100'))
    expect(r.error).toBeUndefined()
    expect(r.records).toHaveLength(1)
    expect(r.cookies[0]).toMatchObject({ name: 'c_user', value: '100', domain: '.facebook.com' })
  })

  it('reports bad JSON, empty list and each bad cookie', () => {
    expect(parseImportCookies('{oops').error).toBe('badCookieJson')
    expect(parseImportCookies('"text"').error).toBe('badCookieJson')
    expect(parseImportCookies('[]').error).toBe('noCookies')
    const r = parseImportCookies(
      JSON.stringify([
        { domain: '.a.com', name: 'ok', value: '1' },
        { domain: '.a.com', name: 'bad name', value: '1' },
      ]),
    )
    expect(r.error).toBe('badCookies')
    expect(r.badCount).toBe(1)
    expect(r.cookies).toHaveLength(2)
    expect(r.cookies[1]!.error).toMatch(/name/)
    expect(r.cookies[1]!.name).toBe('bad name')
  })

  it('refuses more than 5000 cookies and more than 2 MB', () => {
    const many = Array.from({ length: 5001 }, (_, i) => ({ domain: '.a.com', name: `c${i}` }))
    expect(parseImportCookies(JSON.stringify(many)).error).toBe('tooManyCookies')
    expect(parseImportCookies(`[${' '.repeat(2 * 1024 * 1024)}]`).error).toBe('cookiesTooLong')
  })
})

describe('parseImportRows', () => {
  const parse = (lines: string[]) => parseImportRows([HEADER, ...lines].join('\n'), TYPES)

  it('reads a valid row with cookies, matches the type ignoring case, keeps note line breaks', () => {
    const [row] = parse([
      `7,Bob,facebook,bob@x.com,secret,${csvCell('a\r\nb')},${csvCell(fb('9'))}`,
    ])
    expect(row).toMatchObject({
      index: 1,
      stt: '7',
      nickname: 'Bob',
      typeName: 'facebook',
      typeId: 1,
      username: 'bob@x.com',
      hasPassword: true,
      notes: 'a\nb',
      cookieCount: 1,
      status: 'valid',
      password: 'secret',
    })
  })

  it('accepts username + password without cookies', () => {
    expect(parse(['1,,Muse,me,pw,,'])[0]!.status).toBe('valid')
  })

  it.each([
    [',,Muse,u,p,,', 'missingStt', undefined],
    ['1,,,u,p,,', 'missingType', undefined],
    ['1,,Zalo,u,p,,', 'unknownType', undefined],
    ['1,,Muse,u,,,', 'missingLogin', undefined],
    ['1,,Muse,,p,,', 'missingLogin', undefined],
    [`1,${'x'.repeat(101)},Muse,u,p,,`, 'badField', 'nickname'],
    [`1,,Muse,${'x'.repeat(201)},p,,`, 'badField', 'username'],
    ['1,,Muse,,,,{oops', 'badCookieJson', undefined],
  ])('reports %s as %s', (line, error, detail) => {
    const [row] = parse([line])
    expect(row!.status).toBe('error')
    expect(row!.error).toBe(error)
    expect(row!.errorDetail).toBe(detail)
  })

  it('never puts the password in the preview row', () => {
    const [row] = parse(['1,,Muse,me,pw,,'])
    const preview = toPreviewRow(row!)
    expect(JSON.stringify(preview)).not.toContain('pw')
    expect(preview).not.toHaveProperty('cells')
    expect(preview).not.toHaveProperty('records')
    expect(preview.hasPassword).toBe(true)
  })
})

describe('duplicates', () => {
  const existing: ExistingAccountSignals[] = [
    { accountId: 5, typeId: 1, username: 'Old@X.com', cookies: [] },
    {
      accountId: 6,
      typeId: 1,
      username: null,
      cookies: [{ name: 'c_user', value: '42', domain: '.facebook.com' }],
    },
    {
      accountId: 8,
      typeId: 3,
      username: null,
      cookies: [{ name: 'SID', value: 's'.repeat(20), domain: '.google.com' }],
    },
  ]
  const run = (lines: string[]) =>
    markDuplicates(parseImportRows([HEADER, ...lines].join('\n'), TYPES), TYPES, existing)

  it('finds a username duplicate, ignoring case, against existing accounts', () => {
    const [row] = run(['1,,Facebook,old@x.com,pw,,'])
    expect(row).toMatchObject({ status: 'duplicate', duplicateOfAccount: 5 })
  })

  it('finds an identity cookie duplicate', () => {
    const [row] = run([`1,,Facebook,,,,${csvCell(fb('42'))}`])
    expect(row).toMatchObject({ status: 'duplicate', duplicateOfAccount: 6 })
  })

  it('identity cookie only counts on the type home domain and for the same type', () => {
    const other = JSON.stringify([{ domain: '.other.com', name: 'c_user', value: '42' }])
    expect(run([`1,,Facebook,,,,${csvCell(other)}`])[0]!.status).toBe('valid')
    const muse = JSON.stringify([{ domain: '.muse.ai', name: 'c_user', value: '42' }])
    expect(run([`1,,Muse,,,,${csvCell(muse)}`])[0]!.status).toBe('valid')
  })

  it('finds a session cookie duplicate (same login copied twice)', () => {
    const sid = JSON.stringify([{ domain: '.google.com', name: 'SID', value: 's'.repeat(20) }])
    expect(run([`1,,Gmail,,,,${csvCell(sid)}`])[0]).toMatchObject({
      status: 'duplicate',
      duplicateOfAccount: 8,
    })
  })

  it('finds duplicates between rows of the file, naming the earlier Stt', () => {
    const rows = run([
      `3,,Facebook,,,,${csvCell(fb('77'))}`,
      `4,,Facebook,,,,${csvCell(fb('77'))}`,
      '5,,Muse,me,pw,,',
      '6,,Muse,ME,pw2,,',
    ])
    expect(rows.map((r) => r.status)).toEqual(['valid', 'duplicate', 'valid', 'duplicate'])
    expect(rows[1]!.duplicateOfStt).toBe('3')
    expect(rows[3]!.duplicateOfStt).toBe('5')
  })

  it('error rows are not compared and do not block later rows', () => {
    const rows = run(['1,,Muse,me,,,', '2,,Muse,me,pw,,'])
    expect(rows.map((r) => r.status)).toEqual(['error', 'valid'])
  })

  it('marks rows with nothing to compare', () => {
    const cookie = JSON.stringify([{ domain: '.muse.ai', name: 'pref', value: '1' }])
    const [row] = run([`1,,Muse,,,,${csvCell(cookie)}`])
    expect(row).toMatchObject({ status: 'valid', noDuplicateCheck: true })
  })

  it('ignores short session cookie values', () => {
    expect(
      duplicateKeys(TYPES[2]!, null, [{ name: 'SID', value: 'short', domain: '.google.com' }]),
    ).toEqual([])
  })
})

describe('sample and error rows', () => {
  it('builds one example row per type with a fake cookie on its home domain', () => {
    const csv = buildImportSampleCsv(TYPES, 'vi')
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const rows = readImportTable(csv)
    expect(rows).toHaveLength(3)
    expect(rows[0]![1]).toBe('')
    expect(rows[1]![1]).toBe('Ví dụ Muse')
    expect(rows.map((r) => r[2])).toEqual(['Facebook', 'Muse', 'Gmail'])
    const domainOf = (cell: string): string => (JSON.parse(cell) as { domain: string }[])[0]!.domain
    expect(domainOf(rows[1]![6]!)).toBe('.muse.ai')
    expect(domainOf(rows[2]![6]!)).toBe('.google.com')
    // Nhập lại file mẫu được: mọi dòng hợp lệ.
    expect(parseImportRows(csv, TYPES).every((r) => r.status === 'valid')).toBe(true)
  })

  it('copies error rows as TSV with the reason last, readable again by the importer', () => {
    const rows = parseImportRows(
      [HEADER, `1,,Zalo,u,p,${csvCell('a\nb')},`, '2,,Muse,u,p,,'].join('\n'),
      TYPES,
    )
    const bad = rows.filter((r) => r.status === 'error')
    const tsv = buildErrorRowsTsv(bad, { 1: 'Loại chưa có' }, 'vi')
    const back = parseDelimited(tsv, '\t').filter((r) => r.length > 1)
    expect(back[0]![7]).toBe('Lỗi')
    expect(back[1]).toEqual(['1', '', 'Zalo', 'u', 'p', 'a\nb', '', 'Loại chưa có'])
    expect(readImportTable(tsv)).toEqual([['1', '', 'Zalo', 'u', 'p', 'a\nb', '']])
  })
})

describe('IPC input checks', () => {
  it('accepts only UUID session ids', async () => {
    const { validateImportSessionId } = await import('./account-import')
    expect(validateImportSessionId('123e4567-e89b-12d3-a456-426614174000')).toBe(
      '123e4567-e89b-12d3-a456-426614174000',
    )
    for (const bad of ['', 'x', 1, null, '../etc'])
      expect(() => validateImportSessionId(bad)).toThrow(ValidationError)
  })

  it('accepts reasons keyed by row number', async () => {
    const { validateImportReasons } = await import('./account-import')
    expect(validateImportReasons({ '2': 'Loại chưa có' })).toEqual({ 2: 'Loại chưa có' })
    for (const bad of [null, [], { x: 'a' }, { 0: 'a' }, { 1: 5 }, { 1: 'x'.repeat(501) }])
      expect(() => validateImportReasons(bad)).toThrow(ValidationError)
  })
})

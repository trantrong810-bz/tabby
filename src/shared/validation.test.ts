import { describe, expect, it } from 'vitest'
import {
  MAX_ICON_DATA_URL,
  ValidationError,
  validateAccountPatch,
  validateAccountTypePatch,
  validateHomeUrl,
  validateId,
  validateIdList,
  validateNewAccount,
  validateNewAccountType,
  validateNavUrl,
  resolveAddressInput,
  validateQuery,
  validateTypeIcon,
  validateRect,
  validateTestTabCount,
  validateTags,
  validateBulkAccountPatch,
  validateAccountColumns,
  validateCookieFormat,
  validateNotes,
  validateAiNotes,
  isPin,
  validatePinAttempt,
  validateTotpSecret,
  validateSecretsPatch,
  validateCopyField,
  validateAutoLockMinutes,
  validatePin,
  validateUsernameAttempt,
  validateTabLifecycleSettings,
  validateAccountLifecyclePatch,
  MAX_IDLE_MINUTES,
} from './validation'

describe('validateId', () => {
  it.each([1, 42])('accepts %s', (v) => expect(validateId(v)).toBe(v))
  it.each([0, -1, 1.5, '1', null, undefined, Number.NaN, 2 ** 60])('rejects %s', (v) =>
    expect(() => validateId(v)).toThrow(ValidationError),
  )
})

describe('validateHomeUrl', () => {
  it('normalizes https urls', () => {
    expect(validateHomeUrl(' https://www.facebook.com ')).toBe('https://www.facebook.com/')
  })
  it.each([
    'javascript:alert(1)',
    'file:///C:/Windows',
    'data:text/html,hi',
    'https://user:pass@example.com',
    'not a url',
    '',
    42,
  ])('rejects %s', (v) => expect(() => validateHomeUrl(v)).toThrow(ValidationError))
})

describe('validateNewAccountType', () => {
  it('trims and fills defaults', () => {
    expect(validateNewAccountType({ name: ' Facebook ', homeUrl: 'https://facebook.com' })).toEqual(
      { name: 'Facebook', homeUrl: 'https://facebook.com/', color: null, identityCookie: '' },
    )
  })
  it('accepts an identity cookie name', () => {
    expect(
      validateNewAccountType({ name: 'a', homeUrl: 'https://a.com', identityCookie: ' c_user ' })
        .identityCookie,
    ).toBe('c_user')
  })
  it('lowercases color', () => {
    expect(
      validateNewAccountType({ name: 'a', homeUrl: 'https://a.com', color: '#AABBCC' }).color,
    ).toBe('#aabbcc')
  })
  it.each([
    null,
    [],
    { name: '', homeUrl: 'https://a.com' },
    { name: 'x'.repeat(101), homeUrl: 'https://a.com' },
    { name: 'a', homeUrl: 'https://a.com', color: 'red' },
    { name: 'a', homeUrl: 'https://a.com', extra: 1 },
    { name: 'a', homeUrl: 'https://a.com', identityCookie: 'c user' },
    { name: 'a', homeUrl: 'https://a.com', identityCookie: 'a;b' },
    { name: 'a', homeUrl: 'https://a.com', identityCookie: 1 },
  ])('rejects %j', (v) => expect(() => validateNewAccountType(v)).toThrow(ValidationError))
})

describe('validateAccountTypePatch', () => {
  it('keeps only given fields', () => {
    expect(validateAccountTypePatch({ name: 'B' })).toEqual({ name: 'B' })
  })
  it('rejects unknown keys like id or deletedAt', () => {
    expect(() => validateAccountTypePatch({ deletedAt: null })).toThrow(ValidationError)
  })
  it('sets or clears the identity cookie', () => {
    expect(validateAccountTypePatch({ identityCookie: 'c_user' })).toEqual({
      identityCookie: 'c_user',
    })
    expect(validateAccountTypePatch({ identityCookie: '  ' })).toEqual({ identityCookie: '' })
  })
})

describe('validateNewAccount', () => {
  it('turns blank username into null', () => {
    expect(validateNewAccount({ typeId: 1, label: 'Acc 1', username: '  ' })).toEqual({
      typeId: 1,
      label: 'Acc 1',
      username: null,
      notes: '',
      tags: [],
    })
  })
  it.each([
    { typeId: 0, label: 'a' },
    { typeId: 1, label: 'x'.repeat(101) },
    { typeId: 1, label: 5 },
    { typeId: 1, label: 'a', username: 'x'.repeat(201) },
    { typeId: 1, label: 'a', uid: 'forged' },
  ])('rejects %j', (v) => expect(() => validateNewAccount(v)).toThrow(ValidationError))
})

describe('optional display name', () => {
  it('accepts a missing or blank display name as empty', () => {
    expect(validateNewAccount({ typeId: 1 }).label).toBe('')
    expect(validateNewAccount({ typeId: 1, label: '  ' }).label).toBe('')
    expect(validateNewAccount({ typeId: 1, label: ' Shop ' }).label).toBe('Shop')
    expect(validateAccountPatch({ label: '' })).toEqual({ label: '' })
  })
})

describe('validateAccountPatch', () => {
  it('does not allow moving an account to another type or changing its uid', () => {
    expect(() => validateAccountPatch({ typeId: 2 })).toThrow(ValidationError)
    expect(() => validateAccountPatch({ uid: 'x' })).toThrow(ValidationError)
  })
})

describe('validateQuery', () => {
  it('trims and allows empty', () => expect(validateQuery('  ')).toBe(''))
  it('rejects long or non-string', () => {
    expect(() => validateQuery('x'.repeat(101))).toThrow(ValidationError)
    expect(() => validateQuery(1)).toThrow(ValidationError)
  })
})

describe('validateNavUrl', () => {
  it('adds https:// when the scheme is missing', () => {
    expect(validateNavUrl(' facebook.com ')).toBe('https://facebook.com/')
  })
  it('keeps http and https', () => {
    expect(validateNavUrl('http://muse.ai/x')).toBe('http://muse.ai/x')
  })
  it('rejects other schemes', () => {
    expect(() => validateNavUrl('javascript:alert(1)')).toThrow(/url/)
    expect(() => validateNavUrl('file:///C:/x')).toThrow(/url/)
    expect(() => validateNavUrl(1)).toThrow(/url/)
  })
})

describe('resolveAddressInput (ô địa chỉ của trang)', () => {
  const g = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`
  it('opens what looks like an address', () => {
    expect(resolveAddressInput(' google.com ')).toBe('https://google.com/')
    expect(resolveAddressInput('https://muse.ai/x')).toBe('https://muse.ai/x')
    expect(resolveAddressInput('m.facebook.com/abc?x=1')).toBe('https://m.facebook.com/abc?x=1')
    expect(resolveAddressInput('localhost:3000')).toBe('https://localhost:3000/')
    expect(resolveAddressInput('192.168.1.1')).toBe('https://192.168.1.1/')
  })
  it('searches Google for anything else', () => {
    expect(resolveAddressInput('giá iphone 16')).toBe(g('giá iphone 16'))
    expect(resolveAddressInput('google')).toBe(g('google'))
    expect(resolveAddressInput('what is 1.5')).toBe(g('what is 1.5'))
    expect(resolveAddressInput('a & b?')).toBe(g('a & b?'))
  })
  it('still refuses non-web schemes and empty input', () => {
    expect(() => resolveAddressInput('javascript:alert(1)')).toThrow(/url/)
    expect(() => resolveAddressInput('file:///C:/x')).toThrow(/url/)
    expect(() => resolveAddressInput('   ')).toThrow(/url/)
    expect(() => resolveAddressInput(1)).toThrow(/url/)
  })
})

describe('validateRect', () => {
  it('accepts null to hide', () => {
    expect(validateRect(null)).toBeNull()
  })
  it('rounds a valid rect', () => {
    expect(validateRect({ x: 260.4, y: 80, width: 800.6, height: 600 })).toEqual({
      x: 260,
      y: 80,
      width: 801,
      height: 600,
    })
  })
  it('rejects bad values and extra keys', () => {
    expect(() => validateRect({ x: -1, y: 0, width: 1, height: 1 })).toThrow(/rect/)
    expect(() => validateRect({ x: 0, y: 0, width: Infinity, height: 1 })).toThrow(/rect/)
    expect(() => validateRect({ x: 0, y: 0, width: 1, height: 1, z: 1 })).toThrow(/rect/)
    expect(() => validateRect('x')).toThrow(/rect/)
  })
})

describe('validateTestTabCount', () => {
  it('accepts integers from 1 to 60', () => {
    expect(validateTestTabCount(1)).toBe(1)
    expect(validateTestTabCount(60)).toBe(60)
  })
  it('rejects anything else', () => {
    for (const v of [0, 61, 2.5, '10', null, NaN])
      expect(() => validateTestTabCount(v)).toThrow(/count/)
  })
})

describe('notes and tags', () => {
  it('trim notes and cap their length', () => {
    expect(validateNotes('  ghi chú  ')).toBe('ghi chú')
    expect(validateAiNotes('  chờ video  ')).toBe('chờ video')
    expect(() => validateAiNotes('x'.repeat(4001))).toThrow(/aiNotes/)
    expect(() => validateAiNotes(3)).toThrow(/aiNotes/)
    expect(() => validateNotes('x'.repeat(5001))).toThrow(/notes/)
    expect(() => validateNotes(1)).toThrow(/notes/)
  })
  it('clean tags: trim, drop blanks and case-insensitive duplicates', () => {
    expect(validateTags([' VIP ', 'vip', '', 'Bán hàng'])).toEqual(['VIP', 'Bán hàng'])
    expect(() => validateTags('vip')).toThrow(/tags/)
    expect(() => validateTags([1])).toThrow(/tags/)
    expect(() => validateTags(['x'.repeat(41)])).toThrow(/tags/)
    expect(() => validateTags(Array.from({ length: 21 }, (_, i) => `t${i}`))).toThrow(/tags/)
  })
  it('accept notes and tags in new accounts and patches', () => {
    expect(validateNewAccount({ typeId: 1, label: 'a', notes: ' n ', tags: ['x'] })).toMatchObject({
      notes: 'n',
      tags: ['x'],
    })
    expect(validateAccountPatch({ tags: [] })).toEqual({ tags: [] })
  })
})

describe('vault input', () => {
  it('PIN (the only app password): exactly 6 digits', () => {
    expect(validatePin('012345')).toBe('012345')
    for (const bad of [
      '12345',
      '1234567',
      ' 123456',
      '12345a',
      '１２３４５６',
      'mat-khau-chinh',
      42,
    ])
      expect(() => validatePin(bad)).toThrow(/6 digits|string/)
    expect(isPin('987654')).toBe(true)
    expect(isPin('98765')).toBe(false)
  })
  it('PIN attempt: any string up to the length cap (older vaults still open)', () => {
    expect(validatePinAttempt('mat-khau-cu')).toBe('mat-khau-cu')
    expect(() => validatePinAttempt('x'.repeat(2000))).toThrow(/too long/)
    expect(() => validatePinAttempt(123456)).toThrow(/string/)
  })
  it('2FA key: base32 or an otpauth link, normalized', () => {
    expect(validateTotpSecret('jbsw y3dp-ehpk 3pxp====')).toBe('JBSWY3DPEHPK3PXP')
    expect(validateTotpSecret('otpauth://totp/FB:a%40x.vn?secret=JBSWY3DPEHPK3PXP&issuer=FB')).toBe(
      'JBSWY3DPEHPK3PXP',
    )
    expect(() => validateTotpSecret('JBSWY3DP')).toThrow(/base32/)
    expect(() => validateTotpSecret('JBSWY3DPEHPK3PX1')).toThrow(/base32/)
    expect(() => validateTotpSecret('otpauth://hotp/x?secret=JBSWY3DPEHPK3PXP')).toThrow(/TOTP/)
    expect(() =>
      validateTotpSecret('otpauth://totp/x?secret=JBSWY3DPEHPK3PXP&algorithm=SHA256'),
    ).toThrow(/SHA1/)
  })
  it('secrets patch: only password and totpSecret, blank means clear', () => {
    expect(validateSecretsPatch({})).toEqual({})
    expect(validateSecretsPatch({ password: '', totpSecret: '  ' })).toEqual({
      password: null,
      totpSecret: null,
    })
    expect(validateSecretsPatch({ password: ' giữ khoảng trắng ' })).toEqual({
      password: ' giữ khoảng trắng ',
    })
    expect(() => validateSecretsPatch({ password: 'x'.repeat(1001) })).toThrow(/password/)
    expect(() => validateSecretsPatch({ cookie: 'x' })).toThrow(/unknown key/)
    expect(() => validateSecretsPatch(null)).toThrow(/secrets/)
  })
  it('copy field and auto-lock minutes', () => {
    expect(validateCopyField('totp')).toBe('totp')
    expect(() => validateCopyField('cookie')).toThrow(/field/)
    expect(validateAutoLockMinutes(0)).toBe(0)
    expect(validateAutoLockMinutes(1440)).toBe(1440)
    for (const v of [-1, 1441, 2.5, '15']) expect(() => validateAutoLockMinutes(v)).toThrow()
  })

  it('accepts only 6 ASCII digits as a PIN', () => {
    expect(validatePin('012345')).toBe('012345')
    for (const v of ['12345', '1234567', '١٢٣٤٥٦', '12345a', ' 123456', 123456, null])
      expect(() => validatePin(v)).toThrow()
  })

  it('accepts exactly 3 username strings', () => {
    expect(validateUsernameAttempt(['a', 'b', 'c'])).toEqual(['a', 'b', 'c'])
    for (const v of [
      ['a', 'b'],
      ['a', 'b', 'c', 'd'],
      ['a', 'b', 3],
      'abc',
      ['a', 'b', 'x'.repeat(201)],
    ])
      expect(() => validateUsernameAttempt(v)).toThrow()
  })
})

describe('validateIdList', () => {
  it('accepts unique positive ids and rejects everything else', () => {
    expect(validateIdList([3, 1])).toEqual([3, 1])
    expect(() => validateIdList([])).toThrow(/ids/)
    expect(() => validateIdList([1, 1])).toThrow(/repeat/)
    expect(() => validateIdList([0])).toThrow(/ids/)
    expect(() => validateIdList('1')).toThrow(/ids/)
    expect(() => validateIdList(Array.from({ length: 5001 }, (_, i) => i + 1))).toThrow(/5000/)
  })
})

describe('validateTabLifecycleSettings', () => {
  const ok = { sleepAfterMinutes: 20, closeAfterMinutes: 60, ramCapPercent: 50, rotationMinutes: 5 }
  it('accepts valid settings, up to 3 months', () => {
    expect(validateTabLifecycleSettings(ok)).toEqual(ok)
    expect(
      validateTabLifecycleSettings({
        ...ok,
        sleepAfterMinutes: 1,
        closeAfterMinutes: MAX_IDLE_MINUTES,
      }),
    ).toMatchObject({ closeAfterMinutes: 129_600 })
  })
  it.each([
    { ...ok, closeAfterMinutes: 20 },
    { ...ok, sleepAfterMinutes: 0 },
    { ...ok, closeAfterMinutes: MAX_IDLE_MINUTES + 1 },
    { ...ok, ramCapPercent: 5 },
    { ...ok, ramCapPercent: 95 },
    { ...ok, rotationMinutes: 0 },
    { ...ok, rotationMinutes: 61 },
    { ...ok, sleepAfterMinutes: 1.5 },
    { ...ok, extra: 1 },
    { sleepAfterMinutes: 20 },
    null,
  ])('rejects %o', (v) => expect(() => validateTabLifecycleSettings(v)).toThrow(ValidationError))
})

describe('validateAccountLifecyclePatch', () => {
  it('accepts partial patches and null to reset', () => {
    expect(validateAccountLifecyclePatch({})).toEqual({})
    expect(validateAccountLifecyclePatch({ alwaysOn: true })).toEqual({ alwaysOn: true })
    expect(
      validateAccountLifecyclePatch({ sleepAfterMinutes: null, closeAfterMinutes: 30 }),
    ).toEqual({ sleepAfterMinutes: null, closeAfterMinutes: 30 })
  })
  it.each([
    { alwaysOn: 'yes' },
    { sleepAfterMinutes: 0 },
    { closeAfterMinutes: 1 },
    { sleepAfterMinutes: 30, closeAfterMinutes: 30 },
    { sleepAfterMinutes: MAX_IDLE_MINUTES + 1 },
    { other: 1 },
    [],
  ])('rejects %o', (v) => expect(() => validateAccountLifecyclePatch(v)).toThrow(ValidationError))
})

describe('validateTypeIcon', () => {
  it('accepts null, a Lucide name and a PNG data URL', () => {
    expect(validateTypeIcon(null)).toBeNull()
    expect(validateTypeIcon('lucide:mail')).toBe('lucide:mail')
    expect(validateTypeIcon('lucide:shopping-cart')).toBe('lucide:shopping-cart')
    expect(validateTypeIcon('data:image/png;base64,iVBORw0KGgo=')).toBe(
      'data:image/png;base64,iVBORw0KGgo=',
    )
  })

  it('refuses SVG, other images, bad names, scripts and huge strings', () => {
    for (const bad of [
      undefined,
      1,
      '',
      'lucide:',
      'lucide:Mail',
      'lucide:mail;alert(1)',
      'lucide:-mail',
      `lucide:${'a'.repeat(65)}`,
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:image/jpeg;base64,AAAA',
      'data:image/png;base64,<script>',
      'javascript:alert(1)',
      'https://evil.example/x.png',
      `data:image/png;base64,${'A'.repeat(MAX_ICON_DATA_URL)}`,
    ]) {
      expect(() => validateTypeIcon(bad), String(bad).slice(0, 40)).toThrow(ValidationError)
    }
  })
})

describe('validateBulkAccountPatch', () => {
  it('rejects an empty patch', () => {
    expect(() => validateBulkAccountPatch({})).toThrow(ValidationError)
  })
  it('cleans tags', () => {
    expect(validateBulkAccountPatch({ addTags: [' a ', 'a'] })).toEqual({ addTags: ['a'] })
    expect(validateBulkAccountPatch({ removeTags: ['b'] })).toEqual({ removeTags: ['b'] })
  })
  it('requires close after > sleep after', () => {
    expect(() =>
      validateBulkAccountPatch({ idle: { sleepAfterMinutes: 30, closeAfterMinutes: 30 } }),
    ).toThrow(ValidationError)
    expect(
      validateBulkAccountPatch({ idle: { sleepAfterMinutes: 30, closeAfterMinutes: 90 } }),
    ).toEqual({ idle: { sleepAfterMinutes: 30, closeAfterMinutes: 90 } })
  })
  it('accepts idle null, notes, alwaysOn, typeId', () => {
    expect(validateBulkAccountPatch({ idle: null })).toEqual({ idle: null })
    expect(validateBulkAccountPatch({ notes: ' x ', alwaysOn: true, typeId: 2 })).toEqual({
      notes: 'x',
      alwaysOn: true,
      typeId: 2,
    })
  })
  it('rejects bad values and unknown keys', () => {
    expect(() => validateBulkAccountPatch({ typeId: 0 })).toThrow(ValidationError)
    expect(() => validateBulkAccountPatch({ alwaysOn: 'yes' })).toThrow(ValidationError)
    expect(() => validateBulkAccountPatch({ label: 'x' })).toThrow(ValidationError)
    expect(() => validateBulkAccountPatch(null)).toThrow(ValidationError)
  })
})

describe('validateAccountColumns', () => {
  it('drops unknown and repeated keys, keeps order', () => {
    expect(validateAccountColumns(['id', 'bogus', 'id', 'label'])).toEqual(['id', 'label'])
  })
  it('rejects empty results and non-arrays', () => {
    expect(() => validateAccountColumns(['bogus'])).toThrow(ValidationError)
    expect(() => validateAccountColumns('id')).toThrow(ValidationError)
  })
})

describe('validateCookieFormat', () => {
  it('accepts json and header only', () => {
    expect(validateCookieFormat('json')).toBe('json')
    expect(validateCookieFormat('header')).toBe('header')
    expect(() => validateCookieFormat('xml')).toThrow(ValidationError)
  })
})

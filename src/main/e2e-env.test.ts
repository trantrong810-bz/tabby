import { describe, expect, it } from 'vitest'
import { createE2eEnv } from './e2e-env'

describe('createE2eEnv', () => {
  it('text: chuỗi rỗng và biến không có là undefined', () => {
    const e2e = createE2eEnv(false, { A: 'x', EMPTY: '' })
    expect(e2e.text('A')).toBe('x')
    expect(e2e.text('EMPTY')).toBeUndefined()
    expect(e2e.text('MISSING')).toBeUndefined()
  })

  it('number: chỉ nhận số hữu hạn lớn hơn 0', () => {
    const e2e = createE2eEnv(false, {
      POS: '250',
      ZERO: '0',
      NEG: '-5',
      TEXT: 'abc',
      EMPTY: '',
      INF: 'Infinity',
    })
    expect(e2e.number('POS')).toBe(250)
    expect(e2e.number('ZERO')).toBeUndefined()
    expect(e2e.number('NEG')).toBeUndefined()
    expect(e2e.number('TEXT')).toBeUndefined()
    expect(e2e.number('EMPTY')).toBeUndefined()
    expect(e2e.number('INF')).toBeUndefined()
    expect(e2e.number('MISSING')).toBeUndefined()
  })

  it('đóng gói rồi thì luôn undefined', () => {
    const e2e = createE2eEnv(true, { A: 'x', N: '5' })
    expect(e2e.text('A')).toBeUndefined()
    expect(e2e.number('N')).toBeUndefined()
  })
})

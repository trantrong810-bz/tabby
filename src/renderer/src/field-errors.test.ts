import { describe, expect, it } from 'vitest'
import { validateProxyInput } from '../../shared/proxies'
import { validateNewAccountType } from '../../shared/validation'
import { collectFieldErrors } from './field-errors'

describe('collectFieldErrors', () => {
  it('reports every wrong field of an account type at once', () => {
    const fields = collectFieldErrors(
      validateNewAccountType,
      { name: '', homeUrl: 'https://' },
      { name: { name: 'x' }, homeUrl: { homeUrl: 'https://x.vn/' } },
    )
    expect(fields).toEqual(['name', 'homeUrl'])
  })

  it('reports host and port of an empty proxy together', () => {
    const fields = collectFieldErrors(
      validateProxyInput,
      { name: '', protocol: 'http', host: '', port: NaN, username: '', notes: '', password: null },
      { host: { host: 'a.vn' }, port: { port: 8080 } },
    )
    expect(fields).toEqual(['host', 'port'])
  })

  it('returns nothing for valid input', () => {
    expect(
      collectFieldErrors(
        validateNewAccountType,
        { name: 'A', homeUrl: 'https://a.vn' },
        { name: { name: 'x' } },
      ),
    ).toEqual([])
  })
})

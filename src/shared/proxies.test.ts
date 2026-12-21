import { describe, expect, it } from 'vitest'
import {
  defaultProxyName,
  formatProxyLine,
  parseProxyLine,
  proxyKey,
  proxyRules,
  redactProxyLine,
  redactRawLine,
  splitProxyLines,
  validateImportDecisions,
  validateProxyInput,
  type ParsedProxy,
} from './proxies'
import { ValidationError } from './validation'

const ok = (line: string): ParsedProxy => {
  const r = parseProxyLine(line)
  if (!r.ok) throw new Error(`expected ok: ${r.error}`)
  return r.proxy
}

describe('parseProxyLine', () => {
  it('reads scheme URLs with credentials', () => {
    expect(ok('socks5://user:p%40ss@Gate.Example.com:1080')).toEqual({
      name: 'gate.example.com:1080 (user)',
      protocol: 'socks5',
      host: 'gate.example.com',
      port: 1080,
      username: 'user',
      password: 'p@ss',
    })
    expect(ok('https://10.0.0.1:443').protocol).toBe('https')
    expect(ok('socks5h://h.example:1').protocol).toBe('socks5')
  })

  it('reads host:port and host:port:user:pass as HTTP', () => {
    expect(ok('1.2.3.4:8080')).toMatchObject({ protocol: 'http', host: '1.2.3.4', port: 8080 })
    expect(ok('1.2.3.4:8080:u:pa:ss')).toMatchObject({ username: 'u', password: 'pa:ss' })
    expect(ok('u:p@1.2.3.4:8080')).toMatchObject({ username: 'u', password: 'p' })
  })

  it('takes the name after a tab', () => {
    expect(ok('http://1.2.3.4:80\tVN 01').name).toBe('VN 01')
  })

  it('reads bracketed IPv6', () => {
    expect(ok('http://[::1]:3128')).toMatchObject({ host: '::1', port: 3128 })
  })

  it('rejects bad lines', () => {
    for (const line of ['', 'ftp://a:1', 'a', 'a:0', 'a:70000', 'bad host:80', 'a:b:c']) {
      expect(parseProxyLine(line).ok).toBe(false)
    }
  })
})

describe('format and redact', () => {
  const p = ok('socks5://us er:p@ss:w@h.example:1080\tTên')
  it('round-trips the export line', () => {
    expect(ok(formatProxyLine(p))).toEqual(p)
  })
  it('never shows the password', () => {
    expect(redactProxyLine(p)).toBe('socks5://us er:***@h.example:1080')
    expect(redactRawLine('1.2.3.4:80:user:secret')).toBe('1.2.3.4:80:user:***')
    expect(redactRawLine('http://u:secret@h:1')).not.toContain('secret')
    expect(redactRawLine('u:secret@h:x')).not.toContain('secret')
  })
  it('builds Chromium rules without a direct fallback', () => {
    expect(proxyRules(p)).toBe('socks5://h.example:1080')
    expect(proxyRules({ protocol: 'http', host: '::1', port: 8 })).toBe('http://[::1]:8')
  })
})

describe('proxyKey', () => {
  it('differs by username, not by password or name', () => {
    const a = ok('http://u1:x@gate:7000')
    const b = ok('http://u2:x@gate:7000')
    const c = ok('http://u1:y@GATE:7000\tother')
    expect(proxyKey(a)).not.toBe(proxyKey(b))
    expect(proxyKey(a)).toBe(proxyKey(c))
  })
})

describe('splitProxyLines', () => {
  it('skips blank and comment lines but keeps line numbers', () => {
    expect(splitProxyLines('\uFEFFa:1\r\n\n# note\nb:2  ')).toEqual([
      { line: 1, text: 'a:1' },
      { line: 4, text: 'b:2' },
    ])
  })
})

describe('validateProxyInput', () => {
  const base = { name: '', protocol: 'http', host: 'H.example', port: 80, username: '', notes: '' }
  it('normalizes and names', () => {
    expect(validateProxyInput(base)).toEqual({
      name: 'h.example:80',
      protocol: 'http',
      host: 'h.example',
      port: 80,
      username: '',
      notes: '',
    })
    expect(defaultProxyName({ host: 'h', port: 1, username: 'u' })).toBe('h:1 (u)')
  })
  it('keeps, clears or sets the password', () => {
    expect(validateProxyInput(base)).not.toHaveProperty('password')
    expect(validateProxyInput({ ...base, password: '' }).password).toBeNull()
    expect(validateProxyInput({ ...base, password: 'x' }).password).toBe('x')
  })
  it('rejects bad input', () => {
    expect(() => validateProxyInput({ ...base, protocol: 'ftp' })).toThrow(ValidationError)
    expect(() => validateProxyInput({ ...base, port: 0 })).toThrow(ValidationError)
    expect(() => validateProxyInput({ ...base, host: 'a b' })).toThrow(ValidationError)
    expect(() => validateProxyInput({ ...base, extra: 1 })).toThrow(ValidationError)
  })
})

describe('validateImportDecisions', () => {
  it('accepts overwrite/skip by line', () => {
    expect(validateImportDecisions({ '3': 'overwrite', 4: 'skip' })).toEqual({
      3: 'overwrite',
      4: 'skip',
    })
    expect(() => validateImportDecisions({ x: 'skip' })).toThrow(ValidationError)
    expect(() => validateImportDecisions({ 1: 'add' })).toThrow(ValidationError)
  })
})

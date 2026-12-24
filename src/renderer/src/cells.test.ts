import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountCellText, checkAccountCell, saveAccountCell } from './account-cells'
import { proxyCellError, proxyInputWith } from './proxy-cells'
import { makeAccount, makeProxy } from './test-accounts'

const updateAccount = vi.fn(() => Promise.resolve(undefined))
const updateAccounts = vi.fn(() => Promise.resolve(undefined))

beforeEach(() => {
  updateAccount.mockClear()
  updateAccounts.mockClear()
  Object.defineProperty(window, 'api', {
    value: { updateAccount, updateAccounts },
    configurable: true,
    writable: true,
  })
})

describe('accountCellText', () => {
  it('hiện nhãn, proxy và tên đăng nhập đúng dạng chữ', () => {
    const account = makeAccount(1, {
      tags: ['a', 'b'],
      proxyId: null,
      username: null,
    })
    expect(accountCellText(account, 'tags')).toBe('a, b')
    expect(accountCellText(account, 'proxy')).toBe('')
    expect(accountCellText(account, 'username')).toBe('')
  })
})

describe('checkAccountCell', () => {
  it('từ chối nhãn quá dài, tên quá dài và luôn nhận cột loại', () => {
    expect(checkAccountCell('tags', 'x'.repeat(41))).toBe(false)
    expect(checkAccountCell('nickname', 'x'.repeat(101))).toBe(false)
    expect(checkAccountCell('type', '')).toBe(true)
    expect(checkAccountCell('type', 'abc')).toBe(true)
  })
})

describe('saveAccountCell', () => {
  it('ghi nhãn bằng updateAccount với các nhãn đã cắt khoảng trắng', async () => {
    const account = makeAccount(5)
    await saveAccountCell(account, 'tags', 'x, y')
    expect(updateAccount).toHaveBeenCalledWith(5, { tags: ['x', 'y'] })
  })

  it('bỏ proxy bằng updateAccounts với proxyId null', async () => {
    const account = makeAccount(5)
    await saveAccountCell(account, 'proxy', '')
    expect(updateAccounts).toHaveBeenCalledWith([5], { proxyId: null })
  })

  it('đổi loại bằng updateAccounts với typeId số', async () => {
    const account = makeAccount(5)
    await saveAccountCell(account, 'type', '2')
    expect(updateAccounts).toHaveBeenCalledWith([5], { typeId: 2 })
  })
})

describe('proxyInputWith', () => {
  it('đổi host và cổng, giữ các mục khác và không kèm mật khẩu', () => {
    const proxy = makeProxy(1, {
      name: 'My proxy',
      protocol: 'socks5',
      host: '1.2.3.4',
      port: 9000,
      username: 'u',
      notes: 'n',
    })
    const input = proxyInputWith(proxy, 'address', '10.0.0.1:1080')
    expect(input.name).toBe('My proxy')
    expect(input.protocol).toBe('socks5')
    expect(input.host).toBe('10.0.0.1')
    expect(input.port).toBe(1080)
    expect(input.username).toBe('u')
    expect(input.notes).toBe('n')
    expect('password' in input ? input.password : undefined).toBeUndefined()
  })
})

describe('proxyCellError', () => {
  it('báo lỗi địa chỉ khi thiếu cổng hoặc cổng ngoài khoảng', () => {
    const proxy = makeProxy(1)
    expect(proxyCellError(proxy, 'address', '10.0.0.1')).toBe('proxies.form.errors.address')
    expect(proxyCellError(proxy, 'address', '10.0.0.1:0')).toBe('proxies.form.errors.address')
    expect(proxyCellError(proxy, 'address', '10.0.0.1:99999')).toBe('proxies.form.errors.address')
  })

  it('nhận địa chỉ đúng và báo lỗi tên quá dài', () => {
    const proxy = makeProxy(1)
    expect(proxyCellError(proxy, 'address', '10.0.0.1:1080')).toBeNull()
    expect(proxyCellError(proxy, 'name', 'x'.repeat(101))).toBe('proxies.form.errors.name')
  })
})

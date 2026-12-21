import { describe, expect, it } from 'vitest'
import {
  DEFAULT_KDF,
  FIRST_RETRY_DELAY_MS,
  FREE_ATTEMPTS,
  open,
  RETRY_DELAY_MS,
  retryDelayAfter,
  seal,
  Vault,
  type VaultStore,
} from './vault'

const FAST = { memory: 1024, passes: 1, parallelism: 1 }

function memoryStore(): VaultStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    delete: (k) => void data.delete(k),
  }
}

describe('seal/open', () => {
  const key = Buffer.alloc(32, 7)
  it('round-trips and binds the ciphertext to its associated data', () => {
    const blob = seal(key, Buffer.from('bí mật'), 'account:a:password')
    expect(blob).toMatch(/^v1\./)
    expect(open(key, blob, 'account:a:password').toString()).toBe('bí mật')
    expect(() => open(key, blob, 'account:b:password')).toThrow()
    expect(() => open(Buffer.alloc(32, 8), blob, 'account:a:password')).toThrow()
  })
  it('uses a fresh IV every time and rejects tampering', () => {
    const a = seal(key, Buffer.from('x'), 'aad')
    expect(seal(key, Buffer.from('x'), 'aad')).not.toBe(a)
    const raw = Buffer.from(a.slice(3), 'base64url')
    raw[raw.length - 1]! ^= 1
    expect(() => open(key, 'v1.' + raw.toString('base64url'), 'aad')).toThrow()
    expect(() => open(key, 'v2.' + a.slice(3), 'aad')).toThrow(/format/)
  })
})

describe('Vault', () => {
  it('uses Argon2id with at least 64 MiB by default', () => {
    expect(DEFAULT_KDF.memory).toBeGreaterThanOrEqual(64 * 1024)
  })

  it('sets up, encrypts, locks and unlocks with the master password', async () => {
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST })
    expect(vault.isSetUp()).toBe(false)
    await vault.setup('mat-khau-chinh')
    expect(vault.isUnlocked()).toBe(true)
    const blob = vault.encrypt('p@ss', 'account:u1:password')
    // Không lưu mật khẩu chính, kể cả trong cấu hình kho.
    expect([...store.data.values()].join()).not.toContain('mat-khau-chinh')
    expect(JSON.parse(store.data.get('vault')!)).toMatchObject({ alg: 'argon2id', memory: 1024 })

    vault.lock()
    expect(vault.isUnlocked()).toBe(false)
    expect(() => vault.decrypt(blob, 'account:u1:password')).toThrow(/locked/)

    const again = new Vault(store, { kdf: FAST })
    expect(await again.unlock('sai-mat-khau')).toBe(false)
    expect(await again.unlock('mat-khau-chinh')).toBe(true)
    expect(again.decrypt(blob, 'account:u1:password')).toBe('p@ss')
    await expect(again.setup('khac-nua-nhe')).rejects.toThrow(/already/)
  })

  it('waits 1 minute after 5 wrong in a row, then 5 minutes per further 5 wrong', () => {
    expect([1, 4, 5, 6, 9, 10, 15, 20].map(retryDelayAfter)).toEqual([
      0,
      0,
      FIRST_RETRY_DELAY_MS,
      0,
      0,
      RETRY_DELAY_MS,
      RETRY_DELAY_MS,
      RETRY_DELAY_MS,
    ])
    expect(FIRST_RETRY_DELAY_MS).toBe(60_000)
    expect(RETRY_DELAY_MS).toBe(300_000)
  })

  it('makes the user wait after wrong passwords, and remembers it across app restarts', async () => {
    let now = 1_000_000
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST, now: () => now })
    await vault.setup('123456')
    vault.lock()
    for (let i = 0; i < FREE_ATTEMPTS; i++) expect(await vault.unlock('000000')).toBe(false)
    expect(vault.retryAfterMs()).toBe(FIRST_RETRY_DELAY_MS)
    // Trong lúc chờ, kể cả mật khẩu đúng cũng không được thử, và không tính thêm lần sai.
    expect(await vault.unlock('123456')).toBe(false)

    // Mở lại app: vẫn phải chờ, bộ đếm còn nguyên.
    const restarted = new Vault(store, { kdf: FAST, now: () => now })
    expect(restarted.retryAfterMs()).toBe(FIRST_RETRY_DELAY_MS)
    now += FIRST_RETRY_DELAY_MS
    expect(restarted.retryAfterMs()).toBe(0)
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) {
      expect(await restarted.unlock('000000')).toBe(false)
      expect(restarted.retryAfterMs()).toBe(0)
    }
    expect(await restarted.unlock('000000')).toBe(false)
    expect(restarted.retryAfterMs()).toBe(RETRY_DELAY_MS)

    now += RETRY_DELAY_MS
    expect(await restarted.unlock('123456')).toBe(true)
    restarted.lock()
    // Đúng một lần thì bộ đếm về 0.
    expect(await restarted.unlock('000000')).toBe(false)
    expect(restarted.retryAfterMs()).toBe(0)
    expect(store.data.get('vault.failures')).toBe('1')
  })

  it('does not wait longer than the longest delay when the clock goes backwards', async () => {
    let now = 10_000_000
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST, now: () => now })
    await vault.setup('123456')
    store.set('vault.blockedUntil', String(now + 24 * 3600_000))
    expect(vault.retryAfterMs()).toBe(RETRY_DELAY_MS)
    now += RETRY_DELAY_MS
    expect(vault.retryAfterMs()).toBe(0)
  })

  it('changes the master password without re-encrypting data', async () => {
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST })
    await vault.setup('mat-khau-cu-1')
    const blob = vault.encrypt('dữ liệu', 'x')
    expect(await vault.changePassword('sai-roi-nhe', 'mat-khau-moi')).toBe(false)
    expect(await vault.changePassword('mat-khau-cu-1', 'mat-khau-moi')).toBe(true)
    vault.lock()
    expect(await vault.unlock('mat-khau-cu-1')).toBe(false)
    expect(await vault.unlock('mat-khau-moi')).toBe(true)
    expect(vault.decrypt(blob, 'x')).toBe('dữ liệu')
  })

  it('verifies the master password without changing the lock state, with the same wait', async () => {
    let now = 0
    const vault = new Vault(memoryStore(), { kdf: FAST, now: () => now })
    await vault.setup('mat-khau-chinh')
    vault.lock()
    expect(await vault.verify('mat-khau-chinh')).toBe(true)
    expect(vault.isUnlocked()).toBe(false)
    await vault.unlock('mat-khau-chinh')
    for (let i = 0; i < FREE_ATTEMPTS; i++) expect(await vault.verify('sai')).toBe(false)
    expect(vault.isUnlocked()).toBe(true)
    expect(await vault.verify('mat-khau-chinh')).toBe(false)
    now += FIRST_RETRY_DELAY_MS
    expect(await vault.verify('mat-khau-chinh')).toBe(true)
  })

  it('refuses damaged settings instead of guessing', async () => {
    const store = memoryStore()
    store.set('vault', '{"alg":"scrypt"}')
    await expect(new Vault(store, { kdf: FAST }).unlock('whatever')).rejects.toThrow(/damaged/)
  })
})

/** Giả DPAPI: XOR với một byte; `broken` thì giải mã ném lỗi như khi chép sang máy khác. */
function fakeOsBox(opts: { broken?: boolean; available?: boolean } = {}) {
  const xor = (b: Buffer) => Buffer.from(b.map((x) => x ^ 0x5a))
  return {
    available: () => opts.available ?? true,
    encrypt: (plain: Buffer) => xor(plain),
    decrypt: (blob: Buffer) => {
      if (opts.broken) throw new Error('DPAPI failed')
      return xor(blob)
    },
  }
}

describe('Vault without PIN (key held by Windows)', () => {
  it('sets up without a PIN and reopens with the OS key', () => {
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    expect(vault.usesPin()).toBe(false)
    expect(vault.osAvailable()).toBe(true)
    vault.setupWithoutPin()
    expect(vault.isUnlocked()).toBe(true)
    expect(vault.usesPin()).toBe(false)
    expect(JSON.parse(store.data.get('vault')!)).toMatchObject({ mode: 'os' })
    const blob = vault.encrypt('p@ss', 'aad')

    const again = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    expect(again.isUnlocked()).toBe(false)
    expect(again.unlockWithOs()).toBe(true)
    expect(again.decrypt(blob, 'aad')).toBe('p@ss')
  })

  it('refuses to set up without a PIN when there is no OS key or a vault exists', async () => {
    expect(() =>
      new Vault(memoryStore(), { osBox: fakeOsBox({ available: false }) }).setupWithoutPin(),
    ).toThrow()
    expect(() => new Vault(memoryStore()).setupWithoutPin()).toThrow()
    const store = memoryStore()
    await new Vault(store, { kdf: FAST }).setup('123456')
    expect(() => new Vault(store, { kdf: FAST, osBox: fakeOsBox() }).setupWithoutPin()).toThrow()
  })

  it('stays locked when the OS key cannot open the data key (copied to another machine)', () => {
    const store = memoryStore()
    new Vault(store, { osBox: fakeOsBox() }).setupWithoutPin()
    const other = new Vault(store, { osBox: fakeOsBox({ broken: true }) })
    expect(other.unlockWithOs()).toBe(false)
    expect(other.isUnlocked()).toBe(false)
  })

  it('treats an old vault without a mode as a PIN vault', async () => {
    const store = memoryStore()
    await new Vault(store, { kdf: FAST }).setup('123456')
    const raw = JSON.parse(store.data.get('vault')!) as Record<string, unknown>
    delete raw['mode']
    store.data.set('vault', JSON.stringify(raw))
    const vault = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    expect(vault.usesPin()).toBe(true)
    expect(vault.unlockWithOs()).toBe(false)
    expect(await vault.unlock('123456')).toBe(true)
  })

  it('disables the PIN only with the right PIN, keeping the data readable', async () => {
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    await vault.setup('111111')
    const blob = vault.encrypt('p@ss', 'aad')

    expect(await vault.disablePin('999999')).toBe(false)
    expect(vault.usesPin()).toBe(true)
    expect(store.data.get('vault.failures')).toBe('1')

    expect(await vault.disablePin('111111')).toBe(true)
    expect(vault.usesPin()).toBe(false)
    expect(vault.isUnlocked()).toBe(true)

    const again = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    expect(again.unlockWithOs()).toBe(true)
    expect(again.decrypt(blob, 'aad')).toBe('p@ss')
  })

  it('enables a PIN again, keeping the data readable', async () => {
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    vault.setupWithoutPin()
    const blob = vault.encrypt('p@ss', 'aad')
    await vault.enablePin('222222')
    expect(vault.usesPin()).toBe(true)
    expect(JSON.parse(store.data.get('vault')!)).toMatchObject({ mode: 'pin', alg: 'argon2id' })

    const again = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    expect(again.unlockWithOs()).toBe(false)
    expect(await again.unlock('222222')).toBe(true)
    expect(again.decrypt(blob, 'aad')).toBe('p@ss')
  })

  it('needs an unlocked vault to enable a PIN', async () => {
    const store = memoryStore()
    new Vault(store, { osBox: fakeOsBox() }).setupWithoutPin()
    await expect(
      new Vault(store, { kdf: FAST, osBox: fakeOsBox() }).enablePin('222222'),
    ).rejects.toThrow()
  })

  it('reset forgets the vault and the failure counter', async () => {
    const store = memoryStore()
    const vault = new Vault(store, { kdf: FAST, osBox: fakeOsBox() })
    await vault.setup('111111')
    await vault.unlock('000000')
    vault.reset()
    expect(vault.isSetUp()).toBe(false)
    expect(vault.isUnlocked()).toBe(false)
    expect(vault.retryAfterMs()).toBe(0)
    expect(store.data.get('vault.failures') ?? '0').toBe('0')
  })
})

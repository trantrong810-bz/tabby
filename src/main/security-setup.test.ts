import { describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  on: new Map<string, () => void>(),
  plain: vi.fn(),
  lock: vi.fn(),
  start: vi.fn(),
}))
vi.mock('electron', () => ({
  powerMonitor: {
    on: (name: string, fn: () => void) => fake.on.set(name, fn),
    getSystemIdleTime: () => 0,
  },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(text),
    decryptString: (blob: Buffer) => blob.toString(),
    setUsePlainTextEncryption: fake.plain,
  },
}))
vi.mock('./security', () => ({
  Security: class {
    start = fake.start
    lock = fake.lock
  },
}))
const { createVault, setupSecurity } = await import('./security-setup')
const { createE2eEnv } = await import('./e2e-env')

const store = { get: () => null, set: vi.fn(), delete: vi.fn() }

describe('createVault', () => {
  it('lets Windows keep the key', () => {
    expect(createVault(store, createE2eEnv(true, {})).osAvailable()).toBe(true)
    expect(fake.plain).not.toHaveBeenCalled()
  })

  it('ignores the test switches in the packaged app', () => {
    const vars = { TABBY_E2E_FORCE_PIN: '1', TABBY_E2E_PLAIN_OS_KEY: '1' }
    expect(createVault(store, createE2eEnv(true, vars)).osAvailable()).toBe(true)
    expect(fake.plain).not.toHaveBeenCalled()
    expect(createVault(store, createE2eEnv(false, vars)).osAvailable()).toBe(false)
    expect(fake.plain).toHaveBeenCalledWith(true)
  })
})

describe('setupSecurity', () => {
  it('starts auto-lock, and locks with Windows or when the machine sleeps', () => {
    setupSecurity({ settings: store } as never)
    expect(fake.start).toHaveBeenCalledTimes(1)
    fake.on.get('lock-screen')!()
    fake.on.get('suspend')!()
    expect(fake.lock).toHaveBeenCalledTimes(2)
  })
})

import { describe, expect, it, vi } from 'vitest'
import { ClipboardGuard } from './clipboard'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { createRepository } from './repository'
import { AccountSecrets } from './secrets'
import { DEFAULT_AUTO_LOCK_MINUTES, Security } from './security'
import { FIRST_RETRY_DELAY_MS, Vault } from './vault'

/** Khóa thử của RFC 6238 (base32 của "12345678901234567890"), không phải bí mật thật. */
const RFC_6238_SEED = 'GEZDGNBVGY3TQOJQ'.repeat(2)

/** Giả DPAPI (XOR); `broken` = dữ liệu chép từ máy khác. */
function fakeOsBox(opts: { broken?: boolean } = {}) {
  const xor = (b: Buffer) => Buffer.from(b.map((x) => x ^ 0x5a))
  return {
    available: () => true,
    encrypt: xor,
    decrypt: (b: Buffer) => {
      if (opts.broken) throw new Error('DPAPI failed')
      return xor(b)
    },
  }
}

function setup(
  opts: { osBox?: ReturnType<typeof fakeOsBox>; db?: ReturnType<typeof openDatabase> } = {},
) {
  const db = opts.db ?? openDatabase(':memory:')
  const repo = createRepository(db)
  const settings = new Settings(db)
  const clock = { now: 59_000 }
  const vault = new Vault(settings, {
    kdf: { memory: 1024, passes: 1, parallelism: 1 },
    now: () => clock.now,
    ...(opts.osBox ? { osBox: opts.osBox } : {}),
  })
  let clip = ''
  const clipboard = new ClipboardGuard({
    writeText: (t) => {
      clip = t
      return Promise.resolve()
    },
    readText: () => Promise.resolve(clip),
  })
  const idle = { seconds: 0 }
  const deps = {
    vault,
    settings,
    secrets: new AccountSecrets(db, vault),
    repo,
    clipboard,
    idleSeconds: () => idle.seconds,
    publish: vi.fn(),
    onUnlocked: vi.fn(),
    onLocked: vi.fn(),
    lockSnapshot: vi.fn(() => ({
      shell: 'data:image/jpeg;base64,AA==',
      page: null,
      pageBounds: null,
    })),
    now: () => 59_000,
    clearSecrets: vi.fn(),
  }
  const type = repo.createAccountType({ name: 'FB', homeUrl: 'https://facebook.com/', color: null })
  const account = repo.createAccount({ typeId: type.id, nickname: 'A', username: 'a@x.vn' })
  return {
    security: new Security(deps),
    deps,
    clock,
    idle,
    account,
    repo,
    type,
    settings,
    vault,
    clipboard: () => clip,
  }
}

describe('Security', () => {
  it('hands out the lock snapshot only while locked', async () => {
    const { security } = setup()
    await security.setup('123456')
    expect(security.lockSnapshot()).toBeNull()
    security.lock()
    expect(security.lockSnapshot()?.shell).toBe('data:image/jpeg;base64,AA==')
    await security.unlock('123456')
    expect(security.lockSnapshot()).toBeNull()
  })

  it('goes setup → unlocked → pin (temporary lock) → unlocked and tells the app each time', async () => {
    const { security, deps, vault } = setup()
    expect(security.status()).toEqual({
      state: 'setup',
      retryAfterMs: 0,
      autoLockMinutes: DEFAULT_AUTO_LOCK_MINUTES,
      usernameUnlock: true,
      usernameUnlockAvailable: false,
      pinEnabled: false,
      canDisablePin: false,
    })
    expect((await security.setup('123456')).state).toBe('unlocked')
    expect(deps.onUnlocked).toHaveBeenCalledTimes(1)
    expect(security.lock().state).toBe('pin')
    expect(security.isUnlocked()).toBe(false)
    // Khóa tạm: khóa dữ liệu vẫn trong bộ nhớ, tab vẫn chạy.
    expect(vault.isUnlocked()).toBe(true)
    expect(deps.onLocked).toHaveBeenCalledTimes(1)
    expect((await security.unlock('000000')).state).toBe('pin')
    expect(deps.onUnlocked).toHaveBeenCalledTimes(1)
    expect((await security.unlock('123456')).state).toBe('unlocked')
    expect(deps.onUnlocked).toHaveBeenCalledTimes(2)
    expect(deps.publish.mock.calls.map((c) => (c[0] as { state: string }).state)).toEqual([
      'unlocked',
      'pin',
      'pin',
      'unlocked',
    ])
  })

  it('after a restart (hard lock) the PIN decrypts the vault again', async () => {
    const { security, vault } = setup()
    await security.setup('123456')
    expect(security.hardLock().state).toBe('locked')
    expect(vault.isUnlocked()).toBe(false)
    expect((await security.unlock('000000')).state).toBe('locked')
    expect((await security.unlock('123456')).state).toBe('unlocked')
  })

  it('removes the old separate PIN left by earlier versions', () => {
    const { settings, deps } = setup()
    settings.set('pin.enc', 'v1.old')
    new Security(deps)
    expect(settings.get('pin.enc')).toBeNull()
  })

  it('changes the PIN only with the current PIN', async () => {
    const { security } = setup()
    await security.setup('123456')
    expect(await security.changePin('000000', '654321')).toBe(false)
    expect(await security.changePin('123456', '654321')).toBe(true)
    security.hardLock()
    expect((await security.unlock('123456')).state).toBe('locked')
    expect((await security.unlock('654321')).state).toBe('unlocked')
  })

  it('locks by itself after the idle minutes, never when set to 0', async () => {
    const { security, idle } = setup()
    await security.setup('123456')
    idle.seconds = DEFAULT_AUTO_LOCK_MINUTES * 60 - 1
    security.checkIdle()
    expect(security.isUnlocked()).toBe(true)
    idle.seconds += 1
    security.checkIdle()
    expect(security.isUnlocked()).toBe(false)

    await security.unlock('123456')
    expect(security.setAutoLockMinutes(0).autoLockMinutes).toBe(0)
    idle.seconds = 10 ** 6
    security.checkIdle()
    expect(security.isUnlocked()).toBe(true)
  })

  it('copies username, password and the current 2FA code, and clears on lock', async () => {
    const { security, account, clipboard } = setup()
    await security.setup('123456')
    await expect(security.copy(account.id, 'password')).rejects.toThrow(/no password/)
    const updated = security.setSecrets(account.id, {
      password: 'p@ss',
      totpSecret: RFC_6238_SEED,
    })
    expect(updated).toMatchObject({ hasPassword: true, hasTotp: true })
    await security.copy(account.id, 'username')
    expect(clipboard()).toBe('a@x.vn')
    await security.copy(account.id, 'totp')
    expect(clipboard()).toBe('287082')
    expect(security.totp(account.id)).toEqual({ code: '287082', secondsLeft: 1 })
    await security.copy(account.id, 'password')
    expect(clipboard()).toBe('p@ss')
    security.lock()
    await vi.waitFor(() => expect(clipboard()).toBe(''))
  })

  describe('temporary lock', () => {
    async function locked() {
      const ctx = setup()
      ctx.repo.createAccount({ typeId: ctx.type.id, nickname: 'B', username: 'B@X.vn' })
      ctx.repo.createAccount({ typeId: ctx.type.id, nickname: 'C', username: 'c@x.vn' })
      await ctx.security.setup('123456')
      ctx.security.lock()
      return ctx
    }

    it('opens with 3 different saved usernames (any case), not with 2 or unknown ones', async () => {
      const { security } = await locked()
      expect(security.status().usernameUnlockAvailable).toBe(true)
      expect((await security.unlockWithUsernames(['a@x.vn', 'a@x.vn', 'b@x.vn'])).state).toBe('pin')
      expect((await security.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'khong@co.vn'])).state).toBe(
        'pin',
      )
      expect((await security.unlockWithUsernames([' A@x.vn ', 'b@x.vn', 'C@X.VN'])).state).toBe(
        'unlocked',
      )
    })

    it('refuses the 3-name path when turned off or with fewer than 3 saved usernames', async () => {
      const { security, settings } = await locked()
      expect(security.setUsernameUnlock(false).usernameUnlock).toBe(false)
      expect(security.status().usernameUnlockAvailable).toBe(false)
      const s = await security.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'c@x.vn'])
      expect(s.state).toBe('pin')
      // Không tính là lần sai (đường này bị tắt).
      expect(settings.get('vault.failures') ?? '0').toBe('0')

      const small = setup()
      await small.security.setup('123456')
      small.security.lock()
      expect(small.security.status().usernameUnlockAvailable).toBe(false)
    })

    it('wrong PINs and wrong names share one counter: 5 wrong → wait 1 minute, key kept', async () => {
      const { security, vault, clock } = await locked()
      for (let i = 0; i < 3; i++) await security.unlock('999999')
      await security.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'sai@x.vn'])
      const s = await security.unlock('111111')
      expect(s.state).toBe('pin')
      expect(s.retryAfterMs).toBe(FIRST_RETRY_DELAY_MS)
      expect(vault.isUnlocked()).toBe(true)
      // Trong lúc chờ: cả PIN đúng lẫn 3 tên đúng đều chưa mở được.
      expect((await security.unlock('123456')).state).toBe('pin')
      expect((await security.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'c@x.vn'])).state).toBe('pin')
      clock.now += FIRST_RETRY_DELAY_MS
      expect((await security.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'c@x.vn'])).state).toBe(
        'unlocked',
      )
      expect(security.status().retryAfterMs).toBe(0)
    })

    it('hardLock drops the key; names do nothing when not temporarily locked', async () => {
      const { security, vault } = await locked()
      expect(security.hardLock().state).toBe('locked')
      expect(vault.isUnlocked()).toBe(false)
      expect((await security.unlockWithUsernames(['a@x.vn', 'b@x.vn', 'c@x.vn'])).state).toBe(
        'locked',
      )
    })
  })

  describe('without a PIN (key held by Windows)', () => {
    it('boots a fresh install straight into the app, without a PIN', async () => {
      const { security, deps } = setup({ osBox: fakeOsBox() })
      const status = await security.boot()
      expect(status).toMatchObject({ state: 'unlocked', pinEnabled: false })
      expect(deps.onUnlocked).toHaveBeenCalledTimes(1)
      expect(security.isUnlocked()).toBe(true)
    })

    it('boots a fresh install into PIN setup when Windows cannot hold the key', async () => {
      const { security, deps } = setup()
      expect((await security.boot()).state).toBe('setup')
      expect(deps.onUnlocked).not.toHaveBeenCalled()
    })

    it('reopens a no-PIN vault on the next start', async () => {
      const db = openDatabase(':memory:')
      await setup({ osBox: fakeOsBox(), db }).security.boot()
      const next = setup({ osBox: fakeOsBox(), db })
      expect((await next.security.boot()).state).toBe('unlocked')
      expect(next.deps.onUnlocked).toHaveBeenCalledTimes(1)
    })

    it('reports osFailed when Windows cannot open the key', async () => {
      const db = openDatabase(':memory:')
      await setup({ osBox: fakeOsBox(), db }).security.boot()
      const other = setup({ osBox: fakeOsBox({ broken: true }), db })
      expect((await other.security.boot()).state).toBe('osFailed')
      expect(other.security.isUnlocked()).toBe(false)
      expect(other.security.lock().state).toBe('osFailed')
    })

    it('resetVault clears saved secrets and opens a fresh no-PIN vault', async () => {
      const db = openDatabase(':memory:')
      await setup({ osBox: fakeOsBox(), db }).security.boot()
      const other = setup({ osBox: fakeOsBox({ broken: true }), db })
      await other.security.boot()
      const status = await other.security.resetVault()
      expect(other.deps.clearSecrets).toHaveBeenCalledTimes(1)
      expect(status).toMatchObject({ state: 'unlocked', pinEnabled: false })
    })

    it('resetVault does nothing unless the vault failed to open', async () => {
      const { security, deps } = setup({ osBox: fakeOsBox() })
      await security.boot()
      await security.resetVault()
      expect(deps.clearSecrets).not.toHaveBeenCalled()
    })

    it('never locks without a PIN: lock button, idle, Windows lock', async () => {
      const { security, idle, deps } = setup({ osBox: fakeOsBox() })
      await security.boot()
      expect(security.lock().state).toBe('unlocked')
      idle.seconds = 10 ** 6
      security.checkIdle()
      expect(security.isUnlocked()).toBe(true)
      expect(deps.onLocked).not.toHaveBeenCalled()
    })

    it('turns the PIN off only with the right PIN', async () => {
      const { security } = setup({ osBox: fakeOsBox() })
      await security.setup('123456')
      expect(security.status().pinEnabled).toBe(true)
      expect(await security.disablePin('000000')).toMatchObject({
        ok: false,
        status: { pinEnabled: true },
      })
      expect(await security.disablePin('123456')).toMatchObject({
        ok: true,
        status: { state: 'unlocked', pinEnabled: false },
      })
    })

    it('turns the PIN back on, after which the app locks again', async () => {
      const { security } = setup({ osBox: fakeOsBox() })
      await security.boot()
      expect((await security.enablePin('654321')).pinEnabled).toBe(true)
      expect(security.lock().state).toBe('pin')
      expect((await security.unlock('654321')).state).toBe('unlocked')
    })

    it('verifyPin(null) is only accepted without a PIN', async () => {
      const off = setup({ osBox: fakeOsBox() })
      await off.security.boot()
      expect(await off.security.verifyPin(null)).toBe(true)
      const on = setup({ osBox: fakeOsBox() })
      await on.security.setup('123456')
      expect(await on.security.verifyPin(null)).toBe(false)
      expect(await on.security.verifyPin('123456')).toBe(true)
    })
  })
})

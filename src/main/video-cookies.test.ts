import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../shared/types'
import { validateCookieRecord } from '../shared/cookies'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { Vault } from './vault'
import { createVideoCookiesController, parseVideoCookies, VideoCookies } from './video-cookies'

const FB = 'https://www.facebook.com/watch?v=1'
const cookie = (domain: string, name: string, value: string): CookieRecord =>
  validateCookieRecord({ name, value, domain, secure: true })

async function setup(file: string | null = null) {
  const db = openDatabase(':memory:')
  const vault = new Vault(new Settings(db), { kdf: { memory: 1024, passes: 1, parallelism: 1 } })
  await vault.setup('123456')
  const store = new VideoCookies(db, vault)
  const accountCookies = vi.fn(() =>
    Promise.resolve([
      cookie('.facebook.com', 'xs', 'PHIEN-FB'),
      cookie('.google.com', 'SID', 'PHIEN-GG'),
    ]),
  )
  const controller = createVideoCookiesController({
    store,
    accounts: () => [
      { id: 1, name: 'Shop A', homeUrl: 'https://m.facebook.com/' },
      { id: 2, name: 'Thư', homeUrl: 'https://mail.google.com/' },
    ],
    accountCookies,
    pickFile: () => Promise.resolve(file),
  })
  return { db, vault, store, controller, accountCookies }
}

describe('parseVideoCookies', () => {
  it('reads JSON, cookies.txt and a Cookie line', () => {
    const json = '[{"name":"a","value":"1","domain":".y.vn"}]'
    const netscape = '.y.vn\tTRUE\t/\tTRUE\t0\ta\t1'
    for (const text of [json, netscape, 'Cookie: a=1; b=x=y==', 'a=1'])
      expect(parseVideoCookies(text, 'y.vn')[0]).toMatchObject({ name: 'a', value: '1' })
    expect(parseVideoCookies('a=1; b=x=y==', 'y.vn')[1]).toMatchObject({
      name: 'b',
      value: 'x=y==',
      domain: '.y.vn',
    })
  })

  it('refuses anything else', () => {
    for (const text of ['', 'xin chào', 'a=1; oops'])
      expect(() => parseVideoCookies(text, 'y.vn')).toThrow()
  })
})

describe('saved cookies', () => {
  it('keeps only the cookies of the site, encrypted', async () => {
    const t = await setup()
    const result = await t.controller.saveAccount(FB, 1)
    expect(result).toMatchObject({ ok: true, state: { site: 'facebook.com', saved: { count: 1 } } })
    expect(JSON.stringify(result)).not.toContain('PHIEN')
    expect(JSON.stringify(t.db.prepare('SELECT * FROM video_cookies').all())).not.toContain('PHIEN')
    expect(t.store.read('facebook.com')).toContain('PHIEN-FB')
    expect(t.store.read('facebook.com')).not.toContain('PHIEN-GG')
  })

  it('offers only accounts of the site, and Google accounts for YouTube', async () => {
    const { controller, accountCookies } = await setup()
    expect(controller.state(FB).accounts).toEqual([{ id: 1, name: 'Shop A' }])
    expect(controller.state('https://youtu.be/a').accounts).toEqual([{ id: 2, name: 'Thư' }])
    await expect(controller.saveAccount(FB, 2)).rejects.toThrow(/account/)
    expect(accountCookies).not.toHaveBeenCalled()
  })

  it('says when there is nothing to save, and keeps what was saved', async () => {
    const { controller } = await setup()
    controller.saveText(FB, 'xs=1')
    const other = '[{"name":"a","value":"1","domain":".evil-facebook.com"}]'
    expect(controller.saveText(FB, other)).toEqual({ ok: false, reason: 'noneForSite' })
    expect(controller.saveText(FB, '???')).toEqual({ ok: false, reason: 'invalid' })
    expect(controller.state(FB).saved?.count).toBe(1)
  })

  it('new cookies take the permission of AI away', async () => {
    const { controller } = await setup()
    controller.saveText(FB, 'xs=1')
    expect(controller.setAi(FB, true).saved?.ai).toBe(true)
    controller.saveText(FB, 'xs=2')
    expect(controller.state(FB).saved?.ai).toBe(false)
  })

  it('removes them, and permission for a site without cookies does nothing', async () => {
    const { controller, store } = await setup()
    controller.saveText(FB, 'xs=1')
    expect(controller.remove(FB).saved).toBeNull()
    expect(controller.setAi(FB, true).saved).toBeNull()
    expect(store.read('facebook.com')).toBeNull()
  })

  it('reads a picked file, and a cancelled choice changes nothing', async () => {
    expect(await (await setup('xs=1')).controller.saveFile(FB)).toMatchObject({ ok: true })
    expect(await (await setup(null)).controller.saveFile(FB)).toBeNull()
  })

  it('cannot be read while locked, or moved to another site', async () => {
    const { controller, store, vault, db } = await setup()
    controller.saveText(FB, 'xs=1')
    db.exec("UPDATE video_cookies SET site = 'x.com'")
    expect(store.read('x.com')).toBeNull()
    db.exec("UPDATE video_cookies SET site = 'facebook.com'")
    expect(store.read('facebook.com')).toContain('xs')
    vault.lock()
    expect(store.read('facebook.com')).toBeNull()
  })
})

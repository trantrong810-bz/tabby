import { describe, expect, it } from 'vitest'
import { openDatabase } from './db'
import { createRepository } from './repository'
import { createPageHistory, MAX_HISTORY_PER_ACCOUNT } from './page-history'

function setup() {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const type = repo.createAccountType({ name: 'Web', homeUrl: 'https://example.com/' })
  const a = repo.createAccount({ typeId: type.id, username: 'a' })
  const b = repo.createAccount({ typeId: type.id, username: 'b' })
  let t = 0
  const history = createPageHistory(db, () => new Date(Date.UTC(2026, 11, 20, 0, 0, t++)))
  return { db, repo, history, a: a.id, b: b.id }
}

describe('page history (gợi ý ô địa chỉ)', () => {
  it('records visits per account and suggests by URL or title, most visited first', () => {
    const { history, a, b } = setup()
    history.record(a, 'https://shopee.vn/', 'Shopee')
    history.record(a, 'https://news.example.com/x', 'Tin tức')
    history.record(a, 'https://shopee.vn/', 'Shopee Việt Nam')
    history.record(b, 'https://shopee.vn/cart', 'Giỏ hàng')
    expect(history.suggest(a, 'shop')).toEqual([
      { url: 'https://shopee.vn/', title: 'Shopee Việt Nam' },
    ])
    expect(history.suggest(a, 'tin')).toEqual([
      { url: 'https://news.example.com/x', title: 'Tin tức' },
    ])
    expect(history.suggest(b, 'shop')).toEqual([
      { url: 'https://shopee.vn/cart', title: 'Giỏ hàng' },
    ])
  })

  it('updates the title of a visited page and ignores non-web URLs', () => {
    const { history, a } = setup()
    history.record(a, 'https://x.example/', '')
    history.setTitle(a, 'https://x.example/', 'Trang X')
    history.record(a, 'about:blank', '')
    history.record(a, 'chrome-error://chromewebdata/', '')
    expect(history.suggest(a, 'x')).toEqual([{ url: 'https://x.example/', title: 'Trang X' }])
    expect(history.suggest(a, 'blank')).toEqual([])
  })

  it('returns nothing for an empty query, limits results and treats % and _ literally', () => {
    const { history, a } = setup()
    for (let i = 0; i < 10; i++) history.record(a, `https://site${i}.example/`, `Site ${i}`)
    expect(history.suggest(a, '')).toEqual([])
    expect(history.suggest(a, 'site', 3)).toHaveLength(3)
    expect(history.suggest(a, '%')).toEqual([])
    expect(history.suggest(a, '_')).toEqual([])
  })

  it(`keeps at most ${MAX_HISTORY_PER_ACCOUNT} pages per account, dropping the oldest`, () => {
    const { history, db, a } = setup()
    for (let i = 0; i < MAX_HISTORY_PER_ACCOUNT + 5; i++)
      history.record(a, `https://p${i}.example/`, '')
    const row = db.prepare('SELECT COUNT(*) AS n FROM page_history WHERE account_id = ?').get(a)
    expect(Number(row?.n)).toBe(MAX_HISTORY_PER_ACCOUNT)
    expect(history.suggest(a, 'p0.example')).toEqual([])
  })

  it('history disappears when the account is deleted for good', () => {
    const { history, repo, db, a } = setup()
    history.record(a, 'https://x.example/', 'X')
    repo.removeAccount(a)
    repo.purgeAccounts([a])
    const row = db.prepare('SELECT COUNT(*) AS n FROM page_history').get()
    expect(Number(row?.n)).toBe(0)
  })
})

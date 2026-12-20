import { describe, expect, it, vi } from 'vitest'
import { fetchSearchSuggestions, SUGGEST_URL } from './search-suggest'

const ok = (body: unknown) =>
  vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(body) })

describe('gợi ý tìm kiếm của Google', () => {
  it('asks Google with the typed text and returns at most 6 suggestions', async () => {
    const fetch = ok(['giá', ['giá vàng', 'giá xăng', 'a', 'b', 'c', 'd', 'e'], []])
    expect(await fetchSearchSuggestions(fetch, 'giá')).toEqual([
      'giá vàng',
      'giá xăng',
      'a',
      'b',
      'c',
      'd',
    ])
    const [url, init] = fetch.mock.calls[0] as [string, { signal: unknown }]
    expect(url).toBe(`${SUGGEST_URL}${encodeURIComponent('giá')}`)
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('returns nothing for empty text, errors or an odd reply', async () => {
    const f = ok([])
    expect(await fetchSearchSuggestions(f, '  ')).toEqual([])
    expect(f).not.toHaveBeenCalled()
    expect(await fetchSearchSuggestions(vi.fn().mockRejectedValue(new Error('x')), 'a')).toEqual([])
    expect(
      await fetchSearchSuggestions(vi.fn().mockResolvedValue({ ok: false, json: vi.fn() }), 'a'),
    ).toEqual([])
    expect(await fetchSearchSuggestions(ok({ x: 1 }), 'a')).toEqual([])
    expect(await fetchSearchSuggestions(ok(['a', [1, 'ok', null]]), 'a')).toEqual(['ok'])
  })
})

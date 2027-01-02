import { expect, it } from 'vitest'
import { POPULAR_SITES, siteDisplayName, siteId } from './video-sites'

it('names readers of one popular site after that site', () => {
  expect(siteDisplayName('FacebookReel')).toBe('Facebook')
  expect(siteDisplayName('BiliBiliBangumi')).toBe('Bilibili')
  expect(siteDisplayName('Twitter')).toBe('X (Twitter)')
  expect(siteDisplayName('zingmp3')).toBe('Zing MP3')
  expect(siteDisplayName('AcFun')).toBe('AcFun')
})

it('finds the id behind every shown name', () => {
  for (const { id, name } of POPULAR_SITES) expect(siteId(name)).toBe(id)
  expect(siteId('FPT Play')).toBe('fptplay')
  expect(siteId('BiliBili')).toBe('bilibili')
  expect(siteId('24tv.ua')).toBe('24tvua')
})

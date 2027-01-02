import { expect, it } from 'vitest'
import { kitToast, videoToast } from './video-notices'

const a = { id: 1, title: 'Bánh chưng' }

it('names one video, counts many', () => {
  expect(videoToast({ actor: 'user', done: [a], failed: [] }, 'vi')).toEqual({
    title: 'Đã tải xong video',
    body: 'Bánh chưng',
  })
  expect(videoToast({ actor: 'user', done: [], failed: [{ ...a, error: 'drm' }] }, 'vi').body).toBe(
    'Bánh chưng\nVideo có khóa bản quyền (DRM).',
  )
  expect(videoToast({ actor: 'ai', done: [a, a], failed: [{ ...a, error: 'drm' }] }, 'vi')).toEqual(
    {
      title: 'Đã tải xong 2/3 video',
      body: '1 video bị lỗi.',
    },
  )
})

it('tells whether the utility is ready', () => {
  expect(kitToast(true, 'vi').title).toContain('sẵn sàng')
  expect(kitToast(false, 'en').title).toContain('Could not')
})

it('a locked app does not show the title of the video', () => {
  const one = { id: 1, title: 'Bí mật' }
  const done = { actor: 'user' as const, done: [one], failed: [] }
  const failed = { ...done, done: [], failed: [{ ...one, error: 'drm' as const }] }
  for (const report of [done, failed]) {
    expect(JSON.stringify(videoToast(report, 'vi'))).toContain('Bí mật')
    expect(JSON.stringify(videoToast(report, 'vi', true))).not.toContain('Bí mật')
  }
})

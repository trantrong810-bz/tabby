import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import type { PlaylistVideo } from '../../../shared/videos'
import { initI18n } from '../i18n'
import { VideoPlaylist } from './VideoPlaylist'

const VIDEOS: PlaylistVideo[] = [
  { id: 'a', title: 'Cách gói bánh chưng', seconds: 504 },
  { id: 'b', title: 'Canh măng khô', seconds: 725 },
  { id: 'c', title: 'Dưa hành', seconds: null },
]

async function setup(start: string[], cut = false) {
  const i18n = await initI18n()
  const seen: string[][] = []
  function Host() {
    const [picked, setPicked] = useState<ReadonlySet<string>>(new Set(start))
    return (
      <VideoPlaylist
        playlist={{ title: 'Món Tết', videos: VIDEOS, current: 'b', cut }}
        picked={picked}
        onPicked={(next) => {
          seen.push([...next])
          setPicked(next)
        }}
        bytesPerSecond={100 * 1024}
        thumbnail={() => Promise.resolve(null)}
      />
    )
  }
  render(
    <I18nextProvider i18n={i18n}>
      <Host />
    </I18nextProvider>,
  )
  return { seen, user: userEvent.setup() }
}
const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })

describe('VideoPlaylist', () => {
  it('lists every video with its number and length, and ticks the picked ones', async () => {
    const { seen, user } = await setup(['b'])
    expect(screen.getByRole('group', { name: 'Playlist “Món Tết”, 3 video' })).toBeTruthy()
    const items = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[1]!.textContent).toContain('12:05')
    expect(box('Canh măng khô').checked).toBe(true)
    expect(box('Dưa hành').checked).toBe(false)
    await user.click(box('Cách gói bánh chưng'))
    expect(new Set(seen.at(-1))).toEqual(new Set(['a', 'b']))
    await user.click(box('Canh măng khô'))
    expect(seen.at(-1)).toEqual(['a'])
  })

  it('says how many are picked, how long and about how big they are', async () => {
    const { user } = await setup(['a', 'b'])
    // 1229 giây × 100 KB ≈ 120 MB.
    expect(screen.getByText(/^Đã chọn 2 \/ 3 · 20:29 · khoảng 120 MB$/)).toBeTruthy()
    await user.click(box('Dưa hành'))
    // Có video không rõ độ dài thì không đoán.
    expect(screen.getByText('Đã chọn 3 / 3')).toBeTruthy()
  })

  it('selects all, or only what the search shows', async () => {
    const { user } = await setup(['b'])
    expect(box('Chọn tất cả').indeterminate).toBe(true)
    await user.type(screen.getByRole('searchbox', { name: 'Tìm trong playlist' }), 'banh')
    expect(screen.queryByRole('checkbox', { name: 'Dưa hành' })).toBeNull()
    await user.click(box('Chọn tất cả'))
    await user.clear(screen.getByRole('searchbox'))
    expect(box('Cách gói bánh chưng').checked).toBe(true)
    expect(box('Canh măng khô').checked).toBe(true)
    expect(box('Dưa hành').checked).toBe(false)
    await user.click(box('Chọn tất cả'))
    expect(box('Dưa hành').checked).toBe(true)
    await user.click(box('Chọn tất cả'))
    expect(box('Canh măng khô').checked).toBe(false)
  })

  it('says when nothing matches, and when the playlist is too long', async () => {
    const { user } = await setup([], true)
    expect(screen.getByText(/chỉ tải được 3 video đầu/)).toBeTruthy()
    await user.type(screen.getByRole('searchbox'), 'zzz')
    expect(screen.getByText('Không có video nào khớp.')).toBeTruthy()
  })
})

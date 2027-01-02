import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { VideoCookiesState, VideoInfo, VideoInfoResult } from '../../../shared/videos'
import { useVideoDraft } from '../hooks/useVideoDraft'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { VideoUtility } from './VideoUtility'

const LINK = 'https://www.facebook.com/videos/1'
const OTHER = 'https://www.youtube.com/watch?v=abc'
const WARNING = /khóa tạm thời hoặc khóa hẳn tài khoản/
const info: VideoInfo = {
  url: LINK,
  title: 'Gói bánh',
  site: 'Facebook',
  uploader: '',
  seconds: null,
  thumbnail: null,
  playlistOnly: false,
  options: [{ quality: 480, bytes: null }],
  audioBytes: null,
  playlist: null,
}
const ready: VideoInfoResult = { ok: true, info }
const failed = (error: 'login' | 'bot' | 'cookieExpired' | 'cookieMissing' | 'drm') =>
  ({ ok: false, error, text: '' }) as const
const none: VideoCookiesState = {
  site: 'facebook.com',
  saved: null,
  accounts: [
    { id: 12, name: '12 (Phụ 1)' },
    { id: 13, name: '13 (Phụ 2)' },
  ],
}
const saved: VideoCookiesState = {
  ...none,
  saved: { count: 9, savedAt: new Date().toISOString(), ai: false },
}

function Host() {
  return <VideoUtility draft={useVideoDraft()} onClose={() => undefined} />
}

async function setup(
  result: VideoInfoResult = ready,
  cookies: VideoCookiesState = none,
  link: string | null = LINK,
) {
  const i18n = await initI18n()
  window.api = createMockApi({
    getVideoInfo: vi.fn().mockResolvedValue(result),
    getVideoCookies: vi.fn().mockResolvedValue(cookies),
  })
  render(
    <I18nextProvider i18n={i18n}>
      <Host />
    </I18nextProvider>,
  )
  const user = userEvent.setup()
  const paste = async (text = LINK): Promise<void> => {
    await user.click(await screen.findByLabelText('Link video'))
    await user.paste(text)
  }
  if (link) await paste(link)
  return { user, paste }
}

const useBox = () => screen.findByRole('checkbox', { name: 'Dùng cookie facebook.com' })

describe('cookie control', () => {
  it.each(['login', 'bot', 'cookieExpired', 'cookieMissing'] as const)(
    'is offered below a %s error',
    async (error) => {
      await setup(failed(error))
      expect(await screen.findByRole('button', { name: 'Dùng cookie…' })).toBeTruthy()
      expect(screen.getByText('Tải bằng đăng nhập của bạn ở facebook.com.')).toBeTruthy()
    },
  )

  it('is not offered below other errors', async () => {
    await setup(failed('drm'))
    await screen.findByRole('alert')
    expect(window.api.getVideoCookies).toHaveBeenCalledWith(LINK)
    expect(screen.queryByRole('button', { name: 'Dùng cookie…' })).toBeNull()
  })

  it('shows what is saved, and has no warning until cookies are on', async () => {
    const { user } = await setup(ready, saved)
    const box = await useBox()
    expect(screen.getByText('9 cookie, lưu hôm nay')).toBeTruthy()
    expect(screen.queryByText(WARNING)).toBeNull()
    await user.click(box)
    expect(await screen.findByText(WARNING)).toBeTruthy()
    await waitFor(() => expect(window.api.getVideoInfo).toHaveBeenLastCalledWith(LINK, true))
    await user.click(await useBox())
    await screen.findByText('Gói bánh')
    expect(screen.queryByText(WARNING)).toBeNull()
  })

  it('downloads with cookies when they are on', async () => {
    const { user } = await setup(ready, saved)
    await user.click(await useBox())
    await user.click(await screen.findByRole('button', { name: 'Tải video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(expect.objectContaining({ cookies: true }))
  })

  it('does not keep cookies on for a new link', async () => {
    const { user, paste } = await setup(ready, saved)
    await user.click(await useBox())
    await screen.findByText(WARNING)
    await user.click(screen.getByRole('button', { name: 'Xóa' }))
    await paste(OTHER)
    await waitFor(() => expect(window.api.getVideoInfo).toHaveBeenLastCalledWith(OTHER, false))
    expect((await useBox()).closest('label')).toBeTruthy()
    expect(((await useBox()) as HTMLInputElement).checked).toBe(false)
    expect(screen.queryByText(WARNING)).toBeNull()
  })

  it('does not show the old result while looking again with cookies', async () => {
    const { user } = await setup(ready, saved)
    const box = await useBox()
    vi.mocked(window.api.getVideoInfo).mockReturnValue(new Promise(() => undefined))
    await user.click(box)
    expect(screen.queryByText('Gói bánh')).toBeNull()
    expect(screen.getByText('Đang xem link…')).toBeTruthy()
  })

  it('ignores saved cookies that arrive for an old link', async () => {
    const { user, paste } = await setup(ready, none, null)
    let answer: (state: VideoCookiesState) => void = () => undefined
    vi.mocked(window.api.getVideoCookies).mockReturnValueOnce(
      new Promise((resolve) => (answer = resolve)),
    )
    await paste()
    await screen.findByText('Gói bánh')
    await user.clear(screen.getByLabelText('Link video'))
    vi.mocked(window.api.getVideoCookies).mockReturnValue(new Promise(() => undefined))
    await paste(OTHER)
    await screen.findByText('Gói bánh')
    await act(async () => {
      answer(saved)
      await Promise.resolve()
    })
    expect(screen.queryByRole('checkbox', { name: 'Dùng cookie facebook.com' })).toBeNull()
  })

  it('lets AI use the cookies, and says when that fails', async () => {
    const { user } = await setup(ready, saved)
    vi.mocked(window.api.setVideoCookiesAi).mockResolvedValueOnce({
      ...saved,
      saved: { ...saved.saved!, ai: true },
    })
    const ai = await screen.findByRole<HTMLInputElement>('checkbox', {
      name: 'Cho AI dùng cookie này mà không hỏi lại',
    })
    await user.click(ai)
    expect(window.api.setVideoCookiesAi).toHaveBeenCalledWith(LINK, true)
    await waitFor(() => expect(ai.checked).toBe(true))
    vi.mocked(window.api.setVideoCookiesAi).mockRejectedValueOnce(new Error('no'))
    await user.click(ai)
    expect((await screen.findByRole('alert')).textContent).toContain('Chưa làm được')
  })

  it('removes the cookies and turns them off', async () => {
    const { user } = await setup(ready, saved)
    await user.click(await useBox())
    await screen.findByText(WARNING)
    vi.mocked(window.api.removeVideoCookies).mockResolvedValue(none)
    await user.click(await screen.findByRole('button', { name: 'Xóa cookie' }))
    expect(window.api.removeVideoCookies).toHaveBeenCalledWith(LINK)
    expect(await screen.findByRole('button', { name: 'Dùng cookie…' })).toBeTruthy()
    await waitFor(() => expect(window.api.getVideoInfo).toHaveBeenLastCalledWith(LINK, false))
    expect(screen.queryByText(WARNING)).toBeNull()
  })
})

describe('cookie dialog', () => {
  const open = async (cookies = none, result: VideoInfoResult = failed('login')) => {
    const ctx = await setup(result, cookies)
    await ctx.user.click(await screen.findByRole('button', { name: 'Dùng cookie…' }))
    return ctx
  }
  const save = () => screen.getByRole('button', { name: 'Lưu và xem lại link' })

  it('copies from the account picked, then turns cookies on and looks again', async () => {
    const { user } = await open()
    expect(screen.getByRole('dialog', { name: 'Cookie cho facebook.com' })).toBeTruthy()
    expect(screen.getByText(WARNING)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mở file…' })).toBeNull()
    await user.selectOptions(screen.getByLabelText('Tài khoản facebook.com'), '13 (Phụ 2)')
    vi.mocked(window.api.saveVideoCookiesFromAccount).mockResolvedValue({ ok: true, state: saved })
    vi.mocked(window.api.getVideoInfo).mockResolvedValue(ready)
    vi.mocked(window.api.getVideoCookies).mockResolvedValue(saved)
    await user.click(save())
    expect(window.api.saveVideoCookiesFromAccount).toHaveBeenCalledWith(LINK, 13)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(await screen.findByText('Gói bánh')).toBeTruthy()
    expect(window.api.getVideoInfo).toHaveBeenLastCalledWith(LINK, true)
    expect(screen.getByText(WARNING)).toBeTruthy()
  })

  it('looks again after changing cookies that were already on', async () => {
    const { user } = await setup(ready, saved)
    await user.click(await useBox())
    await user.click(await screen.findByRole('button', { name: 'Đổi…' }))
    vi.mocked(window.api.saveVideoCookiesFromAccount).mockResolvedValue({ ok: true, state: saved })
    const before = vi.mocked(window.api.getVideoInfo).mock.calls.length
    await user.click(save())
    await waitFor(() => expect(window.api.getVideoInfo).toHaveBeenCalledTimes(before + 1))
    expect(window.api.getVideoInfo).toHaveBeenLastCalledWith(LINK, true)
  })

  it('says why saving did not work', async () => {
    const { user } = await open()
    await user.click(save())
    expect((await screen.findByText('Tài khoản này chưa đăng nhập facebook.com.')).role).toBe(
      'alert',
    )
    vi.mocked(window.api.saveVideoCookiesFromAccount).mockRejectedValue(new Error('no'))
    await user.click(save())
    expect(await screen.findByText('Chưa lưu được. Thử lại.')).toBeTruthy()
    await user.click(screen.getByRole('radio', { name: 'Dán hoặc mở file' }))
    expect(screen.queryByText('Chưa lưu được. Thử lại.')).toBeNull()
    expect(save()).toHaveProperty('disabled', true)
    await user.type(screen.getByLabelText('Dán cookie'), 'abc')
    await user.click(save())
    expect(window.api.saveVideoCookies).toHaveBeenCalledWith(LINK, 'abc')
    expect(await screen.findByText(/Không đọc được cookie/)).toBeTruthy()
    vi.mocked(window.api.saveVideoCookies).mockResolvedValue({ ok: false, reason: 'noneForSite' })
    await user.click(save())
    expect(await screen.findByText('Không có cookie nào của facebook.com.')).toBeTruthy()
  })

  it('starts on paste without accounts, stays open when the file choice is cancelled', async () => {
    const { user } = await open({ ...none, accounts: [] })
    expect(screen.queryByRole('radio', { name: 'Tài khoản trong Tabby' })).toBeNull()
    expect(screen.getByText(WARNING)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Mở file…' }))
    expect(window.api.saveVideoCookiesFile).toHaveBeenCalledWith(LINK)
    expect(screen.getByRole('dialog')).toBeTruthy()
    vi.mocked(window.api.saveVideoCookiesFile).mockResolvedValue({ ok: true, state: saved })
    await user.click(screen.getByRole('button', { name: 'Mở file…' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('forgets the pasted text once closed', async () => {
    const { user } = await open({ ...none, accounts: [] })
    await user.type(screen.getByLabelText('Dán cookie'), 'secret=1')
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    await user.click(screen.getByRole('button', { name: 'Dùng cookie…' }))
    expect(screen.getByLabelText<HTMLTextAreaElement>('Dán cookie').value).toBe('')
  })
})

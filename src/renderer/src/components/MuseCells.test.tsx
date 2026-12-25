import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { initI18n } from '../i18n'
import { museUsage } from '../test-muse'
import { MuseLoginMark, MuseQuotaCell, MuseTasksCell, MuseVideosCell } from './MuseCells'

const now = new Date(2026, 11, 25, 15, 0)
const quota = museUsage().quota!

async function show(cell: ReactElement) {
  const i18n = await initI18n()
  return render(<I18nextProvider i18n={i18n}>{cell}</I18nextProvider>).container
}
const bar = (name: string): HTMLElement => screen.getByRole('meter', { name })
const fill = (name: string): string => (bar(name).firstElementChild as HTMLElement).style.width

describe('MuseQuotaCell', () => {
  it('shows what is left of both limits, the reset date and the time of the read', async () => {
    const root = await show(<MuseQuotaCell usage={museUsage()} now={now} />)
    expect(root.textContent).toContain('còn 64%')
    expect(root.textContent).toContain('còn 570,2 triệu')
    expect(root.textContent).toContain('Đặt lại 31/12 · đọc 14:20')
    expect(bar('Tuần').getAttribute('aria-valuenow')).toBe('64')
    expect(bar('Tuần').className).toBe('muse-bar')
    expect(fill('Tuần')).toBe('64%')
    expect(bar('Bổ sung').className).toBe('muse-bar extra')
    expect(fill('Bổ sung')).toBe('57%')
    expect(root.querySelector('.muse-old')).toBeNull()
  })

  it('less than 20% of the week left: yellow', async () => {
    await show(<MuseQuotaCell usage={museUsage({ quota: { ...quota, weekUsed: 85 } })} now={now} />)
    expect(bar('Tuần').className).toBe('muse-bar week-low')
  })
  it('week used up with additional tokens left: full bar in red', async () => {
    const usage = museUsage({ quota: { ...quota, weekUsed: 100 } })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(bar('Tuần').className).toBe('muse-bar used-up')
    expect(bar('Tuần').getAttribute('aria-valuenow')).toBe('0')
    expect(fill('Tuần')).toBe('100%')
    expect(root.querySelector('.muse-value.used-up')?.textContent).toBe('Hết')
    expect(bar('Bổ sung').className).toBe('muse-bar extra')
  })

  it('both used up: both red', async () => {
    const usage = museUsage({ quota: { ...quota, weekUsed: 100, extraUsed: 100, extraLeft: 0 } })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(bar('Tuần').className).toBe('muse-bar used-up')
    expect(bar('Bổ sung').className).toBe('muse-bar used-up')
    expect([...root.querySelectorAll('.muse-value.used-up')].map((e) => e.textContent)).toEqual([
      'Hết',
      'Hết',
    ])
  })

  it('no additional tokens: says so with an empty bar', async () => {
    const usage = museUsage({ quota: { ...quota, extraUsed: null, extraLeft: null } })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(root.textContent).toContain('không có')
    expect(fill('Bổ sung')).toBe('0%')
  })

  it('old numbers are faded and say when they were read', async () => {
    const usage = museUsage({ error: 'signedOut' })
    const root = await show(<MuseQuotaCell usage={usage} now={new Date(2026, 11, 26, 9, 0)} />)
    expect(root.querySelector('.muse-old')).not.toBeNull()
    expect(root.textContent).toContain('Số cũ, đọc 14:20 25/12')
    expect(root.textContent).not.toContain('Đặt lại')
  })

  it('explains a page that could not be read or loaded, keeping the old numbers', async () => {
    const usage = museUsage({ error: 'unreadable' })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(root.textContent).toContain('còn 64%')
    expect(root.textContent).toContain('Không đọc được trang Muse')
    expect(root.firstElementChild!.getAttribute('title')).toBe('Số cũ, đọc 14:20')
  })

  it.each([
    [null, 'Chưa đọc'],
    ['signedOut', 'Chưa đăng nhập'],
    ['offline', 'Không tải được trang Muse'],
    ['unreadable', 'Không đọc được trang Muse'],
  ] as const)('before the first numbers: %s', async (error, text) => {
    const usage = museUsage({ quota: null, readAt: null, error })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(root.textContent).toBe(text)
    expect(screen.queryByRole('meter')).toBeNull()
  })

  it('says it is reading, with or without numbers', async () => {
    const root = await show(<MuseQuotaCell usage={museUsage({ reading: true })} now={now} />)
    expect(root.textContent).toContain('còn 64%')
    expect(root.textContent).toContain('Đang đọc…')
    expect(root.textContent).not.toContain('Đặt lại')
    const first = museUsage({ quota: null, readAt: null, reading: true })
    expect((await show(<MuseQuotaCell usage={first} now={now} />)).textContent).toBe('Đang đọc…')
  })
})

const never = { chatsReadAt: null, videosToday: 0, requestsToday: 0, requestsWithVideo: 0 }

describe.each([
  ['MuseVideosCell', MuseVideosCell],
  ['MuseTasksCell', MuseTasksCell],
])('%s before the first read', (_name, Cell) => {
  it.each([
    [{}, 'Chưa đọc'],
    [{ chatsReading: true }, 'Đang đọc…'],
    [{ chatsError: 'signedOut' }, 'Chưa đăng nhập'],
    [{ chatsError: 'offline' }, 'Không tải được trang Muse'],
    [{ chatsError: 'unreadable' }, 'Không đọc được khung chat'],
  ] as const)('%o', async (patch, text) => {
    const root = await show(<Cell usage={museUsage({ ...never, ...patch })} now={now} />)
    expect(root.textContent).toBe(text)
    expect(root.querySelector('.table-muted')).not.toBeNull()
  })

  it('is faded with old numbers only', async () => {
    const root = await show(<Cell usage={museUsage()} now={now} />)
    expect(root.querySelector('.muse-old')).toBeNull()
    const old = await show(<Cell usage={museUsage({ chatsError: 'offline' })} now={now} />)
    expect(old.querySelector('.muse-cell.muse-old')).not.toBeNull()
  })
})

describe('MuseVideosCell', () => {
  it('shows the videos of today and when they were counted', async () => {
    const root = await show(<MuseVideosCell usage={museUsage()} now={now} />)
    expect(root.querySelector('strong')?.textContent).toBe('12 video hôm nay')
    expect([...root.querySelectorAll('.muse-note')].map((e) => e.textContent)).toEqual([
      'cập nhật 14:30',
    ])
    expect(root.firstElementChild!.getAttribute('title')).toContain('khung chat')
  })
  it('says it is reading, keeping the count', async () => {
    const usage = museUsage({ chatsReading: true, chatsError: 'offline' })
    const root = await show(<MuseVideosCell usage={usage} now={now} />)
    expect(root.textContent).toBe('12 video hôm nayĐang đọc…')
  })
  it('says why the last read failed, keeping the count and its time', async () => {
    const usage = museUsage({ chatsError: 'unreadable' })
    const root = await show(<MuseVideosCell usage={usage} now={now} />)
    expect(root.textContent).toContain('12 video hôm nay')
    expect(root.textContent).toContain('cập nhật 14:30')
    expect(root.querySelector('.muse-note.muse-unread')?.textContent).toBe(
      'Không đọc được khung chat',
    )
  })
  it('shows a new count that misses side chats, and says so', async () => {
    const root = await show(
      <MuseVideosCell usage={museUsage({ chatsError: 'partial' })} now={now} />,
    )
    expect(root.textContent).toBe('12 video hôm naycập nhật 14:30Chưa đủ chat phụ')
    expect(root.querySelector('.muse-old')).toBeNull()
  })
})

describe('MuseTasksCell', () => {
  it('shows requests and how many have a video', async () => {
    const root = await show(<MuseTasksCell usage={museUsage()} now={now} />)
    expect(root.querySelector('strong')?.textContent).toBe('5 yêu cầu')
    expect(root.querySelector('.muse-note')?.textContent).toBe('4 có video')
    expect(root.querySelector('svg')).toBeNull()
    expect(root.firstElementChild!.getAttribute('title')).toContain('yêu cầu')
  })
  it('no requests today: just says so', async () => {
    const usage = museUsage({ requestsToday: 0, requestsWithVideo: 0 })
    expect((await show(<MuseTasksCell usage={usage} now={now} />)).textContent).toBe('0 yêu cầu')
  })
})

describe('MuseLoginMark', () => {
  it('good after a read, signed out when Muse asked to sign in', async () => {
    expect((await show(<MuseLoginMark usage={museUsage()} />)).textContent).toBe('Cookie tốt')
    const out = await show(<MuseLoginMark usage={museUsage({ error: 'signedOut' })} />)
    expect(out.querySelector('.muse-signed-out')?.textContent).toBe('Hết đăng nhập')
  })
  it('shows nothing when it is not known', async () => {
    const never = museUsage({ quota: null, readAt: null })
    expect((await show(<MuseLoginMark usage={never} />)).textContent).toBe('')
    expect(
      (await show(<MuseLoginMark usage={museUsage({ error: 'offline' })} />)).textContent,
    ).toBe('')
  })
})

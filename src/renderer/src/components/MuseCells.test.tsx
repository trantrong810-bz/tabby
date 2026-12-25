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

  it('week used up with additional tokens left: full bar in the week-out colour', async () => {
    const usage = museUsage({ quota: { ...quota, weekUsed: 100 } })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(bar('Tuần').className).toBe('muse-bar week-out')
    expect(bar('Tuần').getAttribute('aria-valuenow')).toBe('0')
    expect(fill('Tuần')).toBe('100%')
    expect(root.querySelector('.muse-value.week-out')?.textContent).toBe('Hết')
    expect(bar('Bổ sung').className).toBe('muse-bar extra')
  })

  it('both used up: both red', async () => {
    const usage = museUsage({ quota: { ...quota, weekUsed: 100, extraUsed: 100, extraLeft: 0 } })
    const root = await show(<MuseQuotaCell usage={usage} now={now} />)
    expect(bar('Tuần').className).toBe('muse-bar all-out')
    expect(bar('Bổ sung').className).toBe('muse-bar all-out')
    expect([...root.querySelectorAll('.muse-value.all-out')].map((e) => e.textContent)).toEqual([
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

describe('MuseVideosCell', () => {
  it('shows videos of today and of the last 24 hours, and since when Tabby counts', async () => {
    const root = await show(<MuseVideosCell usage={museUsage()} now={now} />)
    expect(root.textContent).toContain('12 video hôm nay')
    expect(root.textContent).toContain('24 giờ qua: 17 video')
    expect(root.firstElementChild!.getAttribute('title')).toContain('Tabby đếm từ 08:00 24/12')
  })
  it('shows "not read yet" before the library was read', async () => {
    const root = await show(<MuseVideosCell usage={museUsage({ countingSince: null })} now={now} />)
    expect(root.textContent).toBe('Chưa đọc')
  })
  it('says when the library could not be read, keeping the count', async () => {
    const root = await show(<MuseVideosCell usage={museUsage({ videosUnread: true })} now={now} />)
    expect(root.textContent).toContain('12 video hôm nay')
    expect(root.querySelector('.muse-note.muse-unread')?.textContent).toBe('Không đọc được Library')
    const never = museUsage({ countingSince: null, videosUnread: true })
    expect((await show(<MuseVideosCell usage={never} now={now} />)).textContent).toBe(
      'Không đọc được Library',
    )
  })
  it('is faded with old numbers', async () => {
    const root = await show(<MuseVideosCell usage={museUsage({ error: 'offline' })} now={now} />)
    expect(root.querySelector('.muse-old')).not.toBeNull()
  })
})

describe('MuseTasksCell', () => {
  it('shows done and failed, readable without colours', async () => {
    const root = await show(<MuseTasksCell usage={museUsage()} now={now} />)
    expect(screen.getByLabelText('286 việc xong').textContent).toContain('286')
    expect(screen.getByLabelText('10 việc lỗi').textContent).toContain('10')
    expect(root.querySelectorAll('svg')).toHaveLength(2)
    expect(root.firstElementChild!.getAttribute('title')).toContain('Đếm từ 08:00 24/12')
    expect(root.querySelector('.muse-unread, .muse-old')).toBeNull()
  })
  it('says "not read yet" instead of 0 before the first read', async () => {
    const none = { tasksSince: null, tasksDone: 0, tasksFailed: 0 }
    expect((await show(<MuseTasksCell usage={museUsage(none)} now={now} />)).textContent).toBe(
      'Chưa đọc',
    )
    const unread = museUsage({ ...none, tasksUnread: true })
    expect((await show(<MuseTasksCell usage={unread} now={now} />)).textContent).toBe(
      'Không đọc được Activity',
    )
  })
  it('shows results reported by the AI before Activity was read', async () => {
    const root = await show(<MuseTasksCell usage={museUsage({ tasksSince: null })} now={now} />)
    expect(root.textContent).toContain('286')
    expect(root.firstElementChild!.getAttribute('title')).toContain('Số AI đã báo')
  })
  it('says when Activity could not be read, and fades old numbers', async () => {
    const root = await show(<MuseTasksCell usage={museUsage({ tasksUnread: true })} now={now} />)
    expect(root.querySelector('.muse-note.muse-unread')?.textContent).toBe(
      'Không đọc được Activity',
    )
    const old = await show(<MuseTasksCell usage={museUsage({ error: 'offline' })} now={now} />)
    expect(old.querySelector('.muse-old')).not.toBeNull()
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

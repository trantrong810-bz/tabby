import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AI_LINGER_MS, AiActivity, AiStoppedError, MAX_TARGET } from './activity'

const typing = { kind: 'control', action: 'type', target: 'Mô tả video' } as const
const reading = { kind: 'view', action: 'read' } as const

function setup() {
  const names = new Map<number, string>([
    [1, '#1 (Video 1)'],
    [3, '#3'],
    [-1, ''],
  ])
  const pages = new Map<number, number>([
    [1, 10],
    [3, 30],
    [-1, 90],
  ])
  const onChanged = vi.fn()
  const activity = new AiActivity({
    nameOf: (id) => names.get(id) ?? null,
    pageOf: (id) => pages.get(id) ?? null,
    onChanged,
  })
  return { activity, names, pages, onChanged }
}

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('AiActivity', () => {
  it('shows what the AI does and hides it 10 seconds after the last command', async () => {
    const { activity, onChanged } = setup()
    await activity.guard([1], () => activity.report(1, typing))
    expect(activity.list()).toEqual([
      {
        browserId: 1,
        pageId: 10,
        name: '#1 (Video 1)',
        kind: 'control',
        action: 'type',
        target: 'Mô tả video',
        stopped: false,
      },
    ])
    vi.advanceTimersByTime(AI_LINGER_MS - 1)
    expect(activity.list()).toHaveLength(1)
    onChanged.mockClear()
    vi.advanceTimersByTime(1)
    expect(activity.list()).toEqual([])
    expect(onChanged).toHaveBeenCalledOnce()
  })

  it('stays on during a long wait', async () => {
    const { activity } = setup()
    let finish = (): void => undefined
    const call = activity.guard([1], () => {
      activity.report(1, { kind: 'view', action: 'waitVideo' })
      return new Promise<void>((resolve) => (finish = resolve))
    })
    await vi.advanceTimersByTimeAsync(AI_LINGER_MS * 6)
    expect(activity.list()).toHaveLength(1)
    finish()
    await call
    await vi.advanceTimersByTimeAsync(AI_LINGER_MS)
    expect(activity.list()).toEqual([])
  })

  it('keeps "control" while the AI only reads after acting; reading alone is "view"', () => {
    const { activity } = setup()
    activity.report(3, reading)
    expect(activity.list()[0]).toMatchObject({ kind: 'view', action: 'read' })
    activity.report(1, typing)
    activity.report(1, reading)
    expect(activity.list()[1]).toMatchObject({ kind: 'control', action: 'read', target: null })
  })

  it('points at the page the AI ends on', async () => {
    const { activity, pages } = setup()
    await activity.guard([1], () => {
      activity.report(1, { kind: 'control', action: 'open' })
      pages.set(1, 11)
    })
    expect(activity.list()[0]!.pageId).toBe(11)
  })

  it('shortens long names from the page', () => {
    const { activity } = setup()
    activity.report(1, { ...typing, target: `  a\n b ${'x'.repeat(100)}` })
    const target = activity.list()[0]!.target!
    expect(target.length).toBeLessThanOrEqual(MAX_TARGET)
    expect(target.startsWith('a b x')).toBe(true)
    expect(target.endsWith('…')).toBe(true)
  })

  it('refuses a stopped tab, keeps its row, and only resume lets the AI back', async () => {
    const { activity } = setup()
    activity.report(1, typing)
    activity.stop([1])
    const run = vi.fn()
    await expect(activity.guard([1], run)).rejects.toThrow(AiStoppedError)
    expect(run).not.toHaveBeenCalled()
    expect(() => activity.report(1, typing)).toThrow(AiStoppedError)
    await activity.guard([3], () => activity.report(3, reading))
    vi.advanceTimersByTime(AI_LINGER_MS * 10)
    expect(activity.list()).toMatchObject([{ browserId: 1, stopped: true }])
    activity.resume([1])
    expect(activity.isStopped(1)).toBe(false)
    expect(activity.list()).toEqual([])
  })

  it('interrupts the running command of the stopped tab only', async () => {
    const { activity } = setup()
    const one = activity.guard([1], () => new Promise(() => undefined))
    const failed = expect(one).rejects.toThrow(AiStoppedError)
    let done: (v: string) => void = () => undefined
    const three = activity.guard([3], () => new Promise<string>((resolve) => (done = resolve)))
    activity.stop([1])
    await failed
    done('ok')
    await expect(three).resolves.toBe('ok')
  })

  it('"stop everywhere" also blocks tabs the AI has not used yet', () => {
    const { activity } = setup()
    activity.report(1, typing)
    activity.stop(null)
    expect(activity.isStopped(3)).toBe(true)
    expect(() => activity.assertNotAllStopped()).toThrow(AiStoppedError)
    expect(activity.list()).toMatchObject([{ browserId: 1, stopped: true }])
    activity.resume(null)
    expect(activity.isStopped(1)).toBe(false)
    expect(activity.isStopped(3)).toBe(false)
  })

  it('resuming one tab after "stop everywhere" keeps the others blocked while one is still listed', () => {
    const { activity } = setup()
    activity.report(1, typing)
    activity.report(3, reading)
    activity.stop(null)
    activity.resume([1])
    expect(activity.isStopped(1)).toBe(false)
    expect(activity.isStopped(3)).toBe(true)
    expect(activity.isStopped(-1)).toBe(true)
    // Không còn hàng nào để bấm: không được chặn ngầm.
    activity.resume([3])
    expect(activity.isStopped(-1)).toBe(false)
  })

  it('keeps an account stopped after its tab is closed, forgets blank browsers and deleted accounts', () => {
    const { activity, names } = setup()
    activity.stop([1, 3, -1])
    names.delete(3)
    names.delete(-1)
    activity.closed(-1)
    activity.closed(1)
    expect(activity.isStopped(1)).toBe(true)
    expect(activity.isStopped(3)).toBe(false)
    expect(activity.isStopped(-1)).toBe(false)
    expect(activity.list().map((t) => t.browserId)).toEqual([1])
  })

  it('knows the name of an element by its latest ref', () => {
    const { activity } = setup()
    activity.remember(1, [{ ref: 0, name: 'Mô tả video' }])
    expect(activity.nameOfRef(1, 0)).toBe('Mô tả video')
    activity.remember(1, [{ ref: 4, name: 'Tạo' }])
    expect(activity.nameOfRef(1, 0)).toBeNull()
    expect(activity.nameOfRef(1, null)).toBeNull()
  })
})

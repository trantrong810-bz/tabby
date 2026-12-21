import { describe, expect, it, vi } from 'vitest'
import {
  acquireDebugger,
  debuggerHolders,
  releaseDebugger,
  withDebugger,
  type DebuggerLike,
} from './debugger-lease'

function fakeDebugger() {
  let attached = false
  const dbg = {
    isAttached: () => attached,
    attach: vi.fn(() => {
      attached = true
    }),
    detach: vi.fn(() => {
      attached = false
    }),
    sendCommand: vi.fn(() => Promise.resolve({})),
    dropExternally: () => {
      attached = false
    },
  }
  return dbg as typeof dbg & DebuggerLike
}

describe('debugger lease', () => {
  it('attaches for the first holder and detaches after the last one', () => {
    const dbg = fakeDebugger()
    acquireDebugger(dbg)
    acquireDebugger(dbg)
    expect(dbg.attach).toHaveBeenCalledTimes(1)
    expect(dbg.attach).toHaveBeenCalledWith('1.3')
    releaseDebugger(dbg)
    expect(dbg.detach).not.toHaveBeenCalled()
    releaseDebugger(dbg)
    expect(dbg.detach).toHaveBeenCalledTimes(1)
    releaseDebugger(dbg)
    expect(dbg.detach).toHaveBeenCalledTimes(1)
    expect(debuggerHolders(dbg)).toBe(0)
  })

  it('attaches again when the debugger was dropped from outside', () => {
    const dbg = fakeDebugger()
    acquireDebugger(dbg)
    dbg.dropExternally()
    acquireDebugger(dbg)
    expect(dbg.attach).toHaveBeenCalledTimes(2)
    expect(debuggerHolders(dbg)).toBe(2)
  })

  it('does not count a holder when attaching fails', () => {
    const dbg = fakeDebugger()
    dbg.attach.mockImplementation(() => {
      throw new Error('Another debugger is already attached')
    })
    expect(() => acquireDebugger(dbg)).toThrow(/Another debugger/)
    expect(debuggerHolders(dbg)).toBe(0)
  })

  it('releases after the work, even when it fails', async () => {
    const dbg = fakeDebugger()
    await expect(withDebugger(dbg, () => Promise.reject(new Error('boom')))).rejects.toThrow('boom')
    expect(dbg.detach).toHaveBeenCalledTimes(1)
    expect(await withDebugger(dbg, () => Promise.resolve(7))).toBe(7)
    expect(debuggerHolders(dbg)).toBe(0)
  })
})

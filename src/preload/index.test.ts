import { beforeAll, describe, expect, it, vi } from 'vitest'
import { API_CALLS, API_EVENTS } from '../shared/ipc-api'
import { IPC, IPC_EVENTS } from '../shared/ipc-contract'

const electron = vi.hoisted(() => ({
  contextBridge: { exposeInMainWorld: vi.fn() },
  ipcRenderer: { invoke: vi.fn(), on: vi.fn(), removeListener: vi.fn() },
}))
vi.mock('electron', () => electron)

type Fn = (...args: unknown[]) => unknown
let api: Record<string, Fn>

beforeAll(async () => {
  await import('./index')
  expect(electron.contextBridge.exposeInMainWorld).toHaveBeenCalledTimes(1)
  const [name, exposed] = electron.contextBridge.exposeInMainWorld.mock.calls[0]! as [
    string,
    Record<string, Fn>,
  ]
  expect(name).toBe('api')
  api = exposed
})

describe('window.api', () => {
  it('exposes the functions of the two tables and nothing else', () => {
    expect(Object.keys(api).sort()).toEqual(
      [...Object.keys(API_CALLS), ...Object.keys(API_EVENTS)].sort(),
    )
  })

  it('reaches every channel exactly once', () => {
    expect(Object.values(API_CALLS).sort()).toEqual(Object.values(IPC).sort())
    expect(Object.values(API_EVENTS).sort()).toEqual(Object.values(IPC_EVENTS).sort())
  })

  it('passes the arguments and returns what main answers', async () => {
    for (const [name, channel] of Object.entries(API_CALLS)) {
      electron.ipcRenderer.invoke.mockResolvedValueOnce(name)
      expect(await api[name]!(5, true)).toBe(name)
      expect(electron.ipcRenderer.invoke).toHaveBeenLastCalledWith(channel, 5, true)
    }
  })

  it('opens a download as not confirmed unless told', async () => {
    await api.openDownload!(5)
    expect(electron.ipcRenderer.invoke).toHaveBeenLastCalledWith(IPC.downloadsOpen, 5, false)
  })

  it('gives listeners the data without the Electron event, until they unsubscribe', () => {
    for (const [name, channel] of Object.entries(API_EVENTS)) {
      const listener = vi.fn()
      const off = api[name]!(listener) as () => void
      const [heard, wrapped] = electron.ipcRenderer.on.mock.lastCall! as [string, Fn]
      expect(heard).toBe(channel)
      wrapped({ sender: 'secret' }, 1, 2)
      expect(listener).toHaveBeenCalledExactlyOnceWith(1, 2)
      off()
      expect(electron.ipcRenderer.removeListener).toHaveBeenLastCalledWith(channel, wrapped)
    }
  })
})

// API an toàn cho giao diện. CHỈ CLAUDE sửa file này.
// Chỉ expose các hàm gọi kênh cố định (bảng ở shared/ipc-api.ts); không expose ipcRenderer hay bất cứ API
// Node nào, và không cho giao diện tự chọn tên kênh.
import { contextBridge, ipcRenderer } from 'electron'
import { API_CALLS, API_EVENTS } from '../shared/ipc-api'
import { IPC, type AppApi } from '../shared/ipc-contract'

const call =
  (channel: string) =>
  (...args: unknown[]): Promise<unknown> =>
    ipcRenderer.invoke(channel, ...args)

const subscribe =
  (channel: string) =>
  (listener: (...data: unknown[]) => void): (() => void) => {
    // Không đưa event của Electron cho giao diện, chỉ đưa dữ liệu.
    const wrapped = (_event: unknown, ...data: unknown[]): void => listener(...data)
    ipcRenderer.on(channel, wrapped)
    return () => {
      ipcRenderer.removeListener(channel, wrapped)
    }
  }

const each = <T>(table: Record<string, string>, make: (channel: string) => T): Record<string, T> =>
  Object.fromEntries(Object.entries(table).map(([name, channel]) => [name, make(channel)]))

const api = {
  ...each(API_CALLS, call),
  ...each(API_EVENTS, subscribe),
  // Chưa nói rõ thì coi như người dùng chưa xác nhận mở file chạy được.
  openDownload: (id: number, confirmed?: boolean) =>
    ipcRenderer.invoke(IPC.downloadsOpen, id, confirmed ?? false),
} as unknown as AppApi

contextBridge.exposeInMainWorld('api', api)

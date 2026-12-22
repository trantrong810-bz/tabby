import { createContext, useContext, useEffect } from 'react'

export interface SettingsDirtyApi {
  /** Mục đang xem báo có thay đổi chưa lưu hay không. */
  report: (dirty: boolean) => void
  /** Chạy một việc làm mất thay đổi (đổi mục, đổi tab con, đóng): còn dở thì hỏi trước. */
  guard: (action: () => void) => void
}

/** Ngoài hộp Cài đặt (test render riêng một mục): không hỏi gì. */
export const SettingsDirtyContext = createContext<SettingsDirtyApi>({
  report: () => undefined,
  guard: (action) => action(),
})

/** Báo hộp Cài đặt rằng mục này đang có thay đổi chưa lưu (sửa giao diện đợt 4, mục 9A). */
export function useSettingsDirty(dirty: boolean): void {
  const { report } = useContext(SettingsDirtyContext)
  useEffect(() => {
    report(dirty)
    return () => report(false)
  }, [dirty, report])
}

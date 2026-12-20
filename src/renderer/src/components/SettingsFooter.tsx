import { createContext, useContext, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** Ô footer của hộp Cài đặt (do SettingsScreen cấp). `null` khi chưa gắn hoặc render ngoài Cài đặt. */
export const SettingsFooterContext = createContext<HTMLElement | null>(null)

/**
 * Đưa nút lưu của một mục Cài đặt xuống footer cố định dưới phần nội dung cuộn.
 * Nút nằm ngoài `<form>` nên phải có thuộc tính `form="<id form>"` để vẫn gửi form.
 * Ngoài Cài đặt (ví dụ test render riêng một mục) thì vẽ tại chỗ.
 */
export function SettingsFooter({ children }: { children: ReactNode }) {
  const target = useContext(SettingsFooterContext)
  return target ? createPortal(children, target) : <>{children}</>
}

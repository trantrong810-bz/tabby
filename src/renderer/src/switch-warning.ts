/** Khóa lưu trên máy: `'off'` là không hỏi, còn lại (hoặc chưa có) là hỏi. */
const SWITCH_WARNING_KEY = 'tabby.switchWarning'

/** Có hỏi trước khi đổi tài khoản làm đóng tab phụ không. Lưu trên máy, mặc định có. */
export function loadSwitchWarning(storage: Storage): boolean {
  try {
    return storage.getItem(SWITCH_WARNING_KEY) !== 'off'
  } catch {
    // Không đọc được thì cứ hỏi cho an toàn.
    return true
  }
}

export function saveSwitchWarning(storage: Storage, ask: boolean): void {
  try {
    storage.setItem(SWITCH_WARNING_KEY, ask ? 'on' : 'off')
  } catch {
    // Không ghi được thì bỏ qua, lần sau vẫn hỏi.
  }
}

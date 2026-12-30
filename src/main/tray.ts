// Khay hệ thống và chạy nền (docs/plans/khay-he-thong.md): menu, thông báo, X là ẩn hay thoát.
// Không phụ thuộc Electron để test được; tray-setup.ts nối Tray, Notification, app.setLoginItemSettings.
import type { AppBehavior, AppBehaviorPatch, StartupChoice } from '../shared/types'

type Lang = 'vi' | 'en'

export interface TrayState {
  /** Đang dùng mã PIN và app đang mở khóa. */
  canLock: boolean
  /** Bản mới đã tải xong, chờ khởi động lại; null nếu không có. */
  updateVersion: string | null
}

export type TrayAction = 'open' | 'lock' | 'update' | 'quit'
export type TrayMenuItem = { action: TrayAction; label: string } | 'separator'

export function trayMenu(state: TrayState, lang: Lang): TrayMenuItem[] {
  const t = (vi: string, en: string): string => (lang === 'vi' ? vi : en)
  const items: TrayMenuItem[] = [{ action: 'open', label: t('Mở Tabby', 'Open Tabby') }]
  if (state.canLock) {
    items.push({ action: 'lock', label: t('Khóa', 'Lock') })
  }
  items.push('separator')
  if (state.updateVersion !== null) {
    items.push({
      action: 'update',
      label: t(
        `Khởi động lại để cập nhật ${state.updateVersion}`,
        `Restart to update to ${state.updateVersion}`,
      ),
    })
  }
  items.push({ action: 'quit', label: t('Thoát', 'Quit') })
  return items
}

/** `hidden`: cửa sổ vừa thu xuống khay lần đầu. `pin`: Windows vừa tự mở app, đang chờ mã PIN. */
export type TrayNotice = 'hidden' | 'pin'

export function trayNotice(kind: TrayNotice, lang: Lang): { title: string; body: string } {
  if (kind === 'hidden') {
    return lang === 'vi'
      ? {
          title: 'Tabby vẫn đang chạy ở khay hệ thống',
          body: 'Các tài khoản vẫn nhận tin nhắn. Muốn thoát hẳn, bấm chuột phải vào icon Tabby ở khay rồi chọn Thoát.',
        }
      : {
          title: 'Tabby is still running in the system tray',
          body: 'Your accounts keep receiving messages. To quit, right-click the Tabby icon in the tray and choose Quit.',
        }
  }
  return lang === 'vi'
    ? {
        title: 'Tabby đang chờ mã PIN',
        body: 'Bấm để nhập mã PIN. Các tài khoản chỉ chạy sau khi mở khóa.',
      }
    : {
        title: 'Tabby is waiting for your PIN',
        body: 'Click to enter it. Accounts only run after you unlock.',
      }
}

export interface BackgroundDeps {
  read(key: string): string | null
  write(key: string, value: string): void
  notify(kind: TrayNotice): void
  /** Tự chạy cùng Windows; `get` trả null khi không dùng được (bản chạy từ mã nguồn). */
  loginItem: { get(): boolean | null; set(enabled: boolean): void }
  /** Mở app thì hiện gì (main/startup.ts). */
  startup: { choice(): StartupChoice; setChoice(patch: Partial<StartupChoice>): void }
}

export class BackgroundMode {
  private quitAllowed = false

  constructor(private readonly deps: BackgroundDeps) {}

  behavior(): AppBehavior {
    return {
      closeToTray: this.deps.read('tray.closeToTray') !== '0',
      startWithWindows: this.deps.loginItem.get(),
      ...this.deps.startup.choice(),
    }
  }

  set(patch: AppBehaviorPatch): AppBehavior {
    if (patch.closeToTray !== undefined) {
      this.deps.write('tray.closeToTray', patch.closeToTray ? '1' : '0')
    }
    if (typeof patch.startWithWindows === 'boolean' && this.deps.loginItem.get() !== null) {
      this.deps.loginItem.set(patch.startWithWindows)
    }
    this.deps.startup.setChoice(patch)
    return this.behavior()
  }

  allowQuit(): void {
    this.quitAllowed = true
  }

  keepOnClose(): boolean {
    if (this.quitAllowed || !this.behavior().closeToTray) {
      return false
    }
    if (this.deps.read('tray.noticeShown') !== '1') {
      this.deps.write('tray.noticeShown', '1')
      this.deps.notify('hidden')
    }
    return true
  }
}

// Cấu hình cửa sổ và trang web. CHỈ CLAUDE sửa file này.
import type { BrowserWindowConstructorOptions, WebPreferences } from 'electron'

export function createMainWindowOptions(preloadPath: string): BrowserWindowConstructorOptions {
  return {
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'Tabby',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webviewTag: false,
    },
  }
}

/**
 * Lớp khóa tạm (trang giao diện của app ở chế độ `#lock`, đặt trên cùng cửa sổ): cùng preload và
 * cùng các khóa an toàn như cửa sổ chính.
 */
export function createLockOverlayWebPreferences(preloadPath: string): WebPreferences {
  return { ...createMainWindowOptions(preloadPath).webPreferences, spellcheck: false }
}

/** Dòng báo và bảng nổi của AI: như lớp khóa, nhưng không giành con trỏ khi vừa tải. */
export function createAiOverlayWebPreferences(preloadPath: string): WebPreferences {
  return { ...createLockOverlayWebPreferences(preloadPath), focusOnNavigation: false }
}

/**
 * Trang web của tài khoản: partition riêng, không preload, không Node, sandbox.
 * Dùng cho cả tab lẫn popup (popup phải cùng partition với tab mở nó).
 */
export function createTabWebPreferences(partition: string): WebPreferences {
  return {
    partition,
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInSubFrames: false,
    webviewTag: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    spellcheck: false,
  }
}

/** Cửa sổ popup (ví dụ "Đăng nhập bằng Google") mở từ một tab: cùng partition với tab đó. */
export function createPopupWindowOptions(partition: string): BrowserWindowConstructorOptions {
  return {
    width: 520,
    height: 700,
    autoHideMenuBar: true,
    webPreferences: createTabWebPreferences(partition),
  }
}

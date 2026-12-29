// Dùng chung cho các e2e (GĐ 2): đường dẫn Electron theo hệ điều hành và bước qua màn khóa.
import { join } from 'node:path'

/** Mã PIN dùng trong e2e (thư mục dữ liệu tạm, không phải dữ liệu thật). */
export const E2E_PIN = '246813'

export function electronPath(repo) {
  return join(
    repo,
    process.platform === 'win32'
      ? 'node_modules/electron/dist/electron.exe'
      : 'node_modules/electron/dist/electron',
  )
}

/** Gõ mã PIN vào hộp thoại PIN dùng chung (6 ô số) đang hiện trong `scope`. */
export async function typePin(page, pin, scope = page.locator('.lock-form')) {
  const first = scope.locator('.pin-box').first()
  await first.click()
  await page.keyboard.type(pin)
}

/**
 * Lần đầu thì đặt mã PIN (nhập 2 lần), sau đó nhập PIN để mở khóa; chờ tới khi thấy thanh bên.
 * Không dùng mã PIN (mặc định khi cài mới từ 2026-12-21): app mở thẳng, không có gì để nhập.
 */
export async function passVault(page, pin = E2E_PIN) {
  const form = page.locator('.lock-form')
  await Promise.race([form.waitFor(), page.waitForSelector('.sidebar-content')])
  if (!(await form.isVisible())) return
  const title = await form.locator('h1').innerText()
  const setup = /Đặt mã PIN|Set a PIN/.test(title)
  await typePin(page, pin)
  // Đặt PIN: bấm "Tiếp tục"/"Mở ứng dụng". Mở khóa: đủ 6 số là tự mở, không có nút.
  if (setup) {
    await form.locator('button[type="submit"]').click()
    await typePin(page, pin)
    await form.locator('button[type="submit"]').click()
  }
  await page.waitForSelector('.sidebar-content')
}

/** Chromium trên Linux chạy bằng root (máy chủ thử) cần --no-sandbox; Windows không cần gì thêm. */
export const SANDBOX_ARGS =
  process.platform === 'linux' && process.getuid?.() === 0 ? ['--no-sandbox'] : []

/** Trang lớp khóa tạm (`#lock`, main đặt trên cùng cửa sổ khi khóa tạm). */
export async function lockOverlayPage(app) {
  for (let i = 0; i < 100; i++) {
    const found = app
      .context()
      .pages()
      .find((p) => p.url().endsWith('#lock'))
    if (found) {
      await found.locator('.lock-form').waitFor()
      return found
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('lock overlay not found')
}

/** Chờ tới khi app mở khóa (hỏi trạng thái qua trang chính). */
export async function waitUnlocked(page) {
  await page.waitForFunction(
    // eslint-disable-next-line no-undef
    async () => (await window.api.getVaultStatus()).state === 'unlocked',
  )
}

/** Lớp khóa nằm trên cùng cửa sổ, trang web của tab vẫn hiện bên dưới. */
export function overlayOnTop(app) {
  return app.evaluate(({ BrowserWindow }) => {
    const views = BrowserWindow.getAllWindows()[0].contentView.children
    const top = views[views.length - 1]
    const tabs = views.slice(0, -1)
    return (
      top?.webContents?.getURL().endsWith('#lock') === true &&
      tabs.some((v) => v.getVisible() && v.getBounds().width > 0)
    )
  })
}

/** Cửa sổ app. `firstWindow()` có khi trả về lớp nổi của AI hoặc lớp khóa. */
export async function mainWindow(app) {
  await app.firstWindow()
  for (let i = 0; i < 80; i++) {
    const found = app.windows().find((w) => /index\.html$/.test(w.url()))
    if (found) return found
    await new Promise((r) => setTimeout(r, 100))
  }
  throw new Error('main window not found')
}

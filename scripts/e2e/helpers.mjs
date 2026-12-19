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

/** Lần đầu thì đặt mã PIN (nhập 2 lần), sau đó nhập PIN để mở khóa; chờ tới khi thấy thanh bên. */
export async function passVault(page, pin = E2E_PIN) {
  const form = page.locator('.lock-form')
  await form.waitFor()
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

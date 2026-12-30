// Áp theme cho trang giao diện (cửa sổ chính, lớp khóa, dấu hiệu AI): `data-theme` ở <html>, màu của
// từng theme nằm trong styles/tokens.css (docs/plans/theme.md).
import { DEFAULT_THEME, type Theme } from '../../shared/theme'

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
}

/** Gọi trước khi vẽ lần đầu: áp theme đã lưu rồi theo dõi thay đổi. Không bao giờ reject. */
export function startTheme(): Promise<void> {
  return new Promise<void>((resolve) => {
    let fromEvent = false
    let resolved = false

    const finish = (): void => {
      if (resolved) return
      resolved = true
      resolve()
    }

    window.api.onThemeChanged((state) => {
      fromEvent = true
      applyTheme(state.theme)
      finish()
    })

    void window.api
      .getTheme()
      .then((state) => {
        if (fromEvent) return
        applyTheme(state.theme)
        finish()
      })
      .catch(() => {
        if (fromEvent) return
        applyTheme(DEFAULT_THEME)
        finish()
      })
  })
}

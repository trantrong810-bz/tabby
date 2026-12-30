// Theme của giao diện (docs/plans/theme.md). CHỈ CLAUDE sửa file này.

/** Lựa chọn ở Cài đặt › Chung, theo thứ tự hiện. */
export const THEME_CHOICES = ['modern', 'light', 'dark', 'system'] as const
export type ThemeChoice = (typeof THEME_CHOICES)[number]

/** Theme đang hiện, cũng là giá trị `data-theme` trong styles/tokens.css. */
export type Theme = 'modern' | 'light' | 'dark'

export interface ThemeState {
  choice: ThemeChoice
  theme: Theme
}

/** Chủ dự án chọn 2A (2026-12-24): cập nhật xong dùng Hiện đại. */
export const DEFAULT_THEME_CHOICE: ThemeChoice = 'modern'
export const DEFAULT_THEME: Theme = 'modern'

export function isThemeChoice(v: unknown): v is ThemeChoice {
  return THEME_CHOICES.some((choice) => choice === v)
}

export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'system') return systemDark ? 'dark' : 'light'
  return choice
}

/** Sáng hay tối báo cho trang web và hộp thoại Windows. Hiện đại để theo Windows như trước nay. */
export function themeSource(choice: ThemeChoice): 'light' | 'dark' | 'system' {
  return choice === 'light' || choice === 'dark' ? choice : 'system'
}

/** Màu ba nút cửa sổ và nền cửa sổ lúc chưa vẽ xong: main không đọc được CSS. */
export const WINDOW_COLORS: Record<Theme, { background: string; symbol: string }> = {
  modern: { background: '#132645', symbol: '#ffffff' },
  light: { background: '#f3f5f8', symbol: '#15181e' },
  dark: { background: '#0c0e12', symbol: '#f1f3f6' },
}

/** Bo góc của trang web trong khung app (trùng `--page-radius` trong styles/tokens.css). */
export const PAGE_RADIUS = 14
/** Cao của vùng nút cửa sổ, bằng dải tab trang. */
export const TITLE_BAR_HEIGHT = 38

// Theme của app: nhớ lựa chọn, đặt sáng/tối cho Electron, báo cho các trang giao diện
// (docs/plans/theme.md). Không phụ thuộc Electron để test được; theme-setup.ts nối `nativeTheme`.
import {
  DEFAULT_THEME,
  DEFAULT_THEME_CHOICE,
  isThemeChoice,
  resolveTheme,
  themeSource,
  type Theme,
  type ThemeChoice,
  type ThemeState,
} from '../shared/theme'

export interface ThemeDeps {
  read(): string | null
  write(choice: ThemeChoice): void
  /** Windows đang để tối (nativeTheme.shouldUseDarkColors). */
  systemDark(): boolean
  setSource(source: 'light' | 'dark' | 'system'): void
  /** Theme vừa đổi: báo mọi trang giao diện, đổi màu nút cửa sổ. */
  publish(state: ThemeState): void
}

export class ThemeController {
  private choice: ThemeChoice = DEFAULT_THEME_CHOICE
  private theme: Theme = DEFAULT_THEME

  constructor(private readonly deps: ThemeDeps) {
    const saved = deps.read()
    this.choice = isThemeChoice(saved) ? saved : DEFAULT_THEME_CHOICE
  }

  /** Áp lựa chọn đã lưu lúc mở app. */
  start(): void {
    this.apply()
  }

  state(): ThemeState {
    return { choice: this.choice, theme: this.theme }
  }

  set(choice: ThemeChoice): ThemeState {
    this.deps.write(choice)
    this.choice = choice
    this.apply()
    return this.state()
  }

  /** Windows vừa đổi sáng/tối. */
  systemChanged(): void {
    if (this.choice !== 'system') return
    const next = resolveTheme('system', this.deps.systemDark())
    if (next === this.theme) return
    this.theme = next
    this.deps.publish(this.state())
  }

  private apply(): void {
    this.deps.setSource(themeSource(this.choice))
    this.theme = resolveTheme(this.choice, this.deps.systemDark())
    this.deps.publish(this.state())
  }
}

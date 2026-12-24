/**
 * Màu viền quanh trang AI đang dùng: main vẽ bằng `View` nên không đọc được CSS. Phải trùng token
 * `--color-ai` và `--color-border-strong` trong styles.css (scripts/checks/ai-colors.test.ts kiểm).
 */
export const AI_BORDER_COLORS = { control: '#e08a00', view: '#8c959f' } as const

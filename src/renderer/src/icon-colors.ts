// Màu nền ô icon của loại tài khoản (chủ dự án, 2026-12-21): nét icon luôn trắng ngà
// (`--color-icon-ink`), nên mọi màu có sẵn đều đủ đậm (tương phản ≥ 4.5:1 với nét).

export interface IconBgOption {
  /** Khóa i18n `typeIcon.colors.<key>`. */
  key: string
  value: string
}

export const ICON_BG_COLORS: IconBgOption[] = [
  { key: 'gray', value: '#57606a' },
  { key: 'red', value: '#cf222e' },
  { key: 'orange', value: '#bc4c00' },
  { key: 'amber', value: '#9a6700' },
  { key: 'green', value: '#1a7f37' },
  { key: 'teal', value: '#2f6f69' },
  { key: 'blue', value: '#0969da' },
  { key: 'purple', value: '#8250df' },
  { key: 'pink', value: '#bf3989' },
]

function channel(v: number): number {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/** Độ tương phản của màu nền `#rrggbb` với nét trắng ngà (#f6f8fa). */
export function inkContrast(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16)
  const lum = (r: number, g: number, b: number): number =>
    0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
  const bg = lum((n >> 16) & 255, (n >> 8) & 255, n & 255)
  const ink = lum(0xf6, 0xf8, 0xfa)
  return (ink + 0.05) / (bg + 0.05)
}

/** Màu tự chọn quá sáng thì nét trắng khó nhìn (dưới 3:1, mức tối thiểu cho icon). */
export function isTooLightForInk(hex: string): boolean {
  return inkContrast(hex) < 3
}

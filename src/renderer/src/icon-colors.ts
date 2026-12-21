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

/** Tương phản tối thiểu giữa nền và nét, bằng mức của 9 màu có sẵn. */
export const MIN_INK_CONTRAST = 4.5

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

/**
 * Màu tự chọn sáng quá thì làm đậm dần (giữ sắc màu, chỉ giảm độ sáng) tới khi nét trắng ngà
 * đạt MIN_INK_CONTRAST (chủ dự án chọn A, 2026-12-21). Màu đã đủ đậm thì giữ nguyên.
 */
export function darkenForInk(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return hex
  const color = hex.toLowerCase()
  if (inkContrast(color) >= MIN_INK_CONTRAST) return color
  const n = Number.parseInt(color.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  for (let k = 0.98; k > 0; k -= 0.02) {
    const next = toHex(r * k, g * k, b * k)
    if (inkContrast(next) >= MIN_INK_CONTRAST) return next
  }
  return '#000000'
}

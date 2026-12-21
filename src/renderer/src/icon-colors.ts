// Màu ô icon của loại tài khoản, học theo avatar chữ của Microsoft Teams (Fluent UI, kiểu
// "colorful"): nền là sắc nhạt của màu, nét là sắc đậm cùng màu (nền sáng); trong vùng tối
// (thanh bên) đảo lại: nền sắc đậm, nét sắc nhạt (chủ dự án, 2026-12-21).

export interface IconBgOption {
  /** Khóa i18n `typeIcon.colors.<key>`. */
  key: string
  value: string
}

/** Màu gốc theo bảng màu Fluent (red, darkOrange, marigold, green, teal, blue, purple, magenta, gray). */
export const ICON_BG_COLORS: IconBgOption[] = [
  { key: 'red', value: '#d13438' },
  { key: 'orange', value: '#da3b01' },
  { key: 'amber', value: '#eaa300' },
  { key: 'green', value: '#107c10' },
  { key: 'teal', value: '#038387' },
  { key: 'blue', value: '#0078d4' },
  { key: 'purple', value: '#5c2e91' },
  { key: 'pink', value: '#bf0077' },
  { key: 'gray', value: '#7a7574' },
]

export interface TileTones {
  /** Vùng sáng: nền sắc nhạt, nét sắc đậm. */
  lightBg: string
  lightFg: string
  /** Vùng tối (thanh bên): nền sắc đậm, nét sắc nhạt. */
  darkBg: string
  darkFg: string
}

/** Tương phản tối thiểu giữa nền và nét của ô icon. */
export const MIN_TILE_CONTRAST = 4.5

type Rgb = [number, number, number]

function parse(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

/** Pha với trắng (tint, t = phần trắng). */
function tint(c: Rgb, t: number): Rgb {
  return c.map((v) => v + (255 - v) * t) as Rgb
}

/** Pha với đen (shade, k = phần màu còn lại). */
function shade(c: Rgb, k: number): Rgb {
  return c.map((v) => v * k) as Rgb
}

function luminance([r, g, b]: Rgb): number {
  const ch = (v: number): number => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
}

export function contrast(a: string, b: string): number {
  const [la, lb] = [luminance(parse(a)), luminance(parse(b))]
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/**
 * Bốn sắc của một màu gốc `#rrggbb`, như Fluent: nền sáng ≈ tint40, nét ≈ shade30; vùng tối đảo
 * lại. Nét được đẩy đậm/nhạt thêm tới khi đạt MIN_TILE_CONTRAST với nền, nên màu gốc nào cũng
 * đọc rõ.
 */
export function tileTones(hex: string): TileTones {
  const base = parse(/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#7a7574')
  const lightBg = toHex(tint(base, 0.7))
  const darkBg = toHex(shade(base, 0.45))
  let k = 0.5
  let lightFg = toHex(shade(base, k))
  while (contrast(lightFg, lightBg) < MIN_TILE_CONTRAST && k > 0) {
    k -= 0.05
    lightFg = toHex(shade(base, Math.max(k, 0)))
  }
  let t = 0.6
  let darkFg = toHex(tint(base, t))
  while (contrast(darkFg, darkBg) < MIN_TILE_CONTRAST && t < 1) {
    t += 0.05
    darkFg = toHex(tint(base, Math.min(t, 1)))
  }
  return { lightBg, lightFg, darkBg, darkFg }
}

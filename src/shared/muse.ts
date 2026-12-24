// Nhận ra tài khoản Muse của Meta (muse.ai). CHỈ CLAUDE sửa file này.

export const MUSE_HOME = 'https://muse.ai/'

/** Trang chủ của loại là muse.ai (kể cả tên miền con): có cột hạn mức, video, tác vụ. */
export function isMuseUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return host === 'muse.ai' || host.endsWith('.muse.ai')
  } catch {
    return false
  }
}

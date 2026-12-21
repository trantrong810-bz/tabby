// Màn chào giới thiệu Tabby: chỉ hiện trong lần mở app đầu tiên (chủ dự án, 2026-12-21).

/** Khóa localStorage: đã hiện màn chào rồi. */
export const INTRO_SEEN_KEY = 'tabby.introSeen'

/**
 * true nếu đây là lần mở app đầu tiên (chưa hiện màn chào), rồi ghi nhớ ngay để lần mở sau
 * không hiện nữa. Gọi một lần khi dựng app, giữ kết quả trong lần chạy này.
 */
export function takeFirstLaunch(storage: Storage): boolean {
  try {
    if (storage.getItem(INTRO_SEEN_KEY) !== null) return false
    storage.setItem(INTRO_SEEN_KEY, '1')
    return true
  } catch {
    return false
  }
}

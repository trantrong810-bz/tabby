// Tên và mã các trang của tiện ích Tải video. CHỈ CLAUDE sửa file này.

/** Hai dòng icon ở đầu hộp "Trang hỗ trợ", đúng thứ tự (chủ dự án duyệt 2027-01-02). */
export const POPULAR_SITES = [
  { id: 'youtube', name: 'YouTube' },
  { id: 'facebook', name: 'Facebook' },
  { id: 'tiktok', name: 'TikTok' },
  { id: 'douyin', name: 'Douyin' },
  { id: 'instagram', name: 'Instagram' },
  { id: 'twitter', name: 'X (Twitter)' },
  { id: 'bilibili', name: 'Bilibili' },
  { id: 'xiaohongshu', name: 'Xiaohongshu' },
  { id: 'vimeo', name: 'Vimeo' },
  { id: 'dailymotion', name: 'Dailymotion' },
  { id: 'twitch', name: 'Twitch' },
  { id: 'reddit', name: 'Reddit' },
] as const

const NAMES: ReadonlyMap<string, string> = new Map([
  ...POPULAR_SITES.map(({ id, name }) => [id, name] as const),
  ['fptplay', 'FPT Play'],
  ['zingmp3', 'Zing MP3'],
])
const IDS = new Map([...NAMES].map(([id, name]) => [name, id]))

const plain = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Tên đẹp của một bộ đọc; bộ đọc con của trang nổi tiếng (`FacebookReel`) mang tên trang đó. */
export function siteDisplayName(reader: string): string {
  const id = plain(reader)
  const popular = POPULAR_SITES.find((site) => id.startsWith(site.id))
  return popular?.name ?? NAMES.get(id) ?? reader
}

/** Mã để tìm icon, từ tên hiện trên màn: "X (Twitter)" → "twitter". */
export const siteId = (name: string): string => IDS.get(name) ?? plain(name)

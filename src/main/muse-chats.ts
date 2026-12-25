// Hiểu và đếm tin nhắn trong khung chat Muse: video, yêu cầu tạo video. Hàm thuần, không giữ chữ của tin.

/** ask: xin tạo video; say: tin khác của người dùng; các loại sau là tin của Muse. */
export type MuseMessageKind = 'ask' | 'say' | 'video' | 'question' | 'refusal' | 'reply'

/**
 * Một tin đã hiểu. KHÔNG chứa chữ của tin. `videos`: số video trong tin (0 nếu không phải 'video').
 * `seconds`: tổng độ dài (giây) các video trong tin; không có = chưa biết.
 */
export interface MuseMessage {
  id: string
  kind: MuseMessageKind
  videos: number
  seconds?: number
}

export interface ChatCount {
  videos: number
  requests: number
  withVideo: number
  seconds: number
  withoutLength: number
}

const VERBS =
  /(?<![\p{L}\p{N}])(?:tạo|làm|dựng|render|xuất|vẽ|quay|ghép|gửi|thêm|make|create|generate|produce|animate|send)(?![\p{L}\p{N}])/gu
const LEADING_TARGET = /^(?:video|clip)(?![\p{L}\p{N}])/u
const TARGET_WORDS = ['video', 'clip', 'phim']
const REFUSAL_WORDS =
  /(?<![\p{L}\p{N}])(?:failed|fails|failure|blocked|unavailable|unable|refused|declined|rejected|cannot|can['’]t|couldn['’]t)(?![\p{L}\p{N}])/u
const REFUSAL_PHRASES =
  /(?<![\p{L}\p{N}])(?:could not|not available|limit reached)(?![\p{L}\p{N}])/u
const REACHED_LIMIT =
  /(?<![\p{L}\p{N}])reached your .{0,40}?(?<![\p{L}\p{N}])limit(?![\p{L}\p{N}])/u
const REFUSAL_VI = [
  'thất bại',
  'không tạo được',
  'chưa tạo được',
  'không thể tạo',
  'chưa thể tạo',
  'chưa khả dụng',
  'không khả dụng',
  'bị chặn',
  'hết hạn mức',
]

function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(/\s+/gu, ' ').trim()
}

function isRefusal(head: string): boolean {
  if (REFUSAL_WORDS.test(head)) return true
  if (REFUSAL_PHRASES.test(head)) return true
  if (REACHED_LIMIT.test(head)) return true
  return REFUSAL_VI.some((phrase) => head.includes(phrase))
}

function classifyUser(s: string): MuseMessageKind {
  for (const match of s.matchAll(VERBS)) {
    const start = match.index ?? 0
    const end = start + match[0].length
    const rest = s.slice(end)
    if (
      match[0] === 'làm' &&
      (/^ sao(?![\p{L}\p{N}])/u.test(rest) || /^ thế nào(?![\p{L}\p{N}])/u.test(rest))
    ) {
      continue
    }
    const window = s.slice(end, end + 80)
    if (TARGET_WORDS.some((word) => window.includes(word))) return 'ask'
  }
  if (!s.includes('?') && LEADING_TARGET.test(s)) return 'ask'
  return 'say'
}

export function classifyMessage(
  role: 'user' | 'muse',
  text: string,
  videos: number,
): MuseMessageKind {
  const s = normalize(text)
  if (role === 'user') return classifyUser(s)
  if (videos > 0) return 'video'
  if (isRefusal(s.slice(0, 600))) return 'refusal'
  if (s.includes('?') || s.includes('[[hatch_widget')) return 'question'
  return 'reply'
}

export function countChat(messages: readonly MuseMessage[]): ChatCount {
  const count: ChatCount = {
    videos: 0,
    requests: 0,
    withVideo: 0,
    seconds: 0,
    withoutLength: 0,
  }
  let current: 'none' | 'open' | 'refused' | 'done' = 'none'
  let asked = false
  let said = false

  for (const message of messages) {
    switch (message.kind) {
      case 'ask':
        if (!(current === 'open' && asked)) {
          count.requests += 1
          current = 'open'
        }
        asked = false
        said = false
        break
      case 'say':
        if (current === 'open' || current === 'refused') {
          current = 'open'
        } else {
          said = true
        }
        asked = false
        break
      case 'question':
        if (current === 'open') asked = true
        break
      case 'refusal':
        if (current === 'open') current = 'refused'
        asked = false
        break
      case 'reply':
        break
      case 'video':
        count.videos += message.videos
        if (message.seconds === undefined) {
          count.withoutLength += message.videos
        } else {
          count.seconds += message.seconds
        }
        if (current === 'open') {
          count.withVideo += 1
          current = 'done'
        } else if (said) {
          count.requests += 1
          count.withVideo += 1
          current = 'done'
          said = false
        }
        break
    }
  }

  return count
}

export function mergeChat(
  stored: readonly MuseMessage[],
  read: readonly MuseMessage[],
): MuseMessage[] {
  const first = read[0]
  if (first === undefined) return [...stored]

  const at = stored.findIndex((message) => message.id === first.id)
  const merged = at === -1 ? [...read] : [...stored.slice(0, at), ...read]

  const out: MuseMessage[] = []
  const positions = new Map<string, number>()
  for (const message of merged) {
    const position = positions.get(message.id)
    if (position === undefined) {
      positions.set(message.id, out.length)
      out.push(message)
    } else {
      out[position] = message
    }
  }
  return out
}

/** Mốc giờ của hôm nay: chỉ có giờ (`5:18 PM`, `17:18`), hoặc `Today` / `Today, 5:18 PM`. */
export function isTodayMark(text: string): boolean {
  const s = normalize(text)
  if (/^\d{1,2}:\d{2}(?: ?[ap]\.?m\.?)?$/u.test(s)) return true
  return /^today(?:,? ?\d{1,2}:\d{2}(?: ?[ap]\.?m\.?)?)?$/u.test(s)
}

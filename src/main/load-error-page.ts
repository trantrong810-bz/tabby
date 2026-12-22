// Trang hiện trong tab khi trang web không tải được (mất mạng, sai địa chỉ, máy chủ không trả lời...).
// Trước đây tab để trắng, không biết vì sao và không có cách thử lại (sửa giao diện đợt 4, mục 3).
import { errorPage } from './proxy-error-page'

type Lang = 'vi' | 'en'
type Reason = 'offline' | 'dns' | 'refused' | 'certificate' | 'other'

/** ERR_ABORTED: người dùng bấm sang trang khác, hoặc link thành file tải về. Không phải lỗi. */
const ERR_ABORTED = -3

function reasonOf(code: number): Reason {
  if (code === -106 || code === -21) return 'offline' // INTERNET_DISCONNECTED, NETWORK_CHANGED
  if (code === -105 || code === -137 || code === -300) return 'dns' // NAME_NOT_RESOLVED, INVALID_URL
  if ([-7, -100, -101, -102, -104, -109, -118, -324].includes(code)) return 'refused'
  if (code <= -200 && code > -300) return 'certificate'
  return 'other'
}

const TEXT = {
  vi: {
    title: 'Không tải được trang',
    reason: {
      offline: 'Máy đang mất mạng. Kiểm tra Wi-Fi hoặc dây mạng, rồi bấm Thử lại.',
      dns: 'Không tìm thấy địa chỉ này. Kiểm tra lại địa chỉ có gõ sai không, hoặc mạng có đang chạy không.',
      refused: 'Máy chủ của trang không trả lời. Chờ một lát rồi bấm Thử lại.',
      certificate: 'Chứng chỉ bảo mật của trang không hợp lệ nên Tabby không mở để giữ an toàn.',
      other: 'Có lỗi khi tải trang. Chờ một lát rồi bấm Thử lại.',
    },
    code: (code: number) => `Mã lỗi: ${code}`,
    retry: 'Thử lại',
    url: 'Trang chưa tải:',
  },
  en: {
    title: 'This page did not load',
    reason: {
      offline: 'This PC is offline. Check the Wi-Fi or network cable, then click Try again.',
      dns: 'This address was not found. Check the address for typos, or check your connection.',
      refused: 'The site’s server did not answer. Wait a moment, then click Try again.',
      certificate: 'The site’s security certificate is not valid, so Tabby did not open it.',
      other: 'Something went wrong while loading. Wait a moment, then click Try again.',
    },
    code: (code: number) => `Error code: ${code}`,
    retry: 'Try again',
    url: 'Page not loaded:',
  },
} as const

/** Trang thay thế, hoặc null nếu không phải lỗi cần báo (bị hủy, không phải trang web). */
export function loadErrorPage(url: string, code: number, lang: Lang): string | null {
  if (code === ERR_ABORTED || code >= 0 || !/^https?:\/\//i.test(url)) return null
  const t = TEXT[lang]
  return errorPage(url, {
    lang,
    title: t.title,
    paragraphs: [t.reason[reasonOf(code)], t.code(code)],
    retry: t.retry,
    urlLabel: t.url,
  })
}

// Chữ của thông báo Windows về video và bộ công cụ. Hàm thuần.
import type { VideoErrorCode } from '../shared/videos'
import type { ToastText } from './alert-toast'
import type { VideoReport } from './videos'

type Lang = 'vi' | 'en'

const REASONS: Record<VideoErrorCode, { vi: string; en: string }> = {
  badLink: { vi: 'Link không dùng được.', en: 'The link cannot be used.' },
  unsupported: { vi: 'Không tìm thấy video ở link này.', en: 'No video was found at this link.' },
  drm: { vi: 'Video có khóa bản quyền (DRM).', en: 'The video is copy-protected (DRM).' },
  login: { vi: 'Video cần đăng nhập mới xem được.', en: 'The video needs you to sign in.' },
  cookieExpired: { vi: 'Cookie đã hết hạn.', en: 'The cookies have expired.' },
  cookieMissing: { vi: 'Cookie của trang đã bị xóa.', en: 'The cookies were removed.' },
  bot: {
    vi: 'Trang yêu cầu xác minh không phải robot.',
    en: 'The site asked to confirm you are not a robot.',
  },
  limited: {
    vi: 'Trang đang giới hạn lượt tải, thử lại sau.',
    en: 'The site is limiting downloads. Try again later.',
  },
  broken: { vi: 'File trang trả về bị hỏng.', en: 'The site sent a broken file.' },
  removed: { vi: 'Video đã bị xóa hoặc để riêng tư.', en: 'The video was removed or is private.' },
  region: {
    vi: 'Video không xem được ở nước hoặc mạng này.',
    en: 'The video is not available here.',
  },
  live: { vi: 'Video đang phát trực tiếp.', en: 'The video is live.' },
  network: { vi: 'Lỗi mạng hoặc trang không trả lời.', en: 'Network error, or no answer.' },
  disk: { vi: 'Ổ đĩa không còn đủ chỗ.', en: 'The disk is full.' },
  tools: { vi: 'Bộ công cụ tải video bị thiếu.', en: 'The video tools are missing.' },
  stopped: { vi: 'Tabby tắt giữa chừng.', en: 'Tabby was closed.' },
  unknown: { vi: 'Bấm để xem lý do.', en: 'Click to see why.' },
}

/** Một video thì ghi tên; nhiều video thì ghi số lượng. App đang khóa thì không ghi tên video. */
export function videoToast({ done, failed }: VideoReport, lang: Lang, locked = false): ToastText {
  const vi = lang === 'vi'
  const all = done.length + failed.length
  const only = done[0] ?? failed[0]
  if (all === 1 && only) {
    const error = failed[0]?.error
    if (error === undefined)
      return {
        title: vi ? 'Đã tải xong video' : 'Video downloaded',
        body: locked ? (vi ? 'Mở khóa Tabby để xem.' : 'Unlock Tabby to see it.') : only.title,
      }
    return {
      title: vi ? 'Không tải được video' : 'Could not download the video',
      body: locked ? REASONS[error][lang] : `${only.title}\n${REASONS[error][lang]}`,
    }
  }
  const lost =
    failed.length === 0 ? '' : vi ? `${failed.length} video bị lỗi.` : `${failed.length} failed.`
  return {
    title: vi
      ? `Đã tải xong ${done.length}/${all} video`
      : `${done.length} of ${all} videos downloaded`,
    body: lost || (vi ? 'Bấm để xem.' : 'Click to view.'),
  }
}

export function kitToast(ok: boolean, lang: Lang): ToastText {
  if (ok)
    return lang === 'vi'
      ? { title: 'Tiện ích Tải video đã sẵn sàng', body: 'Bấm để mở.' }
      : { title: 'Video downloader is ready', body: 'Click to open it.' }
  return lang === 'vi'
    ? { title: 'Chưa tải được tiện ích Tải video', body: 'Bấm để thử lại.' }
    : { title: 'Could not set up the video downloader', body: 'Click to try again.' }
}

import type { ReactNode } from 'react'

/** Icon SVG 16 px, nét 1.5, theo màu chữ (DESIGN.md › Components). Luôn aria-hidden: nút tự có nhãn. */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const PlusIcon = () => (
  <Icon>
    <path d="M8 3v10M3 8h10" />
  </Icon>
)

export const CloseIcon = () => (
  <Icon>
    <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
  </Icon>
)

export const InfoIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 7.3v3.7M8 4.9v.1" />
  </Icon>
)

export const AlertIcon = () => (
  <Icon>
    <path d="M8 2.5 14 13H2L8 2.5zM8 6.5v3M8 11.2v.1" />
  </Icon>
)

export const SearchIcon = () => (
  <Icon>
    <circle cx="7" cy="7" r="4.5" />
    <path d="m10.5 10.5 3 3" />
  </Icon>
)

export const LockIcon = () => (
  <Icon>
    <rect x="3" y="7" width="10" height="7" rx="1.5" />
    <path d="M5 7V5a3 3 0 0 1 6 0v2" />
  </Icon>
)

export const SettingsIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="2.2" />
    <path d="M12.44 6.81 14.3 6.89 14.3 9.11 12.44 9.19 11.98 10.3 13.24 11.67 11.67 13.24 10.3 11.98 9.19 12.44 9.11 14.3 6.89 14.3 6.81 12.44 5.7 11.98 4.33 13.24 2.76 11.67 4.02 10.3 3.56 9.19 1.7 9.11 1.7 6.89 3.56 6.81 4.02 5.7 2.76 4.33 4.33 2.76 5.7 4.02 6.81 3.56 6.89 1.7 9.11 1.7 9.19 3.56 10.3 4.02 11.67 2.76 13.24 4.33 11.98 5.7Z" />
  </Icon>
)

export const BackIcon = () => (
  <Icon>
    <path d="M10 3 5 8l5 5" />
  </Icon>
)

export const ForwardIcon = () => (
  <Icon>
    <path d="m6 3 5 5-5 5" />
  </Icon>
)

export const ReloadIcon = () => (
  <Icon>
    <path d="M13 8a5 5 0 1 1-1.5-3.5M13 2.5V5h-2.5" />
  </Icon>
)

export const ChevronDownIcon = () => (
  <Icon>
    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" />
  </Icon>
)

export const ChevronUpIcon = () => (
  <Icon>
    <path d="m4.5 9.5 3.5-3.5 3.5 3.5" />
  </Icon>
)

export const ChevronRightIcon = () => (
  <Icon>
    <path d="m6.5 4.5 3.5 3.5-3.5 3.5" />
  </Icon>
)

export const MoreIcon = () => (
  <Icon>
    <circle cx="3.5" cy="8" r="0.6" fill="currentColor" />
    <circle cx="8" cy="8" r="0.6" fill="currentColor" />
    <circle cx="12.5" cy="8" r="0.6" fill="currentColor" />
  </Icon>
)

export const CheckIcon = () => (
  <Icon>
    <path d="m3.5 8.5 3 3 6-7" />
  </Icon>
)

export const FilterIcon = () => (
  <Icon>
    <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
  </Icon>
)

export const TrashIcon = () => (
  <Icon>
    <path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 8.5h6.6l.7-8.5M6.8 7v3.5M9.2 7v3.5" />
  </Icon>
)

/** Ghim "luôn chạy". */
export const PinIcon = () => (
  <Icon>
    <path d="M6 2.5h4M7 2.5v4L4.5 9h7L9 6.5v-4M8 9v4.5" />
  </Icon>
)

/** Tải về: mũi tên xuống khay. */
export const DownloadIcon = () => (
  <Icon>
    <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
  </Icon>
)

export const PauseIcon = () => (
  <Icon>
    <path d="M5.5 3.5v9M10.5 3.5v9" />
  </Icon>
)

export const PlayIcon = () => (
  <Icon>
    <path d="M5 3.5v9l7-4.5z" />
  </Icon>
)

/** Mở thư mục chứa file. */
export const FolderIcon = () => (
  <Icon>
    <path d="M2 4.5V12a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1H8L6.5 3.5H3a1 1 0 0 0-1 1z" />
  </Icon>
)

/** Bảng (quản lý tài khoản). */
export const TableIcon = () => (
  <Icon>
    <path d="M2.5 3.5h11v9h-11zM2.5 6.5h11M2.5 9.5h11M6 6.5v6" />
  </Icon>
)

/** Sao chép: hai tờ giấy chồng lên nhau. */
export const CopyIcon = () => (
  <Icon>
    <path d="M5.5 5.5h7v8h-7zM3.5 10.5v-8h7" />
  </Icon>
)

/** Cookie: bánh quy bị cắn một góc, có vài chấm. */
export const CookieIcon = () => (
  <Icon>
    <path d="M8 1.5a6.5 6.5 0 1 0 6.5 6.5 2.5 2.5 0 0 1-3-3 2.5 2.5 0 0 1-3.5-3.5Z" />
    <path d="M5.5 6.5h.01M10 10.5h.01M6.5 10.5h.01" />
  </Icon>
)

export const GlobeIcon = () => (
  <Icon>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M2.5 8h11M8 2.5c1.6 1.6 2.4 3.4 2.4 5.5S9.6 11.9 8 13.5M8 2.5C6.4 4.1 5.6 5.9 5.6 8s.8 3.9 2.4 5.5" />
  </Icon>
)

/** Chỗ của icon loại ở tab "Trống" chưa có loại. */
export const BlankIcon = () => (
  <span className="type-icon" aria-hidden="true">
    <GlobeIcon />
  </span>
)

/** Chìa khóa: thông tin đăng nhập. */
export const KeyIcon = () => (
  <Icon>
    <circle cx="5" cy="11" r="2.5" />
    <path d="M6.8 9.2 13 3M11 5l1.5 1.5M9.5 6.5 11 8" />
  </Icon>
)

/** AI: một hình duy nhất cho mọi trạng thái. */
export const RobotIcon = () => (
  <Icon>
    <rect x="2.5" y="5.5" width="11" height="8" rx="2" />
    <path d="M8 5.5V3M6 9v1M10 9v1" />
    <circle cx="8" cy="2.4" r=".6" />
  </Icon>
)

export const BellIcon = () => (
  <Icon>
    <path d="M3.2 11.6h9.6c-.9-.9-1.2-1.7-1.2-3.2V6.9a3.6 3.6 0 0 0-7.2 0v1.5c0 1.5-.3 2.3-1.2 3.2zM6.6 13.7c.6.7 2.2.7 2.8 0" />
  </Icon>
)

export const UserIcon = () => (
  <Icon>
    <circle cx="8" cy="5.3" r="2.6" />
    <path d="M2.9 13.4c.5-2.7 2.6-4 5.1-4s4.6 1.3 5.1 4" />
  </Icon>
)

export const EyeIcon = () => (
  <Icon>
    <path d="M1.5 8S3.8 3.5 8 3.5 14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
  </Icon>
)

/** Mắt gạch chéo: mật khẩu đang hiện, bấm để ẩn. */
export const EyeOffIcon = () => (
  <Icon>
    <path d="M1.5 8S3.8 3.5 8 3.5 14.5 8 14.5 8 12.2 12.5 8 12.5 1.5 8 1.5 8Z" />
    <circle cx="8" cy="8" r="2" />
    <path d="M2.5 13.5l11-11" />
  </Icon>
)

/** Hộp đồ nghề: Tiện ích. */
export const UtilitiesIcon = () => (
  <Icon>
    <path d="M2.5 5.5h11V13h-11zM6 5.5v-2h4v2M2.5 8.8h11M6.2 8v1.8M9.8 8v1.8" />
  </Icon>
)

/** Màn hình có nút phát và mũi tên xuống: Tải video. */
export const VideoIcon = () => (
  <Icon>
    <rect x="2" y="2.5" width="12" height="7.5" rx="1.5" />
    <path d="M6.9 4.7v3.1l2.6-1.55zM8 11.2v3M6.5 12.9 8 14.4l1.5-1.5" />
  </Icon>
)

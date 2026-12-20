// Tùy chọn màn khóa tạm. CHỈ CLAUDE sửa file này.

/**
 * Làm mờ app phía sau hộp nhập PIN khi khóa tạm (ui-dot-2). Chủ dự án tắt ngày 2026-12-20: hộp PIN
 * phủ lên app đang chạy, chỉ có lớp tối nhẹ. Đổi thành `true` để bật lại: main chụp ảnh app lúc khóa
 * (`LockSnapshotStore`) và lớp khóa vẽ ảnh mờ (`LockBackdrop`) phía sau hộp PIN.
 */
export const BLUR_BEHIND_LOCK: boolean = false

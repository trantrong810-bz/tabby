---
bump: minor
---

## User

- Mỗi loại tài khoản giờ có icon thay cho ô màu: app tự lấy icon của trang chủ, hoặc bạn chọn icon riêng
- Trong hộp Sửa loại có thể tìm icon theo tên tiếng Anh (vd: mail, shop, chat), tải ảnh PNG, JPG hoặc ICO của mình lên, hoặc quay lại icon tự động
- Icon loại hiện ở thanh bên, tab đang mở, thanh địa chỉ và bảng tìm nhanh Ctrl+K

## Developer

- Migration 8: `account_types.icon` (`lucide:<name>` or 64×64 PNG data URL) and `auto_icon`; `color` kept but no longer shown
- Main: favicon fetch from the home page via an in-memory session (public http(s) only, redirects re-checked, 512 KB image / 1 MB HTML, 8 s), plus `page-favicon-updated` from open tabs; images re-encoded to 64×64 PNG
- ICO favicons and uploads are decoded through a temporary file with `nativeImage.createFromPath`, because `createFromBuffer` cannot read ICO
- New IPC `accountTypes:setIcon` (validated by `validateTypeIcon`, no SVG) and `accountTypes:pickIcon` (native file dialog, PNG/JPG/ICO ≤ 512 KB)
- Lucide loaded lazily from the `lucide` devDependency and rendered as React elements (`lucide.tsx`), no raw SVG
- `TypeIcon.tsx`, `IconPicker.tsx` and `AccountTypeForm.tsx` bodies written by DeepSeek (`deepseek-flash` via `scripts/ds-task.mjs`); data, main, IPC, Lucide loader, CSS, wiring and tests by Claude
- Review note: Lucide result buttons in `IconPicker` stay clickable while an icon is saving

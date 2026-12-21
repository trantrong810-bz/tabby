---
bump: minor
---

## User

- Màn Quản lý tài khoản, loại muse.ai có thêm cột **Hạn mức**: số video và tổng thời lượng đã dùng, theo `Ngày | Tuần | Tất cả` (tuần từ thứ Hai tới Chủ nhật), ví dụ `3 / 3:30 | 20 / 25:10 | 140 / 3:02:15`
- Cột **Credit**: `Hết credit · giờ` khi muse.ai báo hết credit, còn lại là `Sẵn sàng`; bộ lọc có thêm "Hết credit"
- Không phải dán gì: đăng nhập muse.ai trong tài khoản là app tự lấy khóa, lưu mã hóa; chưa có thì cột hiện "Chưa có khóa"
- Số được đọc lại khi mở loại muse.ai hoặc bấm nút đọc lại; mất mạng thì giữ số lần trước kèm chấm cam

## Developer

- src/main/muse.ts: MuseService (key captured from the muse.ai page's own API requests via webRequest.onBeforeSendHeaders, encrypted with AAD account:<uid>:museKey, never sent to the UI, logs or MCP), reads GET /api/files/videos with the Key header through the account session, max 3 accounts at once
- 402 on any muse.ai API request of an account sets out_of_credit_at; a later 2xx POST clears it
- Migration 10: muse_usage (ON DELETE CASCADE); only computed numbers are stored, not the video list
- New IPC accounts:museUsage / accounts:museRefresh; columns museUsage / museCredit only for types whose home is muse.ai (columnKeysFor / defaultColumnsFor)
- Unverified on Windows: whether the muse.ai web app sends a Key header; fallback plan is /api/auth/login with the stored password

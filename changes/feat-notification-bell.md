---
bump: minor
---

## User

- Thêm chuông thông báo ở cột trái: xem ngay ai (bạn hay AI) đã thêm, sửa, xóa tài khoản, proxy, cookie nào, số đỏ cho biết AI vừa làm bao nhiêu việc mới
- Bấm một thông báo để tới đúng tài khoản hoặc proxy đó; bấm “Xem tất cả thông báo” để tìm và lọc trong 90 ngày gần nhất
- Quản lý tài khoản có thêm cột Ngày thêm, và chuột phải › Xem lịch sử để xem mọi thay đổi của một tài khoản (tài khoản thêm trước bản này ghi “Không rõ”)
- Cột Sửa lần cuối giờ chỉ đổi khi thông tin tài khoản thật sự thay đổi, kể cả mật khẩu và cookie sửa trong app

## Developer

- Migration 21: table `activity`, columns `accounts.created_at` and `accounts.edited_at`; `Account.updatedAt` now reads `edited_at`, `updated_at` is kept for sync
- `activity-recorder.ts` wraps the repository, proxy and cookie controllers and takes the actor from `AsyncLocalStorage` (IPC handlers run as user, MCP tools as ai, anything else is not recorded); `activity-log.ts` stores, merges and prunes
- New IPC channels for listing, marking and removing notifications, all validated; new components `NotificationPanel`, `NotificationsScreen`, `NotificationIcon`
- MCP: new read-only tool `list_activity` (65 tools), filtered to visible accounts, never returns secrets or usernames
- E2E `scripts/e2e/chuong-thong-bao.mjs`

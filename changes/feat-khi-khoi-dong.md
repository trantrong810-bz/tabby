---
bump: minor
---

## User

- Mở Tabby là tiếp tục đúng chỗ đang làm: các trình duyệt riêng và tab lần trước tự mở lại, đúng số thứ tự và đúng tab đang xem
- Chọn Tabby mở gì khi khởi động ở Cài đặt › Chung › Khi khởi động: màn chào, tiếp tục như lần trước, hoặc các tài khoản bạn chọn sẵn
- Các tài khoản mở lại được tải lần lượt ở nền nên nhận được tin nhắn ngay, không cần bấm vào từng tài khoản
- "Tự chạy cùng Windows" chuyển vào nhóm "Khi khởi động"

## Developer

- Add `src/main/startup.ts`: startup mode and accounts, session saved in `startup.session` (debounced, flushed on quit), restored on the first unlock
- `TabManager.restore` takes a slot and account ids; new `TabManager.prepare`; `TabLifecycle.openAlwaysOn(restored)` loads restored tabs one by one until the RAM cap
- `AppBehavior` gains `startupMode` and `startupAccounts`; new `StartupSetting`, `AccountPicker` gains `buttonText`
- MCP: `get_app_info` and `update_app_settings` gain `on_startup` and `startup_account_ids`; accounts hidden from AI are only counted
- E2E: `scripts/e2e/khi-khoi-dong.mjs`

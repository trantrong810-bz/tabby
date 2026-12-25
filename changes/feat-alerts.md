---
bump: minor
---

## User

- Chuông thông báo có thêm nhóm “Cần xử lý” ở trên cùng: proxy bị lỗi, proxy sắp hết hạn, tài khoản Facebook, Gmail, YouTube bị đăng xuất; bấm vào để tới đúng chỗ, xử lý xong thì cảnh báo tự mất
- Tabby tự kiểm tra proxy của các tài khoản đang mở 15 phút một lần, không cần bấm Kiểm tra
- Quản lý proxy có thêm cột Hết hạn: nhập ngày hết hạn để được báo trước 3 ngày và 1 ngày
- Có thông báo Windows khi có việc cần xử lý, kể cả khi cửa sổ Tabby đang thu nhỏ; tắt được ở Cài đặt › Chung

## Developer

- Migration 22: tables `alerts` and `sign_ins`, column `proxies.expires_on`
- `proxy-monitor.ts` rechecks proxies of open browsers and confirms a failure after one minute; a direct request to the same IP echo service tells a dead proxy from a lost connection
- `sign-ins.ts` watches sign-in cookies by name and expiry only (never values) and never opens sessions of closed accounts; `alerts.ts` joins the sources and batches Windows notifications
- MCP: new read-only tool `list_alerts` (66 tools), `expires_on` in `list_proxies`, `create_proxy` and `update_proxy`
- E2E `scripts/e2e/canh-bao.mjs`

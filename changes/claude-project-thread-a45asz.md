---
bump: minor
---

## User

- Thêm màn Quản lý proxy (biểu tượng quả địa cầu ở cột bên trái): thêm, sửa, xóa proxy; dán nhiều dòng một lần; nhập và xuất file; kiểm tra proxy để xem IP ra ngoài và độ trễ
- Mỗi tài khoản có thể dùng một proxy riêng, chọn trong hộp sửa tài khoản hoặc khi sửa nhiều tài khoản cùng lúc
- Nếu proxy không kết nối được, tab của tài khoản sẽ dừng lại và báo lỗi, không bao giờ tự chuyển sang mạng thật của máy
- Quản lý tài khoản có thêm cột Proxy và bộ lọc theo proxy (có proxy, không dùng proxy, proxy lỗi, hoặc chọn từng proxy)
- Khi nhập proxy bị trùng, app hỏi có ghi đè hay bỏ qua; xuất file cần nhập mã PIN vì file có mật khẩu proxy

## Developer

- Add migration 12: proxies table (unique protocol+host+port+username) and accounts.proxy_id (ON DELETE SET NULL)
- Add ProxyStore (vault-encrypted passwords, import preview/commit with 10-minute token), ProxyManager (session.setProxy fixed_servers without direct fallback, scoped proxy login, WebRTC disable_non_proxied_udp), proxy checker via net.request and proxy error data: page
- Add proxies IPC channels and proxies:changed event; accountsUpdateMany accepts proxyId and re-applies tabs
- Add ProxiesScreen, ProxyDialog, ProxyImportDialog, ProxyExportDialog, ProxyFilterSearch; Proxy column and filter group in AccountsScreen; proxy field in AccountForm and BulkEditDialog
- Add e2e scripts/e2e/proxy-dot-1.mjs (fake authenticated HTTP proxy, fail-closed check) and screenshots in docs/screenshots/proxy/

# Proxy riêng từng tài khoản, đợt 1 (0.34.0)

Quyết định: `docs/quyet-dinh.md` dòng 2026-12-21 "Proxy riêng từng tài khoản". Mẫu giao diện chủ dự án duyệt 2026-12-21; ảnh bản thật ở `docs/screenshots/proxy/`.

## Mục tiêu
Mỗi tài khoản đi mạng qua một proxy cố định (hoặc không), chọn từ danh sách dùng chung. Proxy chết thì chặn, không bao giờ rơi về IP thật. Không xoay IP.

## Đã làm
- **Dữ liệu** (migration 12): bảng `proxies` (khóa trùng: giao thức + host + cổng + tên đăng nhập), cột `accounts.proxy_id` (xóa proxy → `NULL`). Mật khẩu proxy mã hóa bằng kho (AES-GCM, aad `proxy:<id>:password`), không gửi sang giao diện. Không đồng bộ.
- **Áp proxy cho phiên** (`src/main/proxies.ts`): `session.setProxy` kiểu `fixed_servers`, `<-loopback>`, không có `direct://` nên proxy chết là lỗi chứ không đi thẳng. Trang chỉ tải sau khi đặt proxy xong. Đăng nhập proxy qua sự kiện `login` của app: chỉ trả mật khẩu cho đúng host:cổng của proxy tài khoản đó, tối đa 5 lần/phút. Tài khoản có proxy: WebRTC `disable_non_proxied_udp` (cả popup).
- **Trang báo lỗi** (`src/main/proxy-error-page.ts`): lỗi proxy ở khung chính → trang `data:` tĩnh, có nút Thử lại; ô địa chỉ vẫn hiện địa chỉ gốc. Proxy được đánh dấu "lỗi".
- **Kiểm tra** (`src/main/proxy-check.ts`): 4 phiên tạm không lưu, hỏi `https://api.ipify.org?format=json` qua proxy, ghi IP ra ngoài và độ trễ. E2e thay địa chỉ bằng `TABBY_E2E_PROXY_ECHO_URL` (chỉ khi chưa đóng gói).
- **Nhập/xuất** (`src/main/proxy-store.ts`, `src/shared/proxies.ts`): dạng dòng `scheme://user:pass@host:cổng`, `host:cổng`, `host:cổng:user:pass`, Tab + tên. Xem trước → quyết định từng dòng trùng → ghi; main giữ dữ liệu lượt nhập 10 phút theo mã. Xuất cần PIN (`security.verifyPin`), file quyền 0600.
- **Giao diện**: màn `ProxiesScreen` (cột tính năng, icon quả địa cầu), `ProxyDialog`, `ProxyImportDialog`, `ProxyExportDialog`; cột Proxy và nhóm lọc Proxy (`ProxyFilterSearch`, danh sách nổi) ở Quản lý tài khoản; ô Proxy trong hộp sửa tài khoản và sửa hàng loạt. Cột Proxy tự bật một lần cho máy đang dùng (`accountColumns.proxyAdded`).

## Kiểm tra
- Test đơn vị: `src/shared/proxies.test.ts`, `src/main/proxy-*.test.ts`, `src/main/proxies.test.ts`, `src/main/tabs.test.ts`, `src/main/ipc.test.ts`, `src/renderer/src/components/ProxiesScreen.test.tsx`, `AccountsScreen.test.tsx`.
- E2e: `node scripts/e2e/proxy-dot-1.mjs` (proxy HTTP giả có đăng nhập; kiểm tra tab đi qua proxy, proxy chết thì chặn và không có yêu cầu đi thẳng, bộ lọc, xóa, nhập trùng, xuất sai PIN; chụp ảnh).

## Chưa làm
Kiểm tra định kỳ tự động, thông báo khi proxy chết, tool MCP cho proxy (xem `docs/to-do.md`).

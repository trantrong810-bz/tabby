# Chấm trạng thái trước tên proxy

Chủ dự án dặn 2026-12-25: "Nơi nào hiện Proxy (tên proxy) thì trước nó phải có chấm trạng thái".

- Xanh là hoạt động, đỏ là không kết nối được, xám là chưa kiểm tra. Rê chuột vào chấm thấy chữ; chữ "lỗi" ở bảng tài khoản giữ nguyên để không chỉ báo bằng màu.
- Thêm ở: cột Proxy (Quản lý tài khoản), cột Tên (Quản lý proxy), chip proxy đã chọn trong bộ lọc và trên bảng tài khoản, hộp nhập proxy khi trùng.
- Không thêm khi tên proxy nằm trong câu chữ (thông báo, lịch sử, tiêu đề hộp thoại, tin "đã lưu"): đó là việc đã xảy ra, còn chấm là trạng thái lúc này.
- Mọi chấm dùng chung `ProxyDot`; `scripts/checks/ui-patterns.test.ts` chặn việc tự viết class `proxy-dot` ở chỗ khác.

## Ảnh hưởng MCP

Không tool nào đổi: chỉ đổi cách hiện, `list_proxies` đã trả trạng thái proxy.

## Chia việc

| Phần | Ai |
| --- | --- |
| Kế hoạch, test, CSS, truyền prop ở `AccountsScreen`, `AccountsTable`, `ProxiesScreen` (file lớn, mỗi file vài dòng) | Claude |
| Task 1: `ProxyDot` và bốn chỗ dùng ở file nhỏ | DeepSeek |

## Task 1: ProxyDot

Tạo `src/renderer/src/components/ProxyDot.tsx`; sửa `icon-options.tsx`, `ProxyPicker.tsx`, `ProxyFilterSearch.tsx`, `ProxyImportDialog.tsx` (cùng thư mục). Test: `ProxyDot.test.tsx`.

- `export function ProxyDot({ status, decorative = false }: { status: ProxyStatus; decorative?: boolean })`: một `<span className={`proxy-dot ${status}`}>`. Mặc định có `role="img"`, `aria-label` và `title` cùng là chữ trạng thái đã dịch. `decorative` thì chỉ có `aria-hidden="true"` (chỗ đã có chữ trạng thái bên cạnh).
- Chuyển `STATUS_KEYS` khỏi `icon-options.tsx` sang file mới `src/renderer/src/proxy-status.ts` với tên `PROXY_STATUS_KEYS` (`export const`, giữ `as const`); `icon-options.tsx` và `ProxyDot.tsx` nhập từ đó.
- `icon-options.tsx`, `ProxyPicker.tsx` (cả nút và danh sách), danh sách của `ProxyFilterSearch.tsx`: thay span `proxy-dot` tự viết bằng `<ProxyDot status={...} decorative />`. Giữ nguyên các span `proxy-dot-gap`.
- `ProxyFilterSearch.tsx`: chip proxy đã chọn có `<ProxyDot status={p.status} />` ngay trước tên.
- `ProxyImportDialog.tsx`: thêm prop bắt buộc `proxies: readonly ProxyServer[]`. Dòng "proxy đang có" (`row.existing.id` khác null): tìm proxy theo id trong `proxies`, có thì đặt `<ProxyDot status={...} />` ngay trước tên. `id` null (trùng dòng trước) thì không có chấm.
- Không đổi gì khác trong các file.

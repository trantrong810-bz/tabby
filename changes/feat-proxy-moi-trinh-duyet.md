---
bump: minor
---

## User

- Chọn proxy ngay trên thanh công cụ ở mọi trình duyệt riêng, kể cả "Trống". Proxy áp dụng cho cả trình duyệt đó và được nhớ khi bạn tắt app
- Khi lưu tài khoản từ trình duyệt "Trống", tài khoản mới dùng luôn proxy đang chọn
- Trình duyệt "Trống" có thêm nút Cookie để xem, thêm, nhập và xuất cookie
- Trình duyệt "Trống" có icon của loại bạn chọn lúc mở
- Thanh bên dễ phân biệt hơn: nền xanh là trình duyệt đang mở, viền xanh là trình duyệt đang chọn
- Di chuột trên thanh bên không còn làm chấm xanh bị đẩy. Nút Mở và nút ba chấm đã bỏ: nhấp đúp để mở, chuột phải để xem các thao tác khác
- Ở Quản lý proxy, nhấp đúp vào ô để sửa ngay tại chỗ. Muốn sửa cả proxy thì chuột phải rồi chọn Sửa

## Developer

- Add `BlankBrowser.proxyId` and IPC `tabs:setBlankProxy`; the proxy manager store now covers blank browsers (negative ids), including auth, failed-load page and deletion
- Cookie dialog channels accept browser ids, so blank browsers use the same dialog as accounts
- Add `ProxyPicker` to the toolbar; `ProxiesScreen` takes `initialSelectId` instead of `initialEditId`
- Remove row buttons from `Sidebar`; the viewed row is filled, selected rows are outlined
- Add e2e script `scripts/e2e/proxy-moi-trinh-duyet.mjs`; layout checks now flag squashed toolbar icons

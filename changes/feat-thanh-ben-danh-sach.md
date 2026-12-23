---
bump: minor
---

## User

- Thanh bên giờ là danh sách các trình duyệt riêng đang mở, xếp theo số thứ tự, không còn chia theo loại tài khoản
- Mỗi dòng có biểu tượng loại tài khoản ngay trước ID, trình duyệt "Trống" thì không có biểu tượng
- Bấm chuột phải vào một dòng chỉ còn 4 mục: Tới quản lý tài khoản, Đi tới, Đóng, Bật luôn chạy
- Nút + cạnh "Trình duyệt riêng" mở trình duyệt mới, bấm rồi chọn trang muốn mở
- Thêm, sửa, xóa và xếp thứ tự loại tài khoản giờ nằm ở Quản lý tài khoản, nút "Loại tài khoản"
- Chọn nhiều dòng ở thanh bên rồi bấm Đóng để đóng cùng lúc; xóa tài khoản làm ở Quản lý tài khoản

## Developer

- Replace the per-type sidebar tree with a flat, slot-ordered list (`browserRows`) and `browserMenuItems`
- Add `AccountTypesDialog` (list, reorder, edit, delete with undo) opened from `AccountsScreen`
- `MenuList` entries accept `icon` and `key`; `AccountsTable` scrolls to `revealId`
- Remove sidebar type drag, collapse and add-type controls; update e2e and layout checks

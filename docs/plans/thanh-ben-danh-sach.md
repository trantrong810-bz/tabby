# Thanh bên: danh sách trình duyệt riêng, không chia theo loại

Chủ dự án yêu cầu và duyệt ảnh mẫu ngày 2026-12-23 (chọn 1A 2A). Một PR, bản minor.

## Yêu cầu

- Bỏ dòng loại tài khoản. Thanh bên liệt kê thẳng các trình duyệt riêng, theo số thứ tự.
- Icon loại đứng trước ID. Trình duyệt "Trống" chưa có tài khoản nên **không có icon** (để trống chỗ đó cho chữ thẳng hàng). Đã thay ngày 2026-12-24: có icon của loại chọn lúc mở (`proxy-moi-trinh-duyet.md`).
- Chuột phải một dòng chỉ có: **Tới quản lý tài khoản, Đi tới, Đóng, Bật luôn chạy** (hoặc Tắt luôn chạy). "Trống" chỉ có Đi tới, Đóng.
- **1A**: một nút + cạnh tiêu đề "Trình duyệt riêng", bấm thì chọn loại để mở trình duyệt "Trống" ở trang chủ loại đó.
- Thanh bên không có nút Thêm loại tài khoản (chủ dự án nhắc lại khi đang làm).
- **2A**: thêm, sửa, xóa, sắp xếp loại ở hộp "Loại tài khoản", mở từ nút ở màn Quản lý tài khoản.

## Thiết kế

- "Tới quản lý tài khoản" mở màn Quản lý tài khoản, bỏ bộ lọc, chọn sẵn và cuộn tới đúng tài khoản (dùng lại `initialSearch` của Ctrl+K).
- Thanh bên không xóa tài khoản nữa: phím Delete không làm gì, thanh "Đã chọn N" có nút Đóng thay cho Xóa.
- Chọn nhiều, bộ lọc, ngủ, ghim giữ như cũ. Bỏ kéo thả và Alt+↑/↓ loại ở thanh bên; sắp xếp bằng "Đưa lên / Đưa xuống" trong hộp Loại tài khoản.
- Xóa loại khi hộp đang mở thì thanh "Hoàn tác" nằm trong hộp (nền mờ che thanh bên).
- Hộp sửa loại là `<Dialog>` anh em, mở chồng lên hộp Loại tài khoản; đóng lại thì về hộp đó.
- Chưa có trình duyệt nào mở: một dòng chỉ cách mở.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, khung; file lớn (`Sidebar.tsx`, `App.tsx`, `AccountsScreen.tsx`, `styles.css`, `i18n/*.json`); đoạn sửa ngắn ở `MenuList.tsx`, `AccountsTable.tsx`; e2e, ảnh, tài liệu, phát hành |
| DeepSeek | Task 1: danh sách dòng và menu chuột phải. Task 2: hộp Loại tài khoản |

Khung kiểu, tên props và khóa i18n đã có sẵn, giữ nguyên. Đổi tên tham số bỏ dấu `_`. Chú thích tiếng Việt, ngắn, chỉ nói điều code không nói được. Không thêm thư viện, không dùng `any`, không tắt eslint.

## Task 1: Danh sách dòng và menu của thanh bên

Sửa `src/renderer/src/browser-list.ts`, `src/renderer/src/browser-menu.ts`. Đọc: `src/renderer/src/account-menu.ts`. Test: `src/renderer/src/browser-list.test.ts`, `src/renderer/src/browser-menu.test.ts`.

- `browserRows(accounts, blanks, slotFor)`: bỏ tài khoản có `slotFor` là null; gộp tài khoản và trình duyệt "Trống", xếp theo `slot` tăng dần. `key` là `a` + id (id của "Trống" là số âm, ví dụ `a-1`). Giữ nguyên `openByType` và `pickerGroups`.
- `browserMenuItems(t, accounts, handlers)`: rỗng thì trả `[]`. Đúng thứ tự: `sidebar.menu.manage` → `onManage(tất cả)`; `accounts.goTo` → `onOpen(tài khoản)`, chỉ khi có đúng một; đóng → `onClose(tất cả)`, chữ là `sidebar.menu.close` khi một, `sidebar.menu.closeMany` với `count` khi nhiều; luôn chạy → mọi tài khoản đều đang `alwaysOn` thì chữ `accounts.alwaysOnOff` và gọi `onSetAlwaysOn(tất cả, false)`, còn lại `accounts.alwaysOnOn` và `true`. Truyền bản sao mảng, không có mục Sửa hay Xóa.

## Task 2: Hộp Loại tài khoản

Sửa `src/renderer/src/components/AccountTypesDialog.tsx`. Đọc: `src/renderer/src/components/Dialog.tsx`, `src/renderer/src/components/MenuList.tsx`, `src/renderer/src/components/TypeIcon.tsx`, `src/renderer/src/floating.ts`. Test: `src/renderer/src/components/AccountTypesDialog.test.tsx`. `MoreIcon` import từ `./icons`.

- `<Dialog title={t('accountTypes.title')} onClose={onClose}>`. Chân hộp: nút `common.close` (`type="button"`, `btn`) và nút chính `sidebar.addType` (`type="button"`, `btn btn-primary`) gọi `onAdd`. `undo` (nếu có) đặt cuối thân hộp.
- Không có loại nào: `<p className="type-manager-empty">` chữ `accounts.empty`. Có thì `<ul className="type-manager-list">`, mỗi loại một `<li key={type.id} className="type-manager-row">` gồm `TypeIcon`, `<span className="type-manager-name">` tên, `<span className="type-manager-count">` chữ `accountTypes.count` với `count: countFor(type.id)`, rồi `<div className="type-manager-menu" data-open-menu={đang mở ? '' : undefined}>` chứa nút ⋯: `type="button"`, `className="btn btn-ghost btn-icon btn-sm"`, `aria-label` và `title` là `accountTypes.more` với `name`, `aria-haspopup="menu"`, `aria-expanded`.
- Bấm ⋯ thì mở/đóng `<MenuList floating at={null}>` trong `div` đó; chuột phải vào hàng (`preventDefault`) thì mở cùng menu với `at` là điểm bấm. Chỉ một menu mở một lúc.
- Mục menu theo thứ tự: `common.edit` → `onEdit(type)`; `accountTypes.moveUp` (`disabled` ở hàng đầu) và `accountTypes.moveDown` (`disabled` ở hàng cuối) → `onReorder(danh sách id mới của mọi loại)` sau khi đổi chỗ với hàng kề; `common.delete` (`danger`) → `onDelete(type)`.
- Đóng menu (`onClose` của `MenuList`) thì trả focus về nút ⋯ của hàng đó. `pointerdown` ở `document` ngoài `[data-open-menu]` cũng đóng menu (không cần trả focus). Không gọi `setState` thẳng trong thân effect.

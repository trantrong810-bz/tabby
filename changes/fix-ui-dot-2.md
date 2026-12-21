---
bump: minor
---

## User

- Quản lý tài khoản: cột ô chọn và ID luôn đứng yên bên trái khi cuộn ngang; ID luôn hiện và luôn đứng đầu
- Quản lý tài khoản: cột Thao tác chỉ còn nút ⋯, các nút Bật, Đi tới, Sửa, Đóng tab, Luôn chạy, Xóa nằm trong menu
- Quản lý tài khoản: cột Luôn chạy là ô tick, bấm là đổi ngay; thêm nút "Thêm tài khoản"
- Bộ lọc có nút "Bỏ chọn tất cả" để bỏ hết chip, ở cả thanh bên và Quản lý tài khoản
- Quản lý proxy: gộp Nhập file, Xuất file, Dán nhiều dòng vào nút "Nhập/Xuất", hàng nút không còn rơi xuống dòng ở cửa sổ nhỏ
- Ở cửa sổ nhỏ, đầu thanh bên và ô tìm không còn cuộn mất theo danh sách
- Thông báo xóa ngắn gọn, không bị cắt; tài khoản đang xem không hiện nút "Mở" thừa
- Khi chỉ có tài khoản chạy nền, vùng chính báo số tài khoản đang chạy thay vì để trắng
- Bấm Esc khi đang mở menu ⋯ chỉ đóng menu, không đóng cả màn Quản lý tài khoản
- Sửa nhiều chỗ lệch giao diện: chữ gợi ý proxy đè lên ô, nhãn Cổng ở MCP, thông báo bản mới nhất, ô Ngôn ngữ, mục Icon khi sửa loại, Thùng rác và Tải về trống quá cao, ô tick theo màu app, chữ "Bấm đúp" và "(không bắt buộc)"

## Developer

- AccountsTable: row actions moved into a ⋯ menu, alwaysOn rendered as inline checkbox, sticky .col-select/.col-id (--col-select-width), Thao tác no longer sticky (proxies table keeps it)
- ColumnPicker: FIXED_COLUMN 'id' + withFixedColumn() keep ID first and visible, also for old saved column sets
- FilterPanel onClearAll + chips-clear button (Sidebar, AccountsScreen); accounts chips moved to their own row
- Sidebar: sticky .sidebar-top, hide Open button on the viewed account, Esc on menus stops propagation (also AccountsTable)
- shared/account-name: accountShortName() for undo messages; App: background-only empty state (main.backgroundTitle)
- ProxiesScreen: Nhập/Xuất menu; .accounts-filter basis 160px max 280px
- CSS: body accent-color, summary.disclosure with ChevronRightIcon, empty trash/downloads height fit-content, legacy dialog select uses background-color so select.input arrow shows
- Docs: docs/ra-soat-ui-dot-2.md, before/after shots in docs/screenshots/ui-dot-2/, decisions in docs/quyet-dinh.md, tabby-ui skill patterns

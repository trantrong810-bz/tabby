# Rà soát giao diện đợt 2 (bản 0.38.0 → 0.39.0)

Ngày 2026-12-21. Chạy app thật trong môi trường đám mây (xvfb + Electron `--disable-gpu`, Playwright), cỡ cửa sổ 1280×860 và 900×600, tiếng Việt và tiếng Anh. Ảnh **trước/sau** (trái: 0.38.0, phải: bản sửa): `docs/screenshots/ui-dot-2/`.

## Các mục và cách sửa

| # | Lỗi ở 0.38.0 | Đã sửa | Ảnh |
|---|---|---|---|
| 1 | Vùng chính trống vẫn ghi "Bấm vào tài khoản…" (từ 0.38.0 phải bấm đúp) | Chữ đổi thành "Bấm đúp…" ở vùng trống và màn chào | A |
| 2 | Cỡ 900: đầu thanh bên và ô tìm cuộn theo danh sách, ô tìm bị bóp | Đầu thanh bên + ô tìm dính trên cùng (`.sidebar-top`), con của vùng cuộn không co | B |
| 3 | Hộp tài khoản: dòng gợi ý proxy đè lên ô chọn | Nguyên nhân: nội dung `<details>` không nhận `gap`, `.form .hint` có margin âm; đặt lại margin trong "Nâng cao" | C |
| 4 | Thông báo xóa bị cắt ở thanh bên | 4A: chữ ngắn "Đã xóa “#6 (Thư 6)”.", câu "Mục đã xóa nằm trong Thùng rác." vào chú thích khi rê chuột | E |
| 5 | MCP: nhãn "Cổng" dính vào ô | Nhãn trên, ô dưới như mọi ô khác | F |
| 6 | Cập nhật: thông báo "đang là bản mới nhất" không có lề | Thêm lớp `notice` | G |
| 7 | Ô tick trong bảng màu xanh mặc định của hệ thống | `accent-color` theo màu nhấn của app | K |
| 8 | Quản lý proxy ở cỡ 900: nút "Thêm proxy" rơi xuống dòng | Gộp Nhập file / Xuất file / Dán nhiều dòng vào nút "Nhập/Xuất"; ô lọc co từ 280 xuống 160px | L, L2 |
| 9 | Nút "Mở" vẫn hiện ở tài khoản đang xem | 9A: ẩn nút ở dòng đang xem (menu chuột phải vẫn có "Mở") | M |
| 10 | Mật khẩu, 2FA không ghi "(không bắt buộc)" | Thêm, và gợi ý "Mã base32 hoặc link otpauth://" | D |
| 11 | "Nâng cao" dùng tam giác ▶ mặc định | Dùng mũi tên chevron, xoay khi mở | C, F2 |
| 12 | Cài đặt › Chung: nhãn "Ngôn ngữ" nằm ngang, khác các mục khác | Nhãn trên, ô dưới; sửa luôn mũi tên ô chọn bị mất do CSS cũ | H |
| 13 | Quản lý tài khoản không có nút thêm | Nút "Thêm tài khoản" (đang lọc đúng một loại thì chọn sẵn loại đó) | I |
| 14 | Thùng rác / Tải về trống vẫn cao 600px | Hộp co theo nội dung (`height: fit-content`; `auto` không được vì dialog modal có inset 0) | T, N |
| 15 | Thanh địa chỉ chỉ hiện "#ID" | **Không làm**: trùng quyết định 2026-12-21 "ô tài khoản trên thanh địa chỉ chỉ hiện `#id`" | – |
| 16 | Sửa loại: nhãn "Icon" và nút tải lên lệch | Tiêu đề nhóm đậm, nút và gợi ý cùng một cột | O |

## Yêu cầu thêm của chủ dự án cho bảng Quản lý tài khoản

- Bỏ ghim cột Thao tác; cột chỉ còn nút ⋯, các nút Bật / Đi tới / Sửa / Đóng tab / Luôn chạy / Xóa nằm trong menu (I3).
- Ghim cột ô chọn và cột ID bên trái khi cuộn ngang (I2); ID luôn hiện, luôn đứng đầu, không đổi thứ tự được (I4). Ô chọn không nằm trong danh sách cột nên cũng không đổi được.
- Cột "Luôn chạy" là ô tick, bấm là đổi ngay (K).
- Bộ lọc có nút "Bỏ chọn tất cả" ở hàng chip và trong bảng Bộ lọc, cả thanh bên lẫn Quản lý tài khoản; giữ chữ đang gõ (J, J2, P, P2). Hàng chip ở Quản lý tài khoản xuống dòng riêng để nút không bị đẩy xuống ở cỡ 900.

## Lỗi tìm thêm khi rà soát

- **17.** Chỉ có tab chạy nền (luôn chạy) mà chưa xem tab nào thì vùng chính trắng trơn. Nay hiện "Có N tài khoản đang chạy nền" + cách mở (A).
- **18.** Bấm Esc để đóng menu ⋯ của một dòng thì đóng luôn cả màn Quản lý tài khoản. Nay Esc chỉ đóng menu (có test).

## Rà soát sau khi sửa

- Chạy lại toàn bộ kịch bản chụp ảnh ở 1280 và 900, tiếng Việt và tiếng Anh; so từng cặp trước/sau.
- Kiểm tra vị trí cột ghim khi cuộn ngang: ô chọn 312–348px, ID 348–388px (trước: trôi ra khỏi màn).
- Bấm chuột vào ô tick không làm bảng cuộn ngang.
- `npm run lint && npm run typecheck && npm test && npm run build` xanh (1013 test).

## Còn lại, chưa sửa (có từ trước)

- Bảng Quản lý proxy rỗng vẫn có thanh cuộn ngang ở đáy màn (bảng rộng hơn màn ở cỡ 900).
- Nút "Đóng tab" hàng loạt vẫn hiện khi tài khoản đã chọn chưa mở tab.

# Rà soát sửa giao diện đợt 3 (bản 0.39.0 → 0.40.0)

Ngày 2026-12-22. Chủ dự án chọn "làm hết, 5A 6A 9A 15A". Kế hoạch và cách chống lỗi lặp lại: `docs/plans/sua-giao-dien-dot-3.md`.

Rà soát bằng `scripts/e2e/ui-audit-full.mjs` (app thật, xvfb + Electron `--disable-gpu`, 1280×860 và 900×600, tiếng Việt và tiếng Anh), **cùng một kịch bản** chạy trên 0.39.0 (ảnh trước) và bản sửa (ảnh sau). Ảnh cặp **trước/sau** (trái: 0.39.0, phải: 0.40.0): `docs/screenshots/sua-giao-dien-dot-3/`, tên ảnh bắt đầu bằng số mục.

Kiểm tra bố cục tự động (`layout-checks.mjs`): bản 0.39.0 báo lỗi ở 46/48 ảnh (cả tiếng Việt và tiếng Anh) (tên loại bị cắt dù còn chỗ, ô nhập chữ đậm, thanh địa chỉ chỉ rộng 56px, hộp đổi PIN thừa khoảng trống 24px và 16px); bản sửa: 0 lỗi ở cả tiếng Việt và tiếng Anh.

## Các mục và cách sửa

| # | Lỗi ở 0.39.0 | Đã sửa |
|---|---|---|
| 1 | Bảng proxy: cột Thao tác ghim, 3 nút nằm sẵn, che cột Trạng thái | Chỉ còn nút ⋯ (Kiểm tra, Sửa, Xóa trong menu), không ghim; ghim ô chọn và ID như bảng tài khoản |
| 2 | Trang lỗi proxy luôn tiếng Việt | Theo ngôn ngữ app (renderer báo main qua `app:setLanguage`); thêm lề để thẻ không chạm mép ở cỡ 900 |
| 3 | Hộp tài khoản, loại tài khoản: chữ trong ô in đậm, ô chọn mũi tên hệ thống, "(không bắt buộc)" đậm | Chuyển sang `<Field>`; làm luôn form sửa/nhập cookie (cùng lỗi) |
| 4 | Hộp proxy cỡ 900: nhãn dài xuống dòng làm hai ô lệch nhau | Lưới subgrid: nhãn, ô, lỗi của hai ô cùng hàng luôn thẳng nhau |
| 5 | Sửa hàng loạt: khung fieldset hệ thống, 6 lần "Đổi mục này" | 5A: mỗi mục là một ô tick mang tên mục, tick thì hiện ô nhập |
| 6 | Cookie trống: chữ nhỏ ở góc trên, nút Đóng là nút chính | 6A: "Chưa có cookie nào" + gợi ý ở giữa; Đóng là nút phụ |
| 7 | Thanh bên: tên loại bị cắt vì chừa chỗ cho nút +/⋯ đang ẩn | Hai nút nổi trên mép phải, chỉ hiện khi rê chuột/focus; số đếm sát lề phải |
| 8 | Menu chuột phải thanh bên (Mở, Sửa, Xóa) khác menu ⋯ của bảng | Cùng danh sách `account-menu.ts`: Bật, Đi tới, Sửa, Đóng tab, Bật/Tắt luôn chạy, Xóa |
| 9 | Bảng tài khoản ở 1280 tràn từ cột Proxy | 9A: cột mặc định hẹp hơn, thấy tới Trạng thái và Luôn chạy. Cookie, RAM, ⋯ vẫn phải cuộn ngang (chưa ẩn cột nào). Tên proxy dài co lại, chữ "lỗi" luôn hiện |
| 10 | Lệnh MCP một dòng dài, cuộn ngang, nút chép che chữ | Xuống dòng trong khối |
| 11 | Đo RAM: nhãn "Số tab thử" nằm ngang | Nhãn trên, ô dưới; chú thích cách ô một khoảng |
| 12 | Nút "Đóng tab" hàng loạt hiện khi không tài khoản nào đang mở | Chỉ hiện khi có tài khoản đang mở (tương tự "Bật" chỉ hiện khi có tài khoản chưa mở) |
| 13 | Thanh cuộn thanh bên chạy cả qua phần đầu và ô tìm | Chỉ danh sách cuộn (`.sidebar-scroll`) |
| 14 | Ô tìm bị cắt chữ | "Tìm nhanh…" / "Quick search…" |
| 15 | Ba nút chép + mã 2FA bóp thanh địa chỉ còn ~25px (1280), đè lên nó (900) | 15A: một nút "Đăng nhập ▾", mã 2FA và số giây trong menu (chỉ lấy mã khi menu mở); thanh địa chỉ tối thiểu 240px |
| 16 | Menu chuột phải thanh địa chỉ: Esc không đóng, không đi bằng phím | `MenuList`: focus mục đầu, ↑/↓, Esc đóng và trả focus về ô địa chỉ, trang hiện lại |
| 17 | Tab trang co về "Trang …" dù thanh còn trống | Tab rộng 200px, chỉ co khi hết chỗ, tối thiểu 120px |
| 18 | Form báo từng lỗi một | Báo mọi ô sai cùng lúc (`collectFieldErrors`) ở hộp tài khoản, loại tài khoản, proxy |
| 19 | Hộp đổi PIN có khoảng trống lớn | Nguyên nhân: CSS `.security-screen form` (lề 24px) lọt vào form của hộp thoại; giới hạn còn `form:not(.dialog-form)` |
| 20 | Nhật ký MCP trống: chữ nhỏ | Trạng thái trống ở giữa, có gợi ý |

## Lỗi mới lộ ra khi rà soát sau và đã sửa trong đợt

- Hộp proxy: ô đệm cạnh "Giao thức" làm lưới lệch hàng (đặt ô đệm chiếm đủ 3 hàng).
- Cột Proxy hẹp làm mất chữ "lỗi".
- Menu ⋯ của loại bị các hàng bên dưới đè (dùng `transform` để căn giữa tạo lớp xếp chồng riêng); thêm kiểm tra "menu bị đè" vào `layout-checks.mjs`.
- Form sửa/nhập cookie cũng dùng kiểu ô nhập cũ (chữ đậm); chuyển sang `<Field>`, test chặn kiểu cũ trong mọi hộp thoại.

## Chống lỗi lặp lại

- `scripts/checks/ui-patterns.test.ts` (6 quy tắc, chạy trong `npm test`). Chạy thử trên mã 0.39.0: cả 6 quy tắc đều báo lỗi.
- `scripts/e2e/ui-audit-full.mjs` + `layout-checks.mjs` (10 nhóm kiểm tra bố cục). Chạy thử trên 0.39.0: bắt được mục 3, 7, 15, 19.
- Skill `tabby-ui` và `DESIGN.md`: component bắt buộc, bước rà soát trước/sau, quy ước "sửa một lỗi giao diện thì thêm một kiểm tra".

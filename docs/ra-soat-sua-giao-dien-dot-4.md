# Rà soát sửa giao diện đợt 4 (bản 0.40.0 → bản sửa)

Ngày 2026-12-22. Chủ dự án chọn "ok. làm theo đề xuất" (6A 7A 9A 14A 20A). Kế hoạch: `docs/plans/sua-giao-dien-dot-4.md`. Ảnh cặp trước/sau (trái: 0.40.0, phải: bản sửa): `docs/screenshots/sua-giao-dien-dot-4/`.

Kịch bản cũ `ui-audit-full.mjs` báo đạt trên 0.40.0 vì không đi qua các trạng thái lỗi. Đợt này thêm `scripts/e2e/ui-audit-states.mjs` (4 nhóm `list`, `tables`, `page`, `settings`, chạy song song được): danh sách 60 tài khoản, menu ở hàng cuối, chọn nhiều, sửa trong ô, cookie thật, trang không tải được, cài đặt chưa lưu, sai PIN. Kết quả bản sửa: cả hai kịch bản đạt (kịch bản cũ chạy cả tiếng Việt và tiếng Anh, 1280 và 900; kịch bản mới chạy tiếng Việt).

## Các mục và cách sửa

| # | Lỗi ở 0.40.0 | Đã sửa |
|---|---|---|
| 1 | Menu của hàng cuối bị cắt | Menu nổi (`floating.ts`), tự lật lên trên |
| 2 | Bảng lọc thanh bên bị cắt mép trái | Nổi, nằm trọn trong thanh bên |
| 3 | Trang không tải được để trắng | Trang lỗi nói lý do, có Thử lại, theo ngôn ngữ app (`load-error-page.ts`) |
| 4 | Sai PIN mất con trỏ, chữ báo lỗi màu xám | Con trỏ về ô đầu, chữ đỏ |
| 5 | Ctrl+K: chuột đứng yên cướp mục đang chọn | Chỉ tính khi chuột thật sự di chuyển |
| 6 | Xóa cả tài khoản đang bị bộ lọc ẩn | Chỉ đếm và xóa tài khoản đang hiện (6A) |
| 7 | Chuột phải khi chọn nhiều chỉ tác dụng lên một | Tác dụng lên cả nhóm, ghi rõ số lượng (7A) |
| 8 | Esc/X ở form cookie đóng cả hộp | Lùi về danh sách |
| 9 | "Đã lưu" nằm khuất, rời mục mất thay đổi | "Đã lưu" cạnh nút Lưu; chưa lưu thì hỏi (9A). Áp dụng cho cả mục MCP |
| 10 | Ô sai viền xám, báo từng lỗi | Viền đỏ, báo mọi lỗi, con trỏ nhảy tới ô sai đầu tiên |
| 11 | Hộp đổi PIN lệch 29px | Căn giữa |
| 12 | Menu Xuất cookie giống chồng nút | Căn trái, không viền |
| 13 | Chưa có tài khoản mà báo "không khớp bộ lọc" | "Chưa có tài khoản nào" và gợi ý |
| 14 | "Bỏ chọn tất cả" dễ nhầm | "Xóa bộ lọc" (14A) |
| 15 | Chữ dính viền (ô nhiều dòng, lỗi cổng MCP, Đo RAM) | Có lề |
| 16 | Cỡ 900: "Không an toàn" bóp địa chỉ | Chỉ hiện dấu cảnh báo |
| 17 | Tên ở thanh bên bị cắt sớm | Dùng hết chỗ, rê chuột thấy tên đầy đủ |
| 18 | Chữ sai ("anh", "của chúng" cho 1 tài khoản) | Sửa chữ |
| 19 | Cột Thao tác | Bỏ ở cả hai màn, thay bằng chuột phải |
| 20 | Sửa phải mở hộp | Sửa ngay trong ô (20A) |
| 21 | Chọn bằng ô tick | Chọn hàng như thanh bên; thêm ↑/↓ và Delete cho cả thanh bên |

Góp ý trong lúc làm: menu Xuất cookie căn trái; ô PIN chưa có số thì bấm ô nào con trỏ cũng về ô trống đầu tiên.

## Lỗi lộ ra khi rà soát sau và đã sửa trong đợt

- Ô sai đang có con trỏ vẫn viền xanh (luật `:focus` thắng luật lỗi).
- Chú thích ở Đo RAM vẫn dính phần trên.
- Thanh "Đã chọn N" ở trên bảng làm hàng tụt xuống giữa hai lần bấm của nhấp đúp: chuyển xuống đáy bảng, cao cố định.

## Chống lặp lại

`layout-checks.mjs` thêm: menu/bảng lọc ra ngoài cửa sổ hoặc bị cắt, ô sai không viền đỏ, chữ dính viền, ô PIN lệch, mục menu trông như nút. `ui-patterns.test.ts` chặn cột Thao tác, cột ô chọn và menu không nổi trong vùng cuộn.

## Phần DeepSeek làm

DeepSeek Flash viết 6 file test hồi quy (Task 1–6 của kế hoạch, 34 test) bằng `scripts/ds-task.mjs`; Claude viết code của đợt và soát lại test. Cả 6 task đạt sau 1–2 lần gọi.

| Task | File | Token |
|---|---|---|
| 1 | `PinInput.test.tsx` | 21.231 |
| 2 | `SettingsScreen.dirty.test.tsx` | 31.659 |
| 3 | `CookieDialog.back.test.tsx` | 14.839 |
| 4 | `Sidebar.keys.test.tsx` | 41.269 |
| 5 | `CommandPalette.mouse.test.tsx` | 8.175 |
| 6 | `cells.test.ts` | 30.758 |

Tổng 147.931 token, số dư từ 1,71 xuống 1,68 USD (khoảng 0,03 USD). Một lượt chạy trước đó trên máy chủ dự án đã bị dừng giữa chừng, token của lượt đó không nằm trong bảng.

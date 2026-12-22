# Gộp màn chào vào màn trống

Chủ dự án chọn 2026-12-22: phương án **1A "Màn chào đầy đủ"** (yêu cầu: "Màn hình chào cần gộp nội dung với màn hình trắng hiện tại. Để khi không bật tài khoản nào thì hiện thêm cả nội dung chào nữa").

## Thiết kế

- Vùng chính không có tab đang xem thì **luôn** hiện màn chào (`IntroScreen`): ảnh, nhãn trạng thái, "Chào mừng đến với Tabby", câu giới thiệu, 3 bước. Không còn phân biệt lần đầu mở app: bỏ `intro.ts` và khóa `tabby.introSeen`.
- Nhãn trạng thái (viên bo tròn, có chấm): không có tab nào thì "Chưa mở tài khoản nào", chấm xám; có tab chạy nền thì "Có N tài khoản đang chạy nền", chấm xanh.
- Bỏ hai câu "Bấm đúp vào một tài khoản…" và "Bấm Ctrl+K…" của màn trống cũ: trùng bước 2 và 3.
- Cửa sổ thấp (≤ 700 px): ảnh nhỏ lại để không phải cuộn ở 900×600.

Đã cân nhắc 1B (bản gọn, tiêu đề là trạng thái, bỏ lời chào): chủ dự án không chọn.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test (`IntroScreen.test.tsx`, `App.test.tsx`), nối dây trong file lớn (`App.tsx`, `styles.css`, `i18n/*.json`), bỏ `intro.ts`, chụp ảnh trước/sau, tài liệu, phát hành |
| DeepSeek | Task 1: `IntroScreen.tsx` |

## Task 1: IntroScreen nhận số tài khoản chạy nền

Sửa `src/renderer/src/components/IntroScreen.tsx` (chỉ file này). Đọc: `IntroScreen.test.tsx`. Test: `src/renderer/src/components/IntroScreen.test.tsx`.

- Chữ ký: `export function IntroScreen({ backgroundCount }: { backgroundCount: number })`.
- Thêm nhãn trạng thái giữa ảnh và `<h1>`: `<p className="main-intro-status">`, trong đó có `<span className="main-intro-dot" aria-hidden="true" />` rồi tới chữ. `backgroundCount > 0`: thêm class `running` vào thẻ `<p>`, chữ là `t('main.backgroundTitle', { count: backgroundCount })`. Bằng 0: chữ là `t('main.emptyTitle')`.
- Giữ nguyên phần còn lại (ảnh, h1, câu giới thiệu, 3 bước, `aria-labelledby`).
- Sửa chú thích đầu hàm: màn này hiện mỗi khi vùng chính không có tab đang xem, không chỉ lần đầu mở app.

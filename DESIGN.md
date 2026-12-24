---
name: Tabby
description: Design system "Than chì" — thanh bên tối, nội dung sáng, một màu nhấn xanh mòng két
colors:
  content-bg: '#f6f8fa'
  surface: '#ffffff'
  surface-hover: '#eef1f4'
  surface-pressed: '#e3e7eb'
  text: '#1f2328'
  text-muted: '#57606a'
  text-disabled: '#8c959f'
  border: '#d0d7de'
  border-subtle: '#e6e8eb'
  accent: '#2f6f69'
  accent-hover: '#285f5a'
  accent-pressed: '#22524e'
  accent-soft: '#e3efed'
  danger: '#b3261e'
  danger-strong: '#c62828'
  success: '#1a7f37'
  warning: '#8a5a00'
  running: '#3fb950'
  ai: '#e08a00'
  ai-soft: '#fff3dc'
  ai-ink: '#7a4a00'
  ai-text: '#1e2126'
  ai-hover: 'rgb(0 0 0 / 12%)'
  sidebar-bg: '#1e2126'
  sidebar-raised: '#2c3038'
  sidebar-input: '#16181c'
  sidebar-border: '#343944'
  sidebar-text: '#e8eaed'
  sidebar-text-muted: '#9aa0aa'
  sidebar-danger: '#ff8a80'
  sidebar-focus: '#6cc3b9'
  sidebar-ai: '#ffb84d'
  quota-week-out: '#e3c000'
  quota-week-out-soft: '#fff6bf'
  quota-week-out-ink: '#6b5a00'
  quota-extra: '#3b7dd8'
  icon-ink: '#f6f8fa'
typography:
  title:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: '22px'
    fontWeight: 600
    lineHeight: 1.2
  heading:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: '18px'
    fontWeight: 600
    lineHeight: 1.2
  section:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: '15px'
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: '13px'
    fontWeight: 400
    lineHeight: 1.4
  caption:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: '12px'
    fontWeight: 400
    lineHeight: 1.4
  label-caps:
    fontFamily: "'Segoe UI Variable Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: '11px'
    fontWeight: 600
    letterSpacing: '0.06em'
rounded:
  xs: '2px'
  sm: '4px'
  md: '6px'
  lg: '10px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '24px'
  '6': '32px'
components:
  button-primary:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.surface}'
    rounded: '{rounded.md}'
    height: '32px'
    padding: '0 12px'
  button-primary-hover:
    backgroundColor: '{colors.accent-hover}'
  button-secondary:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.md}'
    height: '32px'
  button-danger:
    backgroundColor: '{colors.danger-strong}'
    textColor: '{colors.surface}'
    rounded: '{rounded.md}'
    height: '32px'
  input:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.md}'
    height: '32px'
    padding: '0 12px'
  nav-row:
    textColor: '{colors.sidebar-text}'
    rounded: '{rounded.md}'
    height: '30px'
  nav-row-selected:
    backgroundColor: '{colors.accent}'
    textColor: '{colors.surface}'
  palette:
    backgroundColor: '{colors.sidebar-bg}'
    textColor: '{colors.sidebar-text}'
    rounded: '{rounded.lg}'
    width: '600px'
---

# Tabby — design system "Than chì"

Nguồn đúng của giá trị: `:root` trong `src/renderer/src/styles.css` (frontmatter ở trên chép lại để các skill đọc). Trang mẫu mọi thành phần: `docs/design/ui-3/gallery.html` (ảnh `gallery.png`). Hướng được chủ dự án chọn ngày 2026-12-19, bản mẫu ở `docs/design/ui-2/mockups/Chot-*.html`.

## Overview

Bàn làm việc yên tĩnh cho người mở hàng chục tài khoản cả ngày. Khung Tabby tối và lùi lại phía sau, trang web của tài khoản sáng và chiếm gần hết màn hình. Một màu nhấn duy nhất, xanh mòng két, chỉ dùng cho hành động chính và mục đang chọn. Không gradient, không hiệu ứng trang trí, không hoạt ảnh ngoài phản hồi thao tác.

**Quy tắc Một mục sáng.** Trong thanh bên, chỉ tab đang xem có nền màu nhấn; hàng đang chọn chỉ có viền. Người dùng không bao giờ phải đoán mình đang ở tài khoản nào.

**Quy tắc Tìm trước, cuộn sau.** Ctrl+K mở bảng tìm nhanh ở mọi màn: tài khoản (`ID (tên) - tên đăng nhập`), lệnh và mục cài đặt. Danh sách là đường phụ.

## Colors

- **Vùng nội dung (sáng):** nền `content-bg`, bề mặt `surface`, chữ `text` / `text-muted`, viền `border` / `border-subtle`.
- **Thanh bên (tối):** `sidebar-*`. Đặt class `.theme-sidebar` lên vùng tối: nó gán lại các token ngữ nghĩa (`--color-text`, `--color-surface`, ...) nên mọi thành phần bên trong tự đổi màu, không viết CSS riêng cho vùng tối.
- **Nhấn:** `accent` cho nút chính, mục đang chọn, viền focus. `accent-soft` cho nền nhạt (chọn chữ, thông báo thông tin).
- **Trạng thái:** `danger` (chữ lỗi), `danger-strong` (nút xóa), `success`, `warning`, mỗi màu có bản `-soft` làm nền thông báo. `running` là chấm "đang chạy".
- **AI:** `ai` (cam) là màu đặc trưng của AI, dùng cho mọi dấu hiệu AI (điều khiển, chỉ xem, đã dừng) và không dùng việc khác: viền trang, khoanh tab, đầu bảng nổi; `ai-soft`/`ai-ink` là nền và chữ dòng báo, `ai-text` là chữ trên nền cam, `sidebar-ai` là icon trên nền tối.
- **Hạn mức Muse:** `quota-week-out` (vàng) là hết hạn mức tuần nhưng còn token bổ sung, `-soft`/`-ink` là nền và chữ "Hết"; `quota-extra` (xanh dương) là thanh bổ sung. Hết cả hai dùng `danger-strong`. Không dùng cam: cam là của AI.
- **Màu loại tài khoản** do người dùng chọn, chỉ hiện ở ô vuông 8 px đầu hàng (`.type-mark`); không dùng làm nền chữ.
- Tương phản đã kiểm: chữ thường ≥ 4.5:1 trên nền của nó (chữ trắng trên `accent` 5.8:1, `sidebar-text-muted` trên `sidebar-bg` 6.4:1). Viền ô nhập (`.input`, select, textarea) dùng `border-strong` để đạt ≥ 3:1; `border` / `border-subtle` chỉ cho đường kẻ chia vùng. Trong vùng tối, `danger` đổi sang `sidebar-danger` (chữ "Xóa" trong menu thanh bên).

## Typography

Segoe UI Variable (có sẵn trên Windows 11), không tải font ngoài. Cỡ gốc 13 px cho mật độ cao. Thang: 11 (nhãn viết hoa trong thanh bên) / 12 (chú thích, số đếm) / 13 (chữ thường) / 15 (tiêu đề mục) / 18 (tiêu đề hộp thoại, trang) / 22 (tiêu đề lớn, hiếm). Hai độ đậm: 400 và 600 (700 chỉ cho chữ "Tabby"). Số trong bảng dùng `tabular-nums`. Font mono (`--font-mono`) chỉ cho mã, lệnh, đường dẫn.

## Layout

- Bội số 4 px (`--space-1` … `--space-6` = 4, 8, 12, 16, 24, 32).
- Thanh bên rộng 264 px: logo, ô tìm (mở Ctrl+K), "Trình duyệt riêng" (nút +, danh sách phẳng theo số thứ tự), chân: RAM.
- Không có thanh tab ngang. Vùng nội dung: thanh địa chỉ 40 px rồi trang web.
- Cửa sổ nhỏ nhất 900×600: không tràn, không chồng chữ; chữ dài cắt bằng "…".

## Elevation & Depth

Phẳng, phân lớp bằng màu nền. Chỉ hai bóng: `--shadow-menu` (menu, thả xuống) và `--shadow-dialog` (hộp thoại, bảng Ctrl+K). Lớp phủ `--color-overlay` sau hộp thoại; `--color-overlay-lock` (đậm hơn, vẫn thấy mờ phía sau) trên nền của màn khóa.

## Shapes

Bo góc `xs` 2 px (ô vuông màu loại 8 px), `sm` 4 px (ô tích, phím tắt, ô màu), `md` 6 px (nút, ô nhập, hàng, menu), `lg` 10 px (hộp thoại, bảng Ctrl+K). Viền 1 px.

## Components

Class dùng chung trong `styles.css` (mục "Thành phần dùng chung"):

| Thành phần             | Class                                                                                                                                                           | Trạng thái có sẵn                                                   |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Nút                    | `.btn` (phụ), `.btn-primary`, `.btn-danger`, `.btn-ghost`, `.btn-icon`, `.btn-sm`                                                                               | hover, active, `:focus-visible`, `disabled`, `aria-busy` (đang lưu) |
| Ô nhập/chọn/nhiều dòng | `<Field>` (`Field.tsx`) tạo `.field` > `.field-label` (+ `.optional`) + `.input` + `.field-hint` / `.field-error`; thân form `.form-fields`                     | hover, focus, `disabled`, `aria-invalid="true"`                     |
| Ô tích                 | `label.check` > `input[type=checkbox]`                                                                                                                          | checked, disabled                                                   |
| Ô chọn tài khoản       | `AccountPicker`: `.picker-button` (`.picker-id` + `.picker-name`), `.picker-popup` > ô tìm, `.picker-list` > `.picker-group`, `.picker-option`                  | đang chỉ tới, ↑/↓, Enter, Esc                                       |
| Lưu tài khoản          | `SaveAccount`: `.save-account` > `.btn-primary.btn-sm` hoặc `.save-account-done` (✓ Đã lưu #17), `.save-account-error`                                          | đang lưu (`aria-busy`), đã lưu, lỗi                                 |
| Menu                   | `<MenuList>` (`MenuList.tsx`; trong vùng cuộn dùng `floating`, chuột phải dùng `at`) tạo `.menu-list` > `.menu-item` (+ `.menu-item-danger`), `.menu-separator` | hover, focus, ↑/↓, Esc                                              |
| Bảng                   | `table.table`, cột số `.num`                                                                                                                                    | hover hàng                                                          |
| Thông báo              | `.notice` (+ `-success`, `-error`, `-warning`), `role="status"` hoặc `role="alert"`                                                                             |                                                                     |
| Trống / đang tải       | `<EmptyState>` tạo `.empty-state` (+ `.empty-state-title`, `.empty-state-hint`), `.spinner`                                                                     |                                                                     |
| Chữ (i) giải thích     | `<InfoTip label text>` (`components/InfoTip.tsx`): câu giải thích hiện khi di chuột, focus hoặc bấm; dùng cạnh tiêu đề cột, nhãn                                |                                                                     |
| Phím tắt               | `.kbd`                                                                                                                                                          |                                                                     |
| Hàng thanh bên         | `.nav-heading`, `.nav-row` (+ `.nav-row-label`, `.nav-row-meta`, `.sleeping`), `.type-mark`, `.status-dot`, `.tab-pin` (icon luôn chạy)                         | hover, `aria-current="true"` (tab đang xem), `aria-selected`        |
| Hộp thoại              | `Dialog.tsx` (class `.dialog`)                                                                                                                                  |                                                                     |
| Bảng tìm nhanh         | `dialog.palette.theme-sidebar` > `.palette-search`, `.palette-results`, `.palette-footer`                                                                       | mục chọn `aria-selected="true"`                                     |

Icon: SVG nội tuyến, nét 1.4–1.6, 16 px, `stroke="currentColor"`. Không dùng emoji hay ký tự Unicode làm icon ở màn mới.

## Do's and Don'ts

- Làm: chỉ dùng `var(--...)`; mã màu chỉ nằm trong `:root` (test `scripts/checks/styles.test.ts` chặn chỗ khác).
- Làm: mỗi màn tối đa một `.btn-primary`; nút chỉ có icon phải có `aria-label` và `title`.
- Làm: trạng thái luôn có chữ hoặc hình, không chỉ màu (chấm "đang chạy" có `aria-label`, tab ngủ có chữ "ngủ").
- Không: gradient, bóng màu, viền một bên làm điểm nhấn, chữ màu nhấn trên nền tối.
- Không: thêm màu nhấn thứ hai; màu loại tài khoản không được dùng cho nút hay chữ.
- Không: hoạt ảnh trang trí. Chuyển màu nút 120 ms là đủ; `prefers-reduced-motion` làm chậm vòng xoay.

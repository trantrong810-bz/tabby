---
name: Tabby
description: Design system "Navy" — ba theme Hiện đại, Sáng, Tối; một màu navy cố định; nền loang, trang web là một tấm thẻ bo góc
colors:
  shell-base: '#132645'
  sidebar-text: '#fff'
  sidebar-text-muted: 'rgb(255 255 255 / 86%)'
  sidebar-focus: '#fff'
  sidebar-ai: '#ffd699'
  row-on: '#fff'
  row-on-text: '#193b73'
  content-bg: '#f7f8fb'
  surface: '#fff'
  surface-hover: '#edf0f6'
  text: '#14182a'
  text-muted: '#535b73'
  border: '#d8dcea'
  border-strong: '#8089a0'
  accent: '#27529b'
  accent-fill: '#2c5ba9'
  accent-text: '#fff'
  selected: '#d9e9ff'
  danger: '#b3261e'
  danger-strong: '#c62828'
  success: '#187a35'
  warning: '#8a5a00'
  ai-soft: '#fff3dc'
  ai-ink: '#7a4a00'
  quota-week: '#27529b'
  quota-week-low: '#e3c000'
  quota-extra: '#6aa3ee'
  tooltip: '#1f2329'
  tooltip-text: '#fff'
  light-shell-base: '#f3f5f8'
  light-sidebar-text: '#15181e'
  light-sidebar-text-muted: '#4a5260'
  light-sidebar-focus: '#3a5f9e'
  light-sidebar-ai: '#8a5000'
  light-row-on: '#335ca0'
  light-row-on-text: '#fff'
  light-content-bg: '#f7f8fa'
  light-surface: '#fff'
  light-surface-hover: '#eef0f4'
  light-text: '#15181e'
  light-text-muted: '#545c69'
  light-border: '#d8dce3'
  light-border-strong: '#858e9b'
  light-accent: '#15181e'
  light-accent-fill: '#15181e'
  light-accent-text: '#fff'
  light-selected: '#dfecff'
  light-danger: '#b3261e'
  light-danger-strong: '#c62828'
  light-success: '#187a35'
  light-warning: '#8a5a00'
  light-ai-soft: '#fff3dc'
  light-ai-ink: '#7a4a00'
  light-quota-week: '#335ca0'
  light-quota-week-low: '#e3c000'
  light-quota-extra: '#6aa3ee'
  light-tooltip: '#1f2329'
  light-tooltip-text: '#fff'
  dark-shell-base: '#0c0e12'
  dark-sidebar-text: '#f1f3f6'
  dark-sidebar-text-muted: '#bcc3ce'
  dark-sidebar-focus: '#9abffc'
  dark-sidebar-ai: '#ffb84d'
  dark-row-on: '#3862a7'
  dark-row-on-text: '#fff'
  dark-content-bg: '#14171c'
  dark-surface: '#16191f'
  dark-surface-hover: '#242933'
  dark-text: '#eceef2'
  dark-text-muted: '#a5adba'
  dark-border: '#363c48'
  dark-border-strong: '#737c8c'
  dark-accent: '#eceef2'
  dark-accent-fill: '#eceef2'
  dark-accent-text: '#12151a'
  dark-selected: '#24334b'
  dark-danger: '#ff9a90'
  dark-danger-strong: '#ff8a80'
  dark-success: '#6bcf83'
  dark-warning: '#e6b45c'
  dark-ai-soft: '#3b2d14'
  dark-ai-ink: '#ffc879'
  dark-quota-week: '#729fe9'
  dark-quota-week-low: '#e3c000'
  dark-quota-extra: '#4a78c0'
  dark-tooltip: '#e8eaee'
  dark-tooltip-text: '#16181d'
  running: '#3fb950'
  ai: '#e08a00'
  ai-text: '#1e2126'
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
  sm: '6px'
  md: '9px'
  page: '14px'
  lg: '18px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '24px'
  '6': '32px'
components:
  button-primary:
    backgroundColor: '{colors.accent-fill}'
    textColor: '{colors.accent-text}'
    rounded: '{rounded.md}'
    height: '32px'
    padding: '0 12px'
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
    height: '36px'
  nav-row-selected:
    backgroundColor: '{colors.row-on}'
    textColor: '{colors.row-on-text}'
  palette:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.text}'
    rounded: '{rounded.lg}'
    width: '600px'
---

# Tabby — design system "Navy"

Nguồn đúng của giá trị: bốn khối token ở `src/renderer/src/styles/tokens.css` (token chung ở `:root`, màu từng theme ở `[data-theme='modern'|'light'|'dark']`); frontmatter ở trên chép lại để các skill đọc, màu không có tiền tố là theme Hiện đại. Chủ dự án chọn ngày 2026-12-25 (1A, 2A), thay hẳn "Than chì" (2026-12-19). Kế hoạch: `docs/plans/theme.md`. Trang mẫu `docs/design/ui-3/gallery.html` là của "Than chì", chỉ còn để tham khảo cấu trúc class.

## Overview

Bàn làm việc yên tĩnh cho người mở hàng chục tài khoản cả ngày. Khung app là một nền loang navy liền một khối từ thanh bên lên tới thanh tiêu đề; trang web của tài khoản là một tấm thẻ bo góc nổi trên nền đó và chiếm gần hết màn hình. Màu **cố định**, không đổi theo tài khoản hay theo loại.

| Theme               | Khung app              | Nội dung                                                    | Mặc định                             |
| ------------------- | ---------------------- | ----------------------------------------------------------- | ------------------------------------ |
| Hiện đại (`modern`) | navy đậm, chữ trắng    | sáng                                                        | có, kể cả sau khi cập nhật từ bản cũ |
| Sáng (`light`)      | xanh rất nhạt, chữ đen | sáng, nút chính đen                                         |                                      |
| Tối (`dark`)        | gần đen ánh navy       | tối, nút chính trắng; trang web có chế độ tối cũng tối theo |                                      |

"Theo Windows" không phải theme thứ tư: nó chọn Sáng hoặc Tối theo máy.

**Quy tắc Một mục sáng.** Trong thanh bên, chỉ trình duyệt đang xem có nền đặc (`--row-on`); hàng đang chọn chỉ có viền. Người dùng không bao giờ phải đoán mình đang ở tài khoản nào.

**Quy tắc Tìm trước, cuộn sau.** Ctrl+K mở bảng tìm nhanh ở mọi màn: tài khoản (`ID (tên) - tên đăng nhập`), lệnh và mục cài đặt. Danh sách là đường phụ.

## Colors

Hai nhóm token, viết CSS chỉ cần biết mình đang ở nhóm nào:

- **Trên nền loang** (`--shell`): thanh bên, dải tab, thanh địa chỉ, màn chào, tức `.theme-sidebar`, `.toolbar`, `.page-strip`, `.main-intro`. Dùng `--sidebar-*`, `--row-on*` (hàng đang xem), `--field-*` (ô địa chỉ), `--tab-*`, `--art-*` (hình màn chào).
- **Trên thẻ** (`--card-*`): trang quản lý, bảng, hộp thoại, menu. Code dùng tên `--color-*`; một khối gán sẵn `--color-*` về `--card-*`, và vùng nằm trên nền loang gán lại về `--sidebar-*`, nên thành phần dùng chung tự đổi màu theo vùng và theo theme. Menu mở từ thanh bên tự về màu thẻ.
- **Nhấn:** `accent` là chữ và liên kết, `accent-fill` là nền nút chính, `card-focus` là viền focus trong thẻ. Navy gốc `#1f4e9c` dùng cho trang lỗi proxy; các sắc khác chỉnh từ đó theo độ sáng của theme.
- **Trạng thái:** `danger` (chữ lỗi), `danger-strong` (nút xóa), `success`, `warning`, mỗi màu có bản `-soft` làm nền thông báo. `running` là chấm "đang chạy".
- **AI:** `ai` (cam) giống nhau ở mọi theme, dùng cho mọi dấu hiệu AI và không dùng việc khác. `ai-soft`/`ai-ink` là nền và chữ dòng báo, `ai-text` là chữ trên nền cam, `sidebar-ai` là icon trên nền loang, `row-on-ai` là icon trên hàng đang xem.
- **Số đỏ của chuông:** `noti-badge` (nền), `noti-badge-text` (chữ), giống nhau ở mọi theme; chỉ dùng cho số thông báo mới.
- **Chú thích nổi:** `tooltip` (nền), `tooltip-text` (chữ): tối trên theme Hiện đại và Sáng, sáng trên theme Tối để không chìm vào menu.
- **Hạn mức Muse:** `quota-week` là thanh tuần, `quota-week-low` (vàng) là hạn mức tuần còn dưới 20%, `-soft`/`-ink` là nền và chữ "còn …%"; `quota-extra` (xanh dương) là thanh bổ sung. Hết tuần (dù còn bổ sung) và hết cả hai dùng `danger-strong`.
- **Màu loại tài khoản** do người dùng chọn, chỉ hiện ở ô icon của loại; không dùng làm nền chữ và không nhuộm khung app.
- Tương phản: chữ thường từ 4,5:1 trên nền của nó ở cả ba theme, test `scripts/checks/theme-contrast.test.ts` tính từ CSS thật. Viền ô nhập dùng `border-strong`; `border`, `border-subtle` chỉ để chia vùng.
- **Thêm token màu:** khai báo ở **cả ba** khối theme (test báo thiếu), thêm cặp chữ và nền vào test tương phản, ghi vào file này và skill `tabby-ui`.

## Typography

Segoe UI Variable (có sẵn trên Windows 11), không tải font ngoài. Cỡ gốc 13 px cho mật độ cao. Thang: 11 (nhãn viết hoa trong thanh bên) / 12 (chú thích, số đếm) / 13 (chữ thường) / 15 (tiêu đề mục) / 18 (tiêu đề hộp thoại, trang) / 22 (tiêu đề lớn, hiếm). Hai độ đậm: 400 và 600 (700 chỉ cho chữ "Tabby"). Số trong bảng dùng `tabular-nums`. Font mono (`--font-mono`) chỉ cho mã, lệnh, đường dẫn.

## Layout

- Bội số 4 px (`--space-1` … `--space-6` = 4, 8, 12, 16, 24, 32).
- Thanh bên rộng 264 px: logo, ô tìm (mở Ctrl+K), "Trình duyệt riêng" (nút +, danh sách phẳng theo số thứ tự), chân: RAM.
- Vùng nội dung: dải tab trang cao 38 px, cùng hàng với ba nút cửa sổ Windows (thanh tiêu đề ẩn, kéo cửa sổ bằng dải này và đầu thanh bên), thanh địa chỉ, rồi trang web cách mép 10 px.
- Hàng thanh bên cao 36 px cách nhau 2 px, hàng bảng quản lý 40 px (hàng Muse 92 px). Số này có bản trùng trong code (`ROW_HEIGHT`, `TABLE_ROW_HEIGHT`, `TITLE_BAR_HEIGHT`, `PAGE_RADIUS`): sửa thì sửa cả hai chỗ.
- Cửa sổ nhỏ nhất 900×600: không tràn, không chồng chữ; chữ dài cắt bằng "…".

## Elevation & Depth

Ba lớp: nền loang, thẻ nội dung (`--card-shadow`), rồi menu (`--shadow-menu`) và hộp thoại, bảng Ctrl+K (`--shadow-dialog`). Lớp nổi của AI vẽ trong view riêng vừa khít nên dùng bóng nhỏ `--shadow-ai-overlay`; bóng lớn hơn bị cắt thành một ô xám. Lớp phủ `--color-overlay` sau hộp thoại; `--color-overlay-lock` (đậm hơn, vẫn thấy mờ phía sau) trên nền của màn khóa.

## Shapes

Bo góc `xs` 2 px (ô vuông màu loại 8 px), `sm` 6 px (ô tích, phím tắt, ô màu), `md` 9 px (nút, ô nhập, hàng, menu), `page` 14 px (trang web và thẻ nội dung), `lg` 18 px (hộp thoại, bảng Ctrl+K). Viền 1 px.

## Components

Class dùng chung trong `src/renderer/src/styles/components.css`:

| Thành phần             | Class                                                                                                                                                                                                                                                             | Trạng thái có sẵn                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Nút                    | `.btn` (phụ), `.btn-primary`, `.btn-danger`, `.btn-ghost`, `.btn-icon`, `.btn-sm`                                                                                                                                                                                 | hover, active, `:focus-visible`, `disabled`, `aria-busy` (đang lưu)           |
| Ô nhập/chọn/nhiều dòng | `<Field>` (`Field.tsx`) tạo `.field` > `.field-label` (+ `.optional`) + `.input` + `.field-hint` / `.field-error`; thân form `.form-fields`                                                                                                                       | hover, focus, `disabled`, `aria-invalid="true"`                               |
| Ô tích                 | `label.check` > `input[type=checkbox]`                                                                                                                                                                                                                            | checked, disabled                                                             |
| Ô chọn tài khoản       | `AccountPicker`: `.picker-button` (`.picker-id` + `.picker-name`), `.picker-popup` > ô tìm, `.picker-list` > `.picker-group`, `.picker-option`                                                                                                                    | đang chỉ tới, ↑/↓, Enter, Esc                                                 |
| Lưu tài khoản          | `SaveAccount`: `.save-account` > `.btn-primary.btn-sm` có icon loại + "Lưu tài khoản Facebook" (`.save-account-full`, ≤ 1000 px là `.save-account-short`), `.save-account-error`; hỏi bằng `SaveTypeDialog`, `SaveQuestionDialog`                                 | đang lưu (`aria-busy`), lỗi                                                   |
| Tên loại tài khoản     | `<TypeText>` (trong câu dịch, `TYPE_SLOT` ở chỗ tên) hoặc `<TypeName name>`: `.type-text` > `TypeIcon` + tên                                                                                                                                                      | loại không còn thì icon chữ cái                                               |
| Ô mật khẩu             | `<PasswordInput>` tạo `.password-field` > `.input` + `.password-eye`                                                                                                                                                                                              | ẩn, hiện, đang lấy, lỗi                                                       |
| Ô chọn có hình         | `<IconSelect>` (`.icon-select`, ô chọn gốc kiểu `base-select`) với `typeOptions`, `proxyOptions`                                                                                                                                                                  | như ô chọn; `option` hover, focus, đang chọn (✓)                              |
| Menu                   | `<MenuList>` (`MenuList.tsx`; trong vùng cuộn dùng `floating`, chuột phải dùng `at`; mục có `children` mở bảng con `.submenu`) tạo `.menu-list` > `.menu-item` (+ `.menu-item-danger`), `.menu-separator`                                                         | hover, focus, ↑/↓, Esc                                                        |
| Bảng                   | `table.table`, cột số `.num`                                                                                                                                                                                                                                      | hover hàng                                                                    |
| Thông báo              | `.notice` (+ `-success`, `-error`, `-warning`), `role="status"` hoặc `role="alert"`                                                                                                                                                                               |                                                                               |
| Trống / đang tải       | `<EmptyState>` tạo `.empty-state` (+ `.empty-state-title`, `.empty-state-hint`), `.spinner`                                                                                                                                                                       |                                                                               |
| Chữ (i) giải thích     | `<InfoTip label text>` (`components/InfoTip.tsx`): hiện khi di chuột hoặc focus, bấm thì giữ lại tới khi ấn phím bất kỳ hoặc bấm chỗ khác; cạnh tiêu đề cột, nhãn; trong menu dùng `info` của `MenuEntry`                                                         |                                                                               |
| Chú thích nổi          | `<Tooltip id text onClose>` (`components/Tooltip.tsx`): hộp nền tối có mũi nhọn trỏ vào phần tử cha, tự lật khi hết chỗ. Không tự vẽ hộp chú thích khác                                                                                                           |                                                                               |
| Chuông thông báo       | `NotificationPanel`: `.noti-panel` > `.noti-head`, `.noti-tabs`, `.noti-list` > `.noti-row` (+ `.unread`), `.noti-foot`; `AlertGroup`: `.noti-alert` (+ `.noti-alert-warning`); `NotificationIcon`: `.noti-icon` + `.noti-icon-ai`; số đỏ `.activity-badge-alert` | chưa đọc (chữ đậm màu, chấm `.noti-dot` có chữ cho trình đọc màn hình), trống |
| Tiện ích               | `UtilityMenu`: `.utility-menu` > `.utility-grid` > `.utility-app`; `UtilitiesScreen`: `.utility-tabs` > `.utility-tab`, `.utility-panel`; ô icon `.utility-icon` (+ `-sm`, `-lg`); `.utility-loader`                                                              |
| Chọn một trong vài ô   | `<ChoiceGroup>`: `.choices` > `.choice` (+ `.choice-line` khi không có dòng phụ)                                                                                                                                                                                  |
| Phím tắt               | `.kbd`                                                                                                                                                                                                                                                            |                                                                               |
| Hàng thanh bên         | `.nav-heading`, `.nav-row` (+ `.nav-row-label`, `.nav-row-meta`, `.sleeping`), `.type-mark`, `.status-dot`, `.tab-pin` (icon luôn chạy)                                                                                                                           | hover, `aria-current="true"` (tab đang xem), `aria-selected`                  |
| Chọn theme             | `ThemePicker`: `.theme-card` có hình thu nhỏ vẽ bằng token thật của theme đó (`data-theme` trên từng hình)                                                                                                                                                        | đang chọn, focus, lỗi                                                         |
| Hộp thoại              | `Dialog.tsx` (class `.dialog`)                                                                                                                                                                                                                                    |                                                                               |
| Bảng tìm nhanh         | `dialog.palette.theme-sidebar` > `.palette-search`, `.palette-results`, `.palette-footer`                                                                                                                                                                         | mục chọn `aria-selected="true"`                                               |

Icon: SVG nội tuyến, nét 1.4–1.6, 16 px, `stroke="currentColor"`. Không dùng emoji hay ký tự Unicode làm icon ở màn mới.

## Do's and Don'ts

- Làm: chỉ dùng `var(--...)`; mã màu chỉ nằm trong bốn khối token (test `scripts/checks/styles.test.ts` chặn chỗ khác).
- Làm: mỗi màn tối đa một `.btn-primary`; nút chỉ có icon phải có `aria-label` và `title`.
- Làm: trạng thái luôn có chữ hoặc hình, không chỉ màu (chấm "đang chạy" có `aria-label`, tab ngủ có chữ "ngủ").
- Làm: xem mọi màn mới ở cả ba theme trước khi mở PR (`THEME=dark node scripts/e2e/ui-audit-full.mjs`, `scripts/e2e/theme.mjs`).
- Không: gradient ngoài `--shell`, viền một bên làm điểm nhấn, viết màu riêng cho một theme bên ngoài khối token.
- Không: thêm màu nhấn thứ hai, đổi màu khung theo tài khoản; màu loại tài khoản không được dùng cho nút hay chữ.
- Không: hoạt ảnh trang trí. Chuyển màu nút 120 ms là đủ; `prefers-reduced-motion` làm chậm vòng xoay.

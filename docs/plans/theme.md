# Theme Sáng, Tối, Hiện đại

Chủ dự án giao ngày 2026-12-24: "Cho phép setting theme: sáng, tối, hiện đại". Sau bốn vòng bản mẫu chốt màu cố định (không đổi theo tài khoản) và chọn "1A 2A": **1A** xanh navy `#1f4e9c` cho cả ba theme, **2A** cập nhật xong app dùng **Hiện đại**, giao diện "Than chì" cũ được thay hẳn. Một PR, bản minor. Kế hoạch lập lại trên `main` sau khi #92 (0.56.0, theo dõi Muse) đã gộp, theo lời chủ dự án: "lên kế hoạch theo code mới nhất, sau khi #92 merged".

## Phạm vi

- **Cài đặt › Chung**: bốn thẻ có hình thu nhỏ: Hiện đại, Sáng, Tối, Theo Windows. Bấm là đổi ngay và nhớ, không cần Lưu. Áp dụng cả màn khóa, hộp thoại, dòng báo và bảng nổi của AI.
- **Theo Windows**: máy để sáng thì dùng Sáng, tối thì dùng Tối, đổi theo ngay khi Windows đổi.
- **Trang web**: Tối thì báo `prefers-color-scheme: dark` cho trang (trang có chế độ tối thì tối theo), Sáng thì báo sáng, Hiện đại và Theo Windows thì theo Windows như trước nay.
- **Khung app**: nền loang màu một mảng, trang web là thẻ nổi bo góc 14 px, hàng thanh bên 36 px, thanh tiêu đề Windows hòa vào app (ba nút cửa sổ vẽ đè góc phải), màn chào có hình các cửa sổ xếp quạt.
- **Viền AI** quanh trang bo góc theo trang: một khung màu nằm dưới trang, thò ra 3 px. Toàn màn hình thì vẫn là bốn thanh như cũ.
- **Cột Muse của 0.56.0** (Hạn mức, Video, Tác vụ, dòng "Cookie tốt" / "Hết đăng nhập") đọc rõ ở cả ba theme. Nghĩa màu giữ nguyên: vàng là hết tuần còn bổ sung, đỏ là hết cả hai, xanh dương là bổ sung, cam chỉ của AI. Theme Sáng và Tối có màu nhấn đen/trắng nên thanh Tuần dùng xanh navy riêng (`--color-quota-week`), không theo `--color-accent`.
- Icon loại tài khoản giữ màu người dùng đặt.
- Ngoài phạm vi: tự chọn màu nhấn, theme riêng từng tài khoản, tối hóa trang web không có chế độ tối.

## Cách làm

- `src/shared/theme.ts`: lựa chọn, theme đang hiện, kiểm tra đầu vào, màu nút cửa sổ. Khóa `theme` trong bảng `settings`; không có thì `modern`, nên không cần migration.
- `src/main/theme.ts` (`ThemeController`) giữ lựa chọn, đặt `nativeTheme.themeSource`, báo cho mọi trang giao diện qua sự kiện `theme:changed`.
- CSS: `styles.css` có một khối token cho mỗi theme, chọn bằng thuộc tính `data-theme` (đặt lên `<html>`; đặt lên hình thu nhỏ thì hình dùng đúng màu thật của theme đó). Vùng nằm trên nền loang (`.theme-sidebar`, `.toolbar`, `.page-strip`) gán lại token chữ; menu và hộp nổi mở trong vùng đó gán về token của thẻ.
- **Chiều cao hàng** là số trong code vì hai danh sách chỉ vẽ phần đang thấy: `ROW_HEIGHT` của thanh bên 30 thành 38 (hàng 36 và khe 2), `TABLE_ROW_HEIGHT` 36 thành 40; `MUSE_ROW_HEIGHT` giữ 92. CSS sửa cùng lúc, kiểm bằng cuộn danh sách 1000 tài khoản.
- **Trang ẩn đọc Muse** (`muse-reader.ts`) là một cửa sổ riêng: sự kiện theme chỉ gửi cho trang giao diện của Tabby, không duyệt mọi cửa sổ. Trang đó đọc theo chữ và vai trò, không theo màu, nên Tối không ảnh hưởng; chạy lại `scripts/e2e/theo-doi-muse.mjs` ở theme Tối để chắc.
- Màu chết trong trang lỗi (`proxy-error-page.ts`) đổi sang navy và có bản tối.
- Màn khóa: `theme:get` gọi được khi app đang khóa, `theme:set` thì không.

## Ảnh hưởng MCP

Thêm hai tool ở `manage-tools.ts`: `get_app_theme` và `set_app_theme` (61 thành 63 tool, sửa số ở `scripts/e2e/mcp-toan-quyen.mjs` và CLAUDE.md). Không chạm dữ liệu tài khoản, đổi lại được nên không hỏi duyệt. Sửa `docs/huong-dan-ghi-chu-ai.md`. `MCP_INSTRUCTIONS` không đổi: hai tool tự mô tả đủ và không thuộc việc thao tác trên trang.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, IPC, preload, cửa sổ, `styles.css` (103 KB), nối dây `index.ts` (53 KB) và `tabs.ts` (33 KB), tool MCP, i18n, màn chào, ảnh, tài liệu |
| DeepSeek | Task 1: `ThemeController`. Task 2: khung viền AI bo góc. Task 3: ô chọn theme và phần áp theme ở giao diện |

## Task 1: ThemeController

Sửa `src/main/theme.ts`. Đọc: `src/shared/theme.ts`. Test: `src/main/theme.test.ts`.

- Giữ nguyên các interface và chữ ký đang có, viết thân hàm.
- `constructor`: đọc `deps.read()`; `isThemeChoice` sai hoặc null thì dùng `DEFAULT_THEME_CHOICE`. Chưa gọi gì khác.
- `start()`: gọi `apply()`.
- `apply()` (private): gọi `deps.setSource(themeSource(choice))` **trước**, rồi tính `theme = resolveTheme(choice, deps.systemDark())` (hỏi `systemDark` sau khi đặt nguồn, vì `nativeTheme` trả theo nguồn đang đặt), rồi `deps.publish(state)`.
- `set(choice)`: ghi `deps.write(choice)`, `apply()`, trả trạng thái mới.
- `systemChanged()`: chỉ khi `choice === 'system'` và theme tính ra khác theme đang có thì cập nhật và `deps.publish(state)`; không gọi `setSource`.
- `state()`: trả `{ choice, theme }`.

## Task 2: Khung viền AI bo góc

Sửa `src/main/ai-overlay.ts`. Test: `src/main/ai-overlay.test.ts`.

- `AI_LAYERS` thêm `'frame'` ở **đầu** danh sách. `AiOverlayInput` thêm `rounded: boolean` (chú thích: "Trang bo góc: viền là một khung nằm dưới trang; không thì bốn thanh trên trang."), trạng thái ban đầu `false`, `update` nhận như các trường khác.
- `layoutAiOverlay`: `mark` là `control` hoặc `view` và `rounded` thì chỉ có `out.frame`, là `page` nới ra mỗi cạnh `BORDER_WIDTH[mark]` px, làm tròn như các lớp khác; không có `top`, `bottom`, `left`, `right`. Không `rounded` thì giữ bốn thanh như cũ.
- `raise()` và `apply()` giữ nguyên. Giữ nguyên mọi chú thích.

## Task 3: Ô chọn theme

Sửa `src/renderer/src/theme.ts`, `src/renderer/src/components/ThemePicker.tsx`. Đọc: `src/shared/theme.ts`, `src/renderer/src/hooks/useAiActivity.ts`, `.claude/skills/tabby-ui/SKILL.md`. Test: `src/renderer/src/theme.test.ts`, `src/renderer/src/components/ThemePicker.test.tsx`.

- `applyTheme(theme)`: đặt `document.documentElement.dataset.theme`.
- `startTheme()`: đăng ký `window.api.onThemeChanged` để áp `state.theme`; gọi `window.api.getTheme()` rồi áp; lỗi thì áp `DEFAULT_THEME`. Sự kiện tới trước khi `getTheme` trả về thì kết quả của `getTheme` không được đè lên. Trả promise xong khi đã áp lần đầu, không bao giờ reject.
- `ThemePicker`: `<fieldset className="theme-picker">` với `<legend className="field-label">` là `t('theme.label')`, rồi `<div className="theme-cards">` có một `<label className="theme-card">` cho mỗi phần tử của `THEME_CHOICES`, thêm class `selected` khi đang chọn.
- Trong thẻ, theo thứ tự: `<ThemePreview choice={choice} />`, rồi `<span className="theme-card-name">` chứa `<input type="radio" name="theme" value={choice} checked onChange>` và chữ `t('theme.<choice>')`, rồi `<span className="theme-card-hint">` là `t('theme.<choice>Hint')`. Ô radio có `aria-describedby` tới id của câu gợi ý (dùng `useId`), và `aria-label` là tên theme để tên không gồm câu gợi ý.
- `ThemePreview` (hàm nội bộ): `<span className="theme-preview" aria-hidden="true">` chứa một `<span className="theme-mini" data-theme={theme}>` cho mỗi theme cần vẽ: `modern`, `light`, `dark` vẽ một; `system` vẽ hai, `light` rồi `dark`. Trong `theme-mini`: `<span className="theme-mini-side">` có ba `<span className="theme-mini-row" />` (cái đầu thêm class `on`), rồi `<span className="theme-mini-page">` có ba `<span className="theme-mini-line" />` (cái đầu thêm class `strong`).
- Trạng thái đang chọn: nạp bằng `getTheme`, cập nhật theo `onThemeChanged` (AI cũng đổi được), hủy đăng ký khi unmount; chưa nạp xong thì không thẻ nào được chọn.
- Chọn thẻ: gọi `window.api.setTheme(choice)`, xong thì lấy `choice` trong kết quả làm lựa chọn; lỗi thì hiện `<p className="field-error" role="alert">` với `t('theme.error')` và giữ lựa chọn cũ. Lần chọn sau xóa lỗi cũ.

## Kiểm tra

- Test tương phản mới `scripts/checks/theme-contrast.test.ts`: các cặp chữ và nền chính của cả ba theme từ 4,5:1, gồm token `--color-quota-*`. `styles.test.ts` cho phép mã màu trong các khối theme, vẫn cấm ở chỗ khác.
- E2E: `ui-audit-full.mjs` thêm tùy chọn theme, chạy cả ba theme ở 1280×860 và 900×600, tiếng Việt và tiếng Anh; `dau-hieu-ai.mjs` (viền bo góc), `trang-toan-man-hinh.mjs`, `theo-doi-muse.mjs`, `mcp-toan-quyen.mjs`.
- Chỉ Windows thật mới thấy được: ba nút cửa sổ vẽ đè lên app, kéo cửa sổ bằng dải trên cùng. Ghi rõ trong báo cáo để chủ dự án xem sau khi cập nhật.

## Kết quả

- DeepSeek viết xong cả ba task ở lần chạy đầu: 3.352, 6.903 và 15.137 token, tổng 25.392. Phần còn lại Claude viết như bảng chia việc.
- `ui-audit-full.mjs` ở ba theme không có lỗi bố cục; `theme.mjs`, `dau-hieu-ai.mjs` (Hiện đại, Tối), `theo-doi-muse.mjs` (Tối), `trang-toan-man-hinh.mjs`, `mcp-toan-quyen.mjs` (63 tool) đạt.
- Cuộn bảng 1000 tài khoản, vẽ bằng CPU trên máy chủ thử: trung vị 17 đến 22 ms mỗi khung hình, không có hàng trống.
- Xem ảnh mới thấy và đã sửa: icon chữ cái và robot AI chìm vào hàng đang xem ở nền đặc; bóng của dòng báo và bảng nổi AI bị cắt thành ô xám. Hai kịch bản MCP dùng chung cổng 47821 nên phải chạy lần lượt.

# Phím tắt như Chrome (đợt 1)

Chủ dự án chọn ý 6 trong luồng tìm ý tưởng, 2026-12-25: "Làm đợt 1 trong thread mới". Đã chốt: Ctrl+W chỉ đóng tab trang, không đóng cả trình duyệt riêng. Một PR, bản minor. Cho xem ảnh thanh tìm trước khi phát hành.

## Phạm vi

| Phím | Việc |
|---|---|
| Ctrl+F | Mở thanh tìm chữ trong trang; đang mở thì chọn hết chữ trong ô. Enter / Shift+Enter tới chỗ sau / trước, Esc đóng |
| Ctrl+T | Mở trang chủ thành tab mới, con trỏ ở ô địa chỉ |
| Ctrl+W | Đóng tab đang xem. Tab trang chủ thì không làm gì |
| Ctrl+Tab, Ctrl+Shift+Tab | Tab sau, tab trước, đi vòng |
| Ctrl+Shift+T | Mở lại tab vừa đóng của trình duyệt đang xem, đúng chỗ cũ (nhớ 10 tab, mất khi đóng trình duyệt) |

- Tác dụng ở cả trang web lẫn khung app. Đang ở hộp thoại, màn quản lý, hoặc app đang khóa: không làm gì.
- Đủ 10 tab thì Ctrl+T và Ctrl+Shift+T không làm gì (không đè trang đang xem).
- **Lỗi có sẵn được sửa cùng**: menu mặc định của Electron gắn Ctrl+W với "đóng cửa sổ", nên từ trước tới nay bấm Ctrl+W là **tắt cả Tabby** (thử lại 2026-12-25). Từ giờ Ctrl+W không bao giờ tới menu đó.
- Đang gõ ở ô địa chỉ mà trang tải xong đổi địa chỉ: giữ chữ đang gõ (Ctrl+T rồi gõ ngay thì gặp liên tục).

## Cách làm

- Ctrl+T, W, Tab, Shift+T: `before-input-event` ở mọi trang (`src/main/shortcuts.ts`, `pageShortcut`), như Chrome giữ riêng các phím này. Main báo tên phím qua `app:shortcut`; giao diện biết mình có đang mở hộp thoại không, rồi gọi `runPageShortcut`; main làm và trả con trỏ về trang.
- Ctrl+F: mục ẩn trong menu của app, nên trang được dùng trước. Google Sheets, Docs có ô tìm riêng (chữ vẽ trên canvas, tìm kiểu trình duyệt không thấy) và chặn phím này thì Tabby nhường.
- Tìm: `findInPage` của Electron qua `src/main/page-find.ts`. Thanh tìm là một hàng của khung app nằm trên trang, đẩy trang xuống: trang web vẽ đè lên HTML, lớp nổi riêng tốn khoảng 100 MB RAM.

## Ảnh hưởng MCP

- Thêm `reopen_closed_page` (tổng 64 tool): mở lại tab vừa đóng, kể cả tab AI lỡ đóng. Sửa mô tả `close_page` cho nhắc tới nó.
- Tìm chữ: không thêm tool, AI đã có `find_element` và `wait_for_text`, và đọc được cả trang. `press_key` không có phím Ctrl nên AI không bấm nhầm phím tắt của app.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, IPC, preload, MCP, `tabs.ts`, `index.ts`, `App.tsx` (trên 25 KB), `AddressBar.tsx` (vài dòng), i18n, CSS, e2e, ảnh, tài liệu |
| DeepSeek | Task 1: nhận phím và ngăn nhớ tab vừa đóng. Task 2: tìm trong trang. Task 3: thanh tìm |

## Task 1: Nhận phím tắt và nhớ tab vừa đóng

Sửa `src/main/shortcuts.ts` (thêm thân `pageShortcut`, giữ nguyên hai hàm cũ) và `src/main/closed-pages.ts` (khung có sẵn, giữ nguyên export, chữ ký, chú thích). `PageShortcut` (trong `src/shared/ipc-contract.ts`) là `'newPage' | 'closePage' | 'nextPage' | 'previousPage' | 'reopenPage'`. Test: `shortcuts.test.ts`, `closed-pages.test.ts`.

- `pageShortcut`: chỉ `keyDown`, không Alt. Ctrl hoặc Cmd: `t` → `newPage`, Shift+`t` → `reopenPage`, `w` (không Shift) → `closePage`. Chỉ Ctrl (không Cmd): `Tab` → `nextPage`, Shift+`Tab` → `previousPage`. Chữ hoa hay thường như nhau. Còn lại null.
- `ClosedPages`: mỗi trình duyệt một ngăn xếp, quá `MAX_CLOSED_PAGES` thì bỏ tab đóng lâu nhất.

## Task 2: Tìm chữ trong trang

Sửa `src/main/page-find.ts` (khung có sẵn, giữ nguyên export và chữ ký). Test: `page-find.test.ts`.

- `find(page, text, forward)`: chữ trống thì như `stop()`. Cùng trang và cùng chữ với lần trước: `findInPage(text, { forward, findNext: false })`. Khác chữ hoặc khác trang: phiên mới `{ forward, findNext: true }`; khác trang thì dừng ở trang cũ trước (`stopFindInPage('clearSelection')`, gỡ listener), rồi nghe `found-in-page` và `did-navigate` ở trang mới (mỗi trang chỉ gắn một lần).
- `found-in-page`: bỏ qua khi `finalUpdate` là false hoặc `requestId` khác số mà lần `findInPage` cuối trả về. Còn lại `publish({ matches, active: activeMatchOrdinal })`.
- `did-navigate`: trang đã đổi, `publish(null)`; lần `find` kế tiếp là phiên mới dù cùng chữ.
- `stop()`: gỡ listener, `stopFindInPage('keepSelection')` nếu trang chưa bị hủy, `publish(null)`. Chưa tìm gì thì không làm gì. Trang đã hủy (`isDestroyed()`) thì không gọi `stopFindInPage` ở bất cứ đâu.

## Task 3: Thanh tìm

Sửa `src/renderer/src/components/FindBar.tsx` (khung có sẵn). Dùng `SearchIcon`, `CloseIcon`, `ChevronUpIcon`, `ChevronDownIcon` của `icons.tsx`. Test: `FindBar.test.tsx`.

- `<div role="search" aria-label={t('find.label')} className="toolbar find-bar">` gồm: `<div className="find-field">` chứa `SearchIcon`, `<input type="text" className="input find-input" aria-label={t('find.input')} placeholder={t('find.input')} autoComplete="off" spellCheck={false}>`, `<span role="status" className="find-count">`; rồi ba nút `btn btn-icon btn-sm` có `aria-label` và `title`: `find.previous`, `find.next`, `find.close`.
- Chữ trong ô là state của component. Đổi chữ: `onFind(text, true)` ngay. Enter: `onFind(text, true)`, Shift+Enter: `onFind(text, false)`; bỏ qua Enter khi ô trống hoặc đang gõ dở bằng bộ gõ (`event.nativeEvent.isComposing`). Esc (`preventDefault`): `onClose()`.
- Lúc hiện ra và mỗi khi `focusSignal` đổi: focus ô nhập và chọn hết chữ.
- Số đếm: ô trống hoặc `result` null thì để trống; `matches` 0 thì `t('find.none')` và span thêm class `none`; còn lại `t('find.count', { active, matches })`.
- Hai nút trước, sau: `disabled` khi `result` null hoặc `matches` 0; bấm thì gọi `onFind` như Shift+Enter, Enter, và giữ con trỏ trong ô nhập (`onMouseDown` chặn mặc định).

## Kết quả

DeepSeek: task 1 4.109 token, task 2 7.450, task 3 12.670, mỗi task một lần gọi, tổng 24.229. E2E `scripts/e2e/phim-tat-chrome.mjs` bấm phím thật, 27/27 ở cả ba theme và ở 900×600 tiếng Anh. Hai lỗi chỉ e2e mới thấy, đã sửa: preload chỉ cho qua hai tên phím cũ; trang mới giành con trỏ lúc bắt đầu tải nên chữ gõ sau Ctrl+T rơi vào trang.

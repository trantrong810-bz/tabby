# Dấu hiệu AI đang dùng tab, và nút Dừng AI

Chủ dự án giao ngày 2026-12-24: "Cần có dấu hiệu để biết AI đang control, ở tổng và ở trong 1 tab"; "giống Teamviewer hiện khi desktop được control"; "Thanh bên: có thêm biểu tượng AI đứng đằng trước nút xanh"; "Trên thanh tab, tab nào đang được control thì tab đó được khoanh"; "Cho dòng AI đang điều khiển vào vị trí top middle". Chọn 1B (chỉ trong cửa sổ Tabby), 2A, 3A (AI chỉ đọc hoặc chụp ảnh cũng tính). Duyệt ảnh mẫu rồi mới làm. Một PR, bản minor.

## Phạm vi

- **Bảng nổi** góc dưới phải, thấy ở mọi màn: các tab AI đang dùng, đang làm gì, nút Dừng từng tab và mọi tab; thu nhỏ, kéo đi chỗ khác được; bấm tên thì tới tab đó. Tự hiện, tự ẩn; còn tab bị dừng thì vẫn hiện. Trang đang phủ kín màn hình thì ẩn.
- **Thanh bên**: một icon robot trước chấm xanh cho mọi trạng thái: luôn màu cam, đã dừng thì mờ. Chủ dự án sửa sau khi xem ảnh thật: "Chỉ dùng 1 loại icon duy nhất về AI", "Cần có màu đặc trưng cho AI, dùng màu cam như hiện tại. Từ icon, khung khoanh…".
- **Thanh tab trang**: khoanh đúng trang AI dùng, kể cả khi đang xem trang khác.
- **Trong trang**: viền quanh trang và dòng báo ở giữa phía trên, nổi trên trang (trang không bị đẩy hay đổi cỡ).
- Dấu hiệu ở lại 10 giây sau lệnh cuối. Đã điều khiển thì trong cùng đợt vẫn là "điều khiển" dù lệnh sau chỉ đọc.
- **Dừng AI**: mọi lệnh AI gửi tới tab đó bị từ chối có lý do, lệnh đang chạy bị ngắt; AI không tự bật lại được. Giữ tới khi người dùng cho tiếp tục hoặc tắt Tabby. "Dừng AI ở mọi tab" chặn cả tab AI định mở thêm.
- Ngoài phạm vi: dấu hiệu ngoài cửa sổ Tabby, thao tác trong iframe, kéo thả.

## Cách làm

- `src/main/mcp/activity.ts` giữ trạng thái; `callTool` là cửa duy nhất của mọi tool nên chặn và ngắt ở đó; `openTab`/`controllableTab` báo AI đang làm gì.
- Trang web vẽ trên HTML, nên viền là 4 `View` màu, dòng báo và bảng nổi là hai trang giao diện nhỏ (`#ai-pill`, `#ai-panel`) đặt trên trang, dưới lớp khóa. Chỉ tạo khi AI dùng lần đầu. `capturePage` chụp riêng trang nên ảnh cho AI không dính viền. `View` trơn bị trang web phủ mất, phải `setBackgroundBlur(1)` để có lớp vẽ riêng.
- Hai trang giao diện nhỏ tốn khoảng 200 MB RAM (đo trên cloud), nên AI nghỉ 1 phút thì đóng, lần sau tạo lại.
- Ảnh app thật trước/sau: `docs/screenshots/dau-hieu-ai/`. Thử bằng `scripts/e2e/dau-hieu-ai.mjs` (`IDLE=1` để thử cả việc trả RAM).

## Ảnh hưởng MCP

- Không thêm, không bỏ tool. Mọi tool nhận `account_id`, `to_account_id`, `account_ids` (và `delete_account_type`, `open_blank_browser`) bị từ chối khi người dùng đã dừng AI ở tab đó. Không có tool cho AI tự tiếp tục.
- `list_tabs` thêm `stopped_by_user: true`; `MCP_INSTRUCTIONS` thêm một dòng về việc bị dừng. Sửa `docs/huong-dan-muse-ai.md`.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, kiểu và IPC (`src/shared`, preload, `ipc.ts`), `src/main/mcp/*`, nối dây `index.ts`, `tabs.ts`, `App.tsx`, `Sidebar.tsx` (trên 25 KB), i18n, CSS, icon, ảnh, tài liệu |
| DeepSeek | Task 1: vị trí và xếp lớp trên trang. Task 2: bảng nổi, dòng báo, icon. Task 3: khoanh tab trang, trang lớp nổi |

## Task 1: Vị trí và xếp lớp trên trang web

Sửa `src/main/ai-overlay.ts` (khung và kiểu đã có, giữ nguyên các export). Test: `src/main/ai-overlay.test.ts`.

- `layoutAiOverlay(input)`: hàm thuần, trả vùng của từng lớp cần hiện (lớp không có trong kết quả thì ẩn). Mọi số làm tròn số nguyên.
- Viền (`top`, `bottom`, `left`, `right`): chỉ khi có `page` và `mark` là `control` (dày 3) hoặc `view` (dày 2). `top`/`bottom` rộng hết trang; `left`/`right` nằm giữa hai cạnh đó (không chồng góc).
- `pill`: khi có `page` và `mark` khác null; giữa theo chiều ngang của trang, sát mép trên của trang (`y = page.y`); rộng không quá `page.width`.
- `panel`: khi `input.panel`; góc dưới phải của `window`, dịch theo `panelOffset`: `x = window.width - width + offset.x`, `y = window.height - height - (raised ? PANEL_RAISE : 0) + offset.y`; luôn nằm trọn trong cửa sổ (kẹp về 0 khi cửa sổ nhỏ hơn bảng).
- Lớp `AiOverlay`: giữ `input` hiện tại, bắt đầu không hiện gì. `update(patch)` gộp vào input rồi áp; `setSize(part, size)` đổi `pillSize`/`panelSize` rồi áp; `movePanel(dx, dy)` cộng vào `panelOffset` **sau khi kẹp**: offset lưu lại phải đúng vị trí đang hiện (kéo quá mép rồi kéo ngược lại thì bảng đi theo ngay).
- Áp: lớp mới cần hiện thì `add` rồi `setBounds`; đang hiện mà vùng đổi thì chỉ `setBounds`; vùng không đổi thì không gọi gì; không cần nữa thì `remove`. (Lúc giao có thêm `setBorder(mark)` để đổi màu viền; đã bỏ khi mọi dấu hiệu dùng một màu cam.)
- Thứ tự `add` luôn theo `AI_LAYERS` (viền, dòng báo, bảng). `raise()`: `remove` rồi `add` lại mọi lớp đang hiện theo thứ tự đó (gọi khi có trang mới chèn lên trên); không đổi vùng.

## Task 2: Bảng nổi, dòng báo, icon trạng thái

Sửa `src/renderer/src/components/AiPanel.tsx`, `src/renderer/src/components/AiPill.tsx`, `src/renderer/src/components/AiMark.tsx`, `src/renderer/src/ai-text.ts` (khung và props đã có). Đọc: `src/renderer/src/components/icons.tsx`. Test: `AiPanel.test.tsx`, `AiPill.test.tsx`, `ai-text.test.ts`.

- `ai-text.ts`: `aiState(tab)`: `'stopped'` nếu `stopped`, còn lại là `tab.kind`. `aiName(t, tab)`: `tab.name`, trống thì `t('sidebar.blank')`. `aiActionText(t, tab, long)`: đã dừng → `t('ai.stopped')`; `long` và có `target` và action là `type`, `click` hoặc `wait` → `t('ai.actionOn.<action>', { target })`; còn lại `t('ai.action.<action>')`.
- `AiMark({ state })`: `<span className={'ai-mark ' + state} role="img" aria-label title>`; nhãn `t('ai.state.<state>')`; icon: control → `RobotIcon`, view → `EyeIcon`, stopped → `StopIcon` (từ `./icons`).
- `AiPill`: `<div className={'ai-pill ' + state} role="status">`: `<AiMark>`, `<b>` với `t('ai.pill.<state>')`, khi chưa dừng thêm `<span className="ai-pill-action">` với `aiActionText(…, true)`; nút `btn btn-sm`: đang chạy `t('ai.stopTab')` → `onStop`, đã dừng `t('ai.resumeTab')` → `onResume`.
- `AiPanel`: `running` là số tab chưa dừng. Khung `<section className="ai-panel" aria-label={t('ai.panel')}>`, thêm class `stopped` khi `running === 0`, thêm `collapsed` khi thu nhỏ. Đầu bảng `<div className="ai-panel-head">`: `<AiMark>` (control, hoặc view khi mọi tab đang chạy đều chỉ xem, hoặc stopped khi `running === 0`), `<span className="ai-panel-title" role="status">` với `t('ai.using', { count: running })` hoặc `t('ai.stoppedCount', { count })`, nút `ai-panel-toggle` (`aria-expanded`, nhãn và `title` là `t('ai.collapse')`/`t('ai.expand')`, `<ChevronDownIcon />`).
- Kéo: `pointerdown` nút trái trên đầu bảng (không phải trên nút) thì `setPointerCapture?.(pointerId)` và nhớ `screenX/screenY`; `pointermove` khi đang kéo gọi `onMove(dx, dy)` với chênh lệch so với lần trước rồi nhớ lại; `pointerup`/`pointercancel` thì thôi.
- Chưa thu nhỏ: `<ul className="ai-panel-list">`, mỗi tab một `<li className="ai-panel-row">`: `<AiMark>`; nút `ai-panel-go` (bấm → `onOpen(browserId)`, `title` là tên) chứa `<span className="ai-panel-name">` tên và `<span className="ai-panel-action">` `aiActionText(…, false)`; nút `btn btn-sm` chữ `t('ai.stop')`/`t('ai.resume')` với `aria-label` là `t('ai.stopName', { name })`/`t('ai.resumeName', { name })`. Cuối bảng: nút `btn ai-panel-all`: `running > 0` → `t('ai.stopAll')`/`onStopAll`, còn lại `t('ai.resumeAll')`/`onResumeAll`.

## Task 3: Khoanh tab trang và trang của lớp nổi

Sửa `src/renderer/src/components/PageStrip.tsx`, `src/renderer/src/AiOverlayApp.tsx`, `src/renderer/src/hooks/useAiActivity.ts`. Đọc: `src/renderer/src/components/AiMark.tsx`, `src/renderer/src/components/AiPanel.tsx`, `src/renderer/src/components/AiPill.tsx`, `src/renderer/src/ai-text.ts`, `src/renderer/src/hooks/useTabs.ts`. Test: `PageStrip.test.tsx`, `AiOverlayApp.test.tsx`.

- `PageStrip` nhận thêm `ai?: AiTabActivity | null`: trang có `id === ai.pageId` và `ai` chưa dừng thì thẻ `page-tab` thêm class `ai-control` hoặc `ai-view`, và `<AiMark state={…} />` đứng đầu thẻ, trước nút tab. Không đổi gì khác, giữ nguyên chú thích.
- `useAiActivity()`: như `useTabs`, dùng `window.api.getAiActivity()` và `window.api.onAiActivity`; ban đầu `{ tabs: [], shownId: null }`.
- `AiOverlayApp({ part })`: gắn class `ai-overlay` lên `document.documentElement` (gỡ khi unmount). Bọc trong `<div className={'ai-overlay-box ' + part} ref>`; `ResizeObserver` theo dõi hộp này và gọi `window.api.setAiOverlaySize(part, { width, height })` bằng `getBoundingClientRect`, làm tròn lên, bỏ qua khi một chiều bằng 0; dọn khi unmount.
- `part === 'panel'`: vẽ `<AiPanel>` khi có tab; `onStop(id)` → `window.api.stopAi([id])`, `onStopAll` → `stopAi(null)`, tương tự `resumeAi`; `onOpen` → `goToAiTab(id)`; `onMove` → `moveAiPanel(dx, dy)`. `part === 'pill'`: vẽ `<AiPill>` cho tab có `browserId === shownId`, không có thì không vẽ. Mọi lời gọi: `void …catch(() => undefined)`.
- Đổi ngôn ngữ ở cửa sổ chính: nghe `storage` của `window`, `key === LANGUAGE_STORAGE_KEY` và `newValue` là `'vi'` hoặc `'en'` thì `void i18n.changeLanguage(newValue)`.

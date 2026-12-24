# Theo dõi tài khoản Muse ở Quản lý tài khoản

Chủ dự án duyệt ảnh mẫu 2026-12-24/25: kiểu bảng 1A (đủ như ảnh mẫu, hàng Muse cao), video 1A (Tabby nhớ danh sách Library và đếm video mới), đọc lại 2A (tự đọc khi tài khoản đang mở, sau mỗi lần AI tạo video, hoặc chuột phải), màu 3A; tác vụ 2B (chỉ lần AI làm qua Tabby). Màu "hết tuần, còn bổ sung" đổi từ cam sang **vàng**, vì cam đã là màu riêng của AI. "Cột cookie vẫn cần click vào hiện ra dialog như trước". "Nghỉ tới…" hoãn. Một PR, bản minor.

## Phạm vi

- Cột **Hạn mức**, **Video**, **Tác vụ** sau cột Proxy; chỉ hiện khi có tài khoản muse.ai; loại khác ghi "Không có". Cột **Cookie** của Muse thêm dòng "Cookie tốt" / "Hết đăng nhập"; nút số cookie và nút chép giữ nguyên.
- Hàng Muse cao, hàng loại khác giữ nguyên chiều cao.
- Tabby đọc ở một trang ẩn dùng đúng phiên và proxy của tài khoản, từng tài khoản một, xong thì đóng. Chỉ xem, không bấm gì ngoài mở Settings. Trang đổi giao diện thì ghi "Không đọc được" và giữ số cũ, không đoán.
- Không phải AI làm nên không hiện dấu hiệu AI.

## Cách làm

- `src/shared/muse.ts` nhận loại muse.ai theo trang chủ. Bảng `muse_quota`, `muse_videos`, `muse_tasks` (migration 19; không dùng tên `muse_usage` vì bản thử PR #54 đã tạo).
- `muse-reader.ts` (trang ẩn, DOM) → `muse-watcher.ts` (hàng đợi, lúc nào đọc) → `muse-parse.ts` → `muse-store.ts` → IPC `muse:*` → bảng.

- Trang ẩn là cửa sổ không hiện, vẽ vào bộ nhớ (`offscreen`). Thử 2026-12-25: `WebContentsView` không gắn vào cửa sổ chỉ chạy đúng một khung hình, mà muse.ai chỉ dựng trang khi có vẽ, nên trống mãi; tab thật cũng trống khi Tabby bị cửa sổ khác che.
- Trang thật (tài khoản #3, chỉ xem): nút `Settings` mở menu có mục "Settings Ctrl+,", hộp mở thẳng General có hai `role=progressbar`, `aria-valuenow` là phần trăm **đã dùng**, khối cha chứa đủ chữ.
- Library thật: lưới chỉ có ảnh (`button[data-testid*="media"]:has(img)`), không có tên hay ngày. Mở xem video đầu tiên thì có dải `button[aria-label^="View "]` kèm tên file, mới nhất trước, giữ nguyên sau khi tải lại: dùng tên file làm khóa. Library chỉ có video người dùng yêu cầu; video Muse tự gửi trong khung chat không có ở đó nên không đếm. Chưa thấy Library trống trông ra sao, và chưa biết khi nhiều video có phải cuộn thêm không.

## Ảnh hưởng MCP

- Thêm `get_muse_usage` (số đã lưu), `refresh_muse_usage` (đọc lại ngay), `report_muse_result` (AI báo tạo xong hay lỗi). `MCP_INSTRUCTIONS` và `docs/huong-dan-muse-ai.md` nhắc AI báo kết quả.
- Không tool nào trả tên đăng nhập, cookie. Tab bị người dùng Dừng AI thì cả ba tool bị từ chối (có `account_id`).

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, migration, IPC, preload, đọc trang `muse-reader.ts` (dùng phiên đăng nhập), MCP, nối dây `index.ts`, `AccountsTable.tsx`, `AccountsScreen.tsx` (trên 25 KB), i18n, CSS, ảnh, tài liệu |
| DeepSeek | Task 1: đọc chữ và lưu số. Task 2: hàng đợi đọc. Task 3: chữ, trạng thái và vị trí hàng cao thấp. Task 4: các ô trong bảng |

## Task 1: Đọc chữ hạn mức và lưu số liệu

Sửa `src/main/muse-parse.ts`, `src/main/muse-store.ts` (khung có sẵn, giữ nguyên export, chữ ký và chú thích đầu file). Đọc `src/main/db.ts` (bảng `muse_*`), `src/shared/types.ts`. Test: `muse-parse.test.ts`, `muse-store.test.ts`.

- `parseTokens`: số trước chữ `token`/`tokens` (không phân biệt hoa thường), dấu phẩy phân cách nghìn, hậu tố K/M/B/T; không có thì null.
- `parseResetDate`: chỉ xét phần sau chữ `resets`. `today`, `tomorrow`, hoặc tên tháng tiếng Anh (ngắn hay đủ) + ngày, có thể kèm năm. Không có năm: lấy năm của `now`; nếu ngày đó đã qua quá 7 ngày thì lấy năm sau. Ngày không có thật (Feb 31) thì null. Trả `YYYY-MM-DD` theo giờ máy (không dùng `toISOString`).
- `parseQuota`: thanh tuần là thanh có `text` chứa `weekly` (không phân biệt hoa thường); thanh bổ sung là thanh có `name` hoặc `text` chứa `additional`. Phần trăm: `N% used` trong `text`, không có thì `percent`; kẹp 0–100. Không có thanh tuần, hoặc không biết phần trăm tuần: null. `extraLeft` = `parseTokens(text)` của thanh bổ sung.
- `newVideoKeys`: các khóa đứng trước khóa đã biết đầu tiên trong danh sách, bỏ trùng, giữ thứ tự.
- `MuseStore`: câu lệnh SQL có tham số, `INSERT … ON CONFLICT(account_id) DO UPDATE`. `saveQuota` ghi số + `read_at`, xóa `error`, không đụng `counting_since`. `saveError` chỉ đổi `error`. `quota` trong `usage` là null khi `read_at` null. `saveVideos` trong một transaction (`BEGIN`/`COMMIT`, lỗi thì `ROLLBACK`): lần đầu (`counting_since` null) đặt `counting_since` và ghi mọi khóa `counted = 0`; lần sau ghi khóa mới theo `newVideoKeys` với `counted = 1`, khóa lạ còn lại `counted = 0`; khóa đã có thì giữ nguyên. `videosToday`: `counted = 1` và `seen_at` từ 0 giờ hôm nay giờ máy; `videosDay`: từ `now` trừ 24 giờ. Giờ lưu dạng ISO UTC nên so sánh chuỗi được.

## Task 2: Hàng đợi đọc

Sửa `src/main/muse-watcher.ts` (khung có sẵn, giữ nguyên export và chữ ký). Đọc `muse-parse.ts`, `muse-store.ts`, `src/shared/types.ts`. Test: `muse-watcher.test.ts`.

- Mỗi lúc chỉ một lần `deps.read`. `request(ids)` bỏ id không có trong `accounts()`, bỏ id đang chờ; id đang đọc thì cho chờ thêm một lượt. Mỗi id vừa vào hàng chờ: `publish` với `reading: true`. Rồi chạy tài khoản đầu hàng nếu đang rảnh và không khóa.
- Tới lượt mà tài khoản không còn trong `accounts()` thì bỏ, `readNow` đang chờ nó bị từ chối (`not a Muse account`), chạy tài khoản kế.
- Kết quả `{ error }`: `store.saveError`. Kết quả có `bars`: `videos` khác null thì `store.saveVideos`; `parseQuota(bars, now)` khác null thì `store.saveQuota`, null thì `saveError('unreadable')`. `read` ném lỗi: `saveError('unreadable')`. Tài khoản đã bị xóa trong lúc đọc: không lưu, không publish. Xong thì `publish` số mới rồi chạy tài khoản kế.
- `usage(id)` = `store.usage(id)` + `reading` (đang chờ hoặc đang đọc). `list()`: mọi tài khoản trong `accounts()`, đúng thứ tự.
- `readNow(id)`: từ chối ngay với lỗi `not a Muse account` hoặc `the app is locked`; còn lại vào hàng như `request` và xong khi **lượt đọc bắt đầu sau lúc gọi** kết thúc (đang chờ sẵn thì dùng lượt đó).
- `report(id, done, failed)`: id lạ thì ném `not a Muse account`; `store.addTasks`, rồi `request([id])`, luôn `publish` sau khi cộng số, trả `usage(id)`.
- `tick()` (gọi định kỳ): khóa thì thôi. Tài khoản `open` mà lần **thử** đọc gần nhất (kể cả lỗi) cách từ `AUTO_READ_MS` trở lên, hoặc chưa thử, thì vào hàng **sau** các tài khoản đang chờ. Luôn chạy tiếp hàng đang chờ. Giờ thử ghi trong bộ nhớ lúc bắt đầu đọc.
- Không để promise bị từ chối mà không ai bắt.

## Task 3: Chữ, trạng thái và vị trí hàng

Sửa `src/renderer/src/muse-format.ts`, `src/renderer/src/row-layout.ts` (khung có sẵn, viết ngắn gọn). Đọc `src/renderer/src/test-muse.ts`. Test: `muse-format.test.ts`, `row-layout.test.ts`.

- `formatTokens`: vi `nghìn`/`triệu`/`tỷ` (có dấu cách trước), en `K`/`M`/`B`; tối đa một số lẻ, theo `toLocaleString(language)`; dưới 1000 ghi nguyên số.
- `museTone`: chưa có số hoặc `weekUsed` null hay dưới 100: `ok`. Hết tuần: `weekOut` nếu còn bổ sung, không thì `allOut`. Còn bổ sung: có `extraLeft` thì `extraLeft > 0`; không có thì `extraUsed` khác null và dưới 100.
- `isOldUsage`: false khi `readAt` null. True khi có `error`, đọc quá 24 giờ, hoặc hôm nay (giờ máy) đã tới `weekResetsOn` mà ngày đọc trước ngày đó.
- `shortTime`: `HH:mm`, khác ngày hôm nay thì thêm ` dd/MM`. `shortDate`: `YYYY-MM-DD` → `dd/MM`. Không dùng `toLocale…` cho hai hàm này.
- `rowLayout`, `visibleRows`: `end` không tính hàng cuối; tìm nhị phân; mép vừa chạm (hàng kết thúc đúng `scrollTop`, hoặc bắt đầu đúng đáy khung) thì không tính là thấy; cuộn quá cuối thì vẫn có hàng cuối trước khi cộng `overscan`.

## Task 4: Ô trong bảng

Sửa `src/renderer/src/components/MuseCells.tsx` (khung có sẵn). Dùng hàm của `src/renderer/src/muse-format.ts`, icon của `src/renderer/src/components/icons.tsx`. Test: `MuseCells.test.tsx`.

- `MuseQuotaCell`: `<div className="muse-cell muse-quota">` (số cũ thì thêm class `muse-old`). Hai dòng, mỗi dòng `<div className="muse-line"><span>{tên}</span><span className="muse-value …">{giá trị}</span></div>` rồi `<div role="meter" aria-label={tên} aria-valuemin={0} aria-valuemax={100} aria-valuenow={phần trăm còn, làm tròn} className="muse-bar …"><span style={{ width }} /></div>`. Class đúng như test, không có khoảng trắng thừa: tuần `muse-bar` / `muse-bar week-out` / `muse-bar all-out`; bổ sung `muse-bar extra` / `muse-bar all-out` (khi hết cả hai và có bổ sung). Hết thì thanh đầy 100% nhưng `aria-valuenow` là 0. Bổ sung: `extraUsed` và `extraLeft` đều null ghi `muse.noExtra`, thanh `extra` rộng 0%; còn thì `muse.left` với `formatTokens(extraLeft)`, không biết số token thì phần trăm. Tuần còn: `muse.left` với `N%` (làm tròn; còn dưới 1% nhưng chưa hết ghi `<1%`). `weekUsed` null ghi `muse.unknown`.
- Dòng cuối `<span className="muse-note">`: đang đọc `muse.reading`; lỗi `offline`/`unreadable` ghi `muse.offline`/`muse.unreadable`; số cũ khác `muse.old`; còn lại `muse.resets` + ` · ` + `muse.readAt` (không có ngày đặt lại thì chỉ `muse.readAt`). Số cũ thì ô có `title` = `muse.old`.
- Chưa có số nào (`quota` null): chỉ một `<span className="table-muted">`: đang đọc, `signedOut` → `muse.signedOutShort`, `offline`, `unreadable`, hoặc `muse.never`.
- `MuseVideosCell`: `<div className="muse-cell">` (thêm `muse-old` khi số cũ), `<strong>` cho hôm nay, `<span className="muse-note">` cho 24 giờ, `title` = `muse.countingSince` với `shortTime(countingSince)`. `countingSince` null: `<span className="table-muted">` `muse.never`.
- `MuseTasksCell`: `<div className="muse-cell" title={muse.tasksHint}>`, hai `<span className="muse-done" aria-label=… role="img">` và `muse-failed`, mỗi cái một icon (`CheckIcon`, và `CloseIcon` nếu `icons.tsx` có) rồi số theo `toLocaleString(language)`.
- `MuseLoginMark`: `error === 'signedOut'` → `<span className="muse-signed-out">`; `error` null và có `readAt` → `<span className="muse-signed-in">`; còn lại trả null.
- `now` mặc định `new Date()`. Mọi chữ qua `useTranslation` (khóa `muse.*` đã có).

## Kết quả

DeepSeek: task 1 71.184 token; task 2 119.655 (Claude sửa một dòng kiểu cho eslint); task 3 142.078 (lần đầu gộp với task 4, cả 3 lượt chỉ suy nghĩ hết trần 16.000 token, không ra file; tách đôi và nâng trần lên 32.000 thì xong); task 4 41.950. Tổng 374.867 token.

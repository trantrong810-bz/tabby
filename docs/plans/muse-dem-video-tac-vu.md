# Cột Video và Tác vụ của Muse không cập nhật

Chủ dự án báo 2026-12-25: "màn "quản lý tài khoản", thông tin ở cột video, tác vụ đang không cập nhật", rồi chọn **"Tính tất cả"**: đếm cả việc tự làm lẫn AI làm trong Tabby, kể cả video Muse gửi trong khung chat (thay 2B "chỉ lần AI làm qua Tabby"). Một PR, bản patch, có phát hành.

## Nguyên nhân (xem trên app thật, chỉ đọc)

- Tabby chỉ đọc lại sau 30 phút, lần đọc hỏng cũng chờ đủ 30 phút. #3 có 7 video mà Tabby mới ghi 6; đọc lại thì đếm đúng.
- Đọc được hạn mức mà không đọc được Library thì app vẫn coi là xong: số video đứng yên, không báo gì.
- Tác vụ chỉ tăng khi AI gọi `report_muse_result`.

## Trang Muse thật

- Library **có** cả video gửi trong khung chat (ghi chú cũ ở `theo-doi-muse.md` nói không có là sai). Trong chat, video là `button[aria-label="Open animated video <tên file>"]`.
- Trang chủ có khung bên phải, tab `Activity`: nút ngày (`Today`, `Yesterday`, `Dec 22`) rồi mỗi việc một nút có ba dòng: tên việc, tóm tắt, giờ (`5:32 pm`). Mới nhất trước. Việc theo lịch ở trên cùng, không có dòng giờ riêng.
- Mọi việc cùng một dấu ✓, kể cả việc bị từ chối ("Video generation blocked; …"). Việc lỗi chỉ nhận ra qua chữ tóm tắt, nên có thể thiếu.

## Cách làm

- Trang ẩn đọc thêm Activity ở trang chủ trước khi mở Settings. Lần đọc đầu ghi nhớ việc có sẵn, không tính; từ đó đếm việc mới. Việc chưa đủ 2 phút tuổi thì để lần sau, vì tên và tóm tắt còn có thể đổi khi đang chạy.
- **Không đếm trùng với AI báo**: việc AI làm cũng nằm trong Activity. Tổng = số lớn hơn giữa Activity và số AI báo; lỗi = số lớn hơn giữa hai bên. Số AI báo trước lần đọc Activity đầu tiên được cộng riêng.
- **Đọc lại sớm**: mỗi 30 giây Tabby ngó các trang Muse đang mở (chỉ đọc chữ trên trang, không mở trang mới, không bấm gì). Có việc hoặc video mới thì đọc lại ngay. Đọc hỏng thì thử lại sau 2 phút, tối đa 3 lần, rồi về nhịp 30 phút.
- Cột Video, Tác vụ ghi rõ khi lần đọc cuối không đọc được phần đó, và giữ số cũ.

## Ảnh hưởng MCP

- `get_muse_usage`, `refresh_muse_usage`, `report_muse_result`: `reported_done`, `reported_failed` thay bằng `tasks_done`, `tasks_failed` (mọi việc, không chỉ AI báo; null khi chưa biết), thêm `videos_read_failed`, `tasks_read_failed`. Sửa mô tả, `MCP_INSTRUCTIONS`, `docs/huong-dan-muse-ai.md`.
- Không thêm tool. Không tool nào trả tên việc hay nội dung chat.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, kiểu ở `src/shared`, migration 23, `muse-reader.ts`, MCP, nối dây `index.ts`, i18n, CSS, e2e, ảnh, tài liệu |
| DeepSeek | Task 1: đọc Activity và lưu việc. Task 2: lúc nào đọc lại. Task 3: ô Video, Tác vụ |

## Task 1: Đọc Activity và lưu việc

Sửa `src/main/muse-parse.ts`, `src/main/muse-store.ts`. Đọc `src/main/db.ts`, `src/shared/types.ts`. Test: `muse-parse.test.ts`, `muse-store.test.ts`. Giữ nguyên mọi hàm có sẵn, trừ chỗ ghi dưới đây.

`muse-parse.ts` thêm:

- `export interface ActivityItem { day: string; time: string; title: string; summary: string }` (chữ như trên trang: `Today`, `5:32 pm`).
- `export interface MuseTask { key: string; failed: boolean }`, `export const TASK_SETTLE_MS = 2 * 60_000`.
- `parseActivity(items: readonly ActivityItem[], now: Date): MuseTask[]`: giữ thứ tự. Ngày: `Today`, `Yesterday`, hoặc tháng tiếng Anh + ngày, có thể kèm năm (dùng `MONTHS`); không có năm mà ngày đó ở tương lai so với `now` thì lấy năm trước. Giờ: `h:mm am/pm` không phân biệt hoa thường, khoảng trắng bất kỳ (kể cả U+202F), hoặc `HH:mm`. Không hiểu ngày hay giờ, hoặc tên trống: bỏ mục đó. Việc có giờ cách `now` dưới `TASK_SETTLE_MS` (hoặc sau `now`): bỏ. `key` = `YYYY-MM-DD HH:mm <title>`. Nhiều mục trùng key: mục cuối danh sách (cũ nhất) giữ key, mục trước nó thêm ` #2`, rồi ` #3`.
- `failed`: tóm tắt có dấu hiệu lỗi, không phân biệt hoa thường: các từ nguyên `failed`, `fails`, `failure`, `blocked`, `unavailable`, `unable`, `refused`, `declined`, `rejected`, `cannot`, `can't`, `couldn't` (dấu nháy thẳng hoặc cong), cụm `could not`, `not available`, `limit reached`; tiếng Việt chứa `thất bại`, `không tạo được`, `chưa tạo được`, `không thể`, `bị chặn`.

`muse-store.ts`:

- Bảng `muse_activity` (`account_id`, `task_key`, `seen_at`, `counted`, `failed`) và `muse_reads` (`account_id`, `videos_failed`, `tasks_failed`, `tasks_since`, `base_done`, `base_failed`).
- `saveTasks(accountId: number, tasks: readonly MuseTask[]): void`, trong một transaction. Lần đầu (`tasks_since` null): ghi `tasks_since`, ghi `base_done`/`base_failed` bằng số đang có ở `muse_tasks`, mọi việc `counted = 0`. Lần sau: việc đứng trước việc đã biết đầu tiên trong danh sách thì `counted = 1`; việc lạ đứng sau thì `counted = 0`. Việc đã biết: chỉ cập nhật `failed`. `newVideoKeys` dùng lại được.
- `saveReads(accountId: number, reads: { videosFailed: boolean; tasksFailed: boolean }): void`: chỉ đổi hai cờ.
- `usage` trả thêm `videosUnread`, `tasksUnread` (hai cờ, mặc định false) và `tasksSince`. `tasksDone`, `tasksFailed`: gọi `rd`, `rf` là số ở `muse_tasks` trừ `base_*` (không dưới 0); `an`, `af` là số việc `counted = 1` và số việc trong đó `failed = 1`; `total = max(an, rd + rf)`, `failed = min(total, max(af, rf))`; `tasksFailed = base_failed + failed`, `tasksDone = base_done + total - failed`.

## Task 2: Lúc nào đọc lại

Sửa `src/main/muse-watcher.ts`. Đọc `src/main/muse-parse.ts`, `src/main/muse-store.ts`, `src/shared/types.ts`. Test: `muse-watcher.test.ts`.

- Thêm `export const RETRY_MS = 2 * 60_000`, `export const MAX_RETRIES = 3`, `export const MIN_GAP_MS = 60_000`.
- `MuseReading` thành `{ error } | { bars; videos: string[] | null; tasks: MuseTask[] | null }`. Khi lưu kết quả không lỗi: `videos`, `tasks` khác null thì `saveVideos`, `saveTasks`; luôn `saveReads(id, { videosFailed: videos === null, tasksFailed: tasks === null })`. Kết quả `{ error }` không gọi `saveReads`.
- Lần đọc **hỏng**: `read` ném lỗi, lỗi `unreadable` hoặc `offline`, `parseQuota` null, `videos` null hoặc `tasks` null. `signedOut` không tính là hỏng. Đếm số lần hỏng liền nhau của mỗi tài khoản; đọc tốt hoặc `signedOut` thì về 0.
- `tick()`: tài khoản mở tới hạn khi lần thử gần nhất cách từ `AUTO_READ_MS`; nếu đang hỏng từ 1 tới `MAX_RETRIES` lần liền nhau thì từ `RETRY_MS`.
- `deps.peek?(accountId: number): Promise<string[] | null>`: khóa việc và video đang thấy trên trang đang mở; null là không biết. Mỗi `tick()` (không khóa) gọi `peek` cho từng tài khoản mở, bỏ qua tài khoản mà lần `peek` trước chưa xong. Lỗi của `peek` coi như null. Lần đầu có danh sách: chỉ nhớ. Lần sau có khóa chưa từng thấy: nhớ và đánh dấu tài khoản "có mới". Kết quả về lúc app đã khóa, hoặc tài khoản không còn trong `accounts()`: bỏ.
- Tài khoản "có mới" được đưa vào hàng chờ khi lần thử gần nhất cách từ `MIN_GAP_MS` (hoặc chưa thử): xét ngay khi `peek` xong, và ở mỗi `tick()`. Vào hàng chờ, hoặc lượt đọc bắt đầu, thì bỏ dấu. Có mới trong lúc đang đọc thì giữ dấu cho lần sau.

## Task 3: Ô Video và Tác vụ

Sửa `src/renderer/src/components/MuseCells.tsx`. Đọc `src/renderer/src/muse-format.ts`, `src/renderer/src/test-muse.ts`. Test: `MuseCells.test.tsx`. Không đổi `MuseQuotaCell`, `MuseLoginMark`.

- `MuseVideosCell`: `usage.videosUnread` thì thêm dòng cuối `<span className="muse-note muse-unread">{t('muse.videosUnread')}</span>`. Chưa từng đếm (`countingSince` null) mà `videosUnread`: thay "Chưa đọc" bằng câu đó, class `table-muted`.
- `MuseTasksCell`: nhận thêm `now?: Date` như các ô khác. `tasksSince` null và cả hai số bằng 0: chỉ `<span className="table-muted">`, chữ `muse.tasksUnread` nếu `tasksUnread`, không thì `muse.never`. Còn lại: hai số như cũ, `title` là `t('muse.tasksSince', { time: shortTime(tasksSince, now) })`, hoặc `t('muse.tasksReported')` khi `tasksSince` null; `tasksUnread` thì thêm dòng `<span className="muse-note muse-unread">{t('muse.tasksUnread')}</span>` ở cuối. Số cũ (`isOldUsage`) thì khối ngoài có class `muse-old` như cột Video.

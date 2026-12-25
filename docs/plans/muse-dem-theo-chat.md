# Đếm Video, Tác vụ theo khung chat Muse; menu chuột phải chia nhóm

Chủ dự án bàn và chốt 2026-12-25, nhắn "Làm đi". Một PR, có ảnh trước/sau gửi duyệt **trước khi phát hành**.

## Bản chốt

**Khi nào đọc**: mở app thì đọc mọi tài khoản Muse (đang xem, rồi đang chạy, rồi phần còn lại); tài khoản đang xem hoặc đang chạy thì đọc lại mỗi 5 phút; tối đa 3 trang ẩn cùng lúc, đọc xong là đóng (6C). Hạn mức vẫn khoảng 30 phút một lần.

**Cách đọc**: trang ẩn trong phiên và proxy của tài khoản. Main chat trước, rồi chat phụ từ trên xuống. Không lưu nội dung chat.

**Cách đếm** (chỉ hôm nay, từ 0 giờ giờ máy):

- Video: mọi video Muse gửi trong các chat, kể cả tự gửi.
- Tác vụ: "3 yêu cầu · 2 có video". Yêu cầu = tin nhắc tới tạo video, hoặc tin được Muse trả lời bằng video (2A). Muse hỏi lại rồi người dùng trả lời = 1 yêu cầu. Muse từ chối = vẫn 1 yêu cầu, không có video. Một yêu cầu ra 2 video: Video +2, Tác vụ +1. Gửi lại cùng yêu cầu = yêu cầu mới.

**Trên bảng**: bỏ "24 giờ qua" và ✓ ✕, thêm "cập nhật 18:30". Đọc lỗi thì giữ số cũ và ghi rõ. Không còn dựa vào Activity hay số AI báo.

**Menu chuột phải** (1B, 2A): chia nhóm; mục ít dùng vào "Hiện thêm lựa chọn", mở bảng bên cạnh. "Đọc lại hạn mức" chỉ đọc hạn mức; mục mới "Đọc lại “Video” và “Tác vụ”" chỉ đọc chat.

## Trang Muse thật (chỉ xem, #2, #3, #34)

- `[role=log]`: con trực tiếp là mốc giờ (không có `data-message-id`; hôm nay chỉ ghi `5:18 PM`, ngày khác `Dec 24, 8:12 PM`) và tin nhắn (có `data-message-id`). Mốc giờ theo nhóm tin, không theo từng tin.
- Chữ của tin: người dùng bắt đầu bằng `You:`; Muse không có tiền tố. Tin ở xa bị thu gọn: `User message: …`, `Assistant message: …`; video thu gọn chỉ còn tên, cuộn tới mới hiện nút `Open animated video <file>`. Một tin có thể có 2 video.
- Trang chỉ tải khoảng 40 tin cuối, cuộn lên mới tải thêm.
- Danh sách chat: nút tên có `open chat and side chats`; mỗi chat là `div role=button` có `data-testid*="thread"` (sửa sau 0.63.0, trước ghi nhầm là `button`), đầu tiên là Main chat. Trang rộng (cả trang ẩn 1280 px) có thể ghim sẵn danh sách bên trái: không có nút mở, lúc đầu là khung xám. Tài khoản chưa có chat phụ thì danh sách chỉ có nút `New side chat`, không có cả dòng Main chat. **Không có giờ cập nhật**. Bấm chat phụ thì địa chỉ là `/thread/<uuid>`.
- Câu hỏi có lựa chọn: `[[hatch_widget:…]]` khi thu gọn.

Vì danh sách không có giờ nên phải mở từng chat: đọc nhanh (mỗi 5 phút) dừng sau 2 chat phụ liền nhau không có gì mới; đọc kỹ (mở app, bấm đọc lại, AI gọi) dừng sau 3 chat phụ liền nhau không có tin hôm nay. Không dừng ngay ở chat đầu tiên vì chưa chắc Muse xếp theo tin mới nhất hay theo ngày tạo.

## Ảnh hưởng MCP

- `get_muse_usage`: bỏ `videos_last_24h`, `videos_read_failed`, `tasks_done`, `tasks_failed`, `tasks_read_failed`; thêm `video_requests_today`, `video_requests_with_video`, `chats_read_at`, `chats_read_error`.
- `refresh_muse_usage`: thêm `part` (`all`, `quota`, `chats`; mặc định `all`).
- **Bỏ `report_muse_result`** (tổng còn 65 tool): số không còn dựa vào AI báo.
- Sửa `MCP_INSTRUCTIONS`, `docs/huong-dan-muse-ai.md`. Không tool nào trả nội dung hay tên chat.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, kiểu ở `src/shared`, migration 24, `muse-reader.ts`, MCP, IPC, nối dây `index.ts` và `AccountsScreen.tsx`, i18n, CSS, e2e, ảnh, tài liệu |
| DeepSeek | Task 1: hiểu và đếm tin nhắn, lưu. Task 2: lịch đọc. Task 3: ô Video, Tác vụ. Task 4: menu chia nhóm, bảng con |

## Task 1: Hiểu, đếm và lưu tin nhắn

Tạo `src/main/muse-chats.ts` (hàm thuần), sửa `src/main/muse-store.ts`. Đọc `src/main/db.ts`, `src/shared/types.ts`. Test: `muse-chats.test.ts`, `muse-store.test.ts`.

`muse-chats.ts` xuất:

```ts
/** ask: xin tạo video; say: tin khác của người dùng; các loại sau là tin của Muse. */
export type MuseMessageKind = 'ask' | 'say' | 'video' | 'question' | 'refusal' | 'reply'
/** Một tin đã hiểu. KHÔNG chứa chữ của tin. `videos`: số video trong tin (0 nếu không phải 'video'). */
export interface MuseMessage { id: string; kind: MuseMessageKind; videos: number }
export function classifyMessage(role: 'user' | 'muse', text: string, videos: number): MuseMessageKind
export interface ChatCount { videos: number; requests: number; withVideo: number }
export function countChat(messages: readonly MuseMessage[]): ChatCount
export function mergeChat(stored: readonly MuseMessage[], read: readonly MuseMessage[]): MuseMessage[]
/** Mốc giờ của hôm nay: chỉ có giờ (`5:18 PM`, `17:18`), hoặc `Today` / `Today, 5:18 PM`. */
export function isTodayMark(text: string): boolean
```

- `classifyMessage`, so chữ thường, chuẩn hóa NFC, khoảng trắng bất kỳ (kể cả U+202F) coi như dấu cách:
  - `user`: `ask` khi có một động từ tạo rồi trong vòng 80 ký tự sau đó có `video`, `clip` hoặc `phim`. Động từ (nguyên từ, ranh giới theo chữ Unicode, không dùng `\b` vì sai với tiếng Việt): `tạo`, `làm`, `dựng`, `render`, `xuất`, `vẽ`, `quay`, `ghép`, `gửi`, `thêm`, `make`, `create`, `generate`, `produce`, `animate`, `send`. `làm sao`, `làm thế nào` không tính. Cũng là `ask` khi tin bắt đầu bằng `video` hoặc `clip` (nguyên từ) và không có dấu `?`. Còn lại `say`.
  - `muse`: `videos > 0` thì `video`. Không thì xét 600 ký tự đầu: có dấu hiệu từ chối thì `refusal`: nguyên từ `failed`, `fails`, `failure`, `blocked`, `unavailable`, `unable`, `refused`, `declined`, `rejected`, `cannot`, `can't`, `couldn't` (nháy thẳng hoặc cong); cụm `could not`, `not available`, `limit reached`, `reached your` … `limit`; tiếng Việt chứa `thất bại`, `không tạo được`, `chưa tạo được`, `không thể tạo`, `chưa thể tạo`, `chưa khả dụng`, `không khả dụng`, `bị chặn`, `hết hạn mức`. Không từ chối mà cả tin có `?` hoặc `[[hatch_widget` thì `question`. Còn lại `reply`.
- `countChat`: đi từ cũ tới mới, giữ yêu cầu đang xét `current` (`none`, `open`: chưa có video, `refused`, `done`), cờ `asked` (Muse vừa hỏi lại) và cờ `said` (có tin `say` chưa thuộc yêu cầu nào).
  - `ask`: nếu `current` là `open` và `asked` thì vẫn là yêu cầu cũ; còn lại là yêu cầu mới (`requests + 1`), `current = open`. Xóa `asked`, `said`.
  - `say`: `current` là `open` hoặc `refused` thì thuộc yêu cầu đó, `current = open`; còn lại đặt `said`. Xóa `asked`.
  - `question`: đặt `asked` nếu `current` là `open`. `refusal`: `open` thành `refused`, xóa `asked`. `reply`: không đổi gì.
  - `video`: `videos` cộng số video. `current` là `open`: `withVideo + 1`, `current = done`. Nếu không mà `said`: tin đó là yêu cầu (`requests + 1`, `withVideo + 1`), `current = done`, xóa `said`. Còn lại (tự gửi, video thứ hai, sau khi từ chối): chỉ cộng video.
- `mergeChat`: `read` là phần cuối của chat. Tìm tin đầu tiên của `read` trong `stored` theo `id`: thấy thì giữ các tin `stored` trước nó rồi nối `read`; không thấy, hoặc `read` rỗng mà `stored` có tin: `read` rỗng trả `stored`, còn lại trả `read`. Trùng `id` trong kết quả thì giữ bản sau cùng, ở vị trí xuất hiện đầu tiên.

`muse-store.ts`: **bỏ** `saveVideos`, `addTasks`, `saveTasks`, `saveReads` và mọi truy vấn `muse_videos`, `muse_tasks`, `muse_activity`, `muse_reads`, `counting_since`. Giữ `saveQuota`, `saveError`. Bảng mới: `muse_messages` (`account_id`, `chat_id`, `seq`, `message_id`, `day`, `kind`, `videos`) và `muse_chat_reads` (`account_id`, `read_at`, `error`). `StoredMuseUsage = Omit<MuseUsage, 'reading' | 'chatsReading'>`.

- `chats(accountId): Record<string, MuseMessage[]>`: tin hôm nay (`day` = ngày máy `YYYY-MM-DD`), theo `chat_id`, xếp theo `seq`.
- `saveChats(accountId, chats: readonly { id: string; messages: readonly MuseMessage[] }[]): void`: một transaction. Xóa mọi tin của tài khoản có `day` khác hôm nay; với từng chat trong danh sách: thay toàn bộ tin hôm nay của chat đó (danh sách rỗng thì chat đó không còn tin). Chat không có trong danh sách giữ nguyên.
- `saveChatsRead(accountId, error: MuseReadError | null): void`: null thì ghi `read_at` = bây giờ và xóa lỗi; có lỗi thì chỉ đổi `error`, giữ `read_at`.
- `clearSignedOut(accountId): void`: lỗi ở `muse_quota` đang là `signedOut` thì xóa lỗi đó.
- `usage`: `videosToday`, `requestsToday`, `requestsWithVideo` là tổng `countChat` của từng chat hôm nay; `chatsReadAt`, `chatsError` từ `muse_chat_reads`.

## Task 2: Lịch đọc

Viết lại `src/main/muse-watcher.ts`. Đọc `src/main/muse-chats.ts`, `src/main/muse-store.ts`, `src/shared/types.ts`, `src/main/muse-parse.ts`. Test: `muse-watcher.test.ts`. Bỏ `peek`, `report`, `minGapMs`, `MIN_GAP_MS`, `pending`.

```ts
export const CHATS_READ_MS = 5 * 60_000
export const AUTO_READ_MS = 30 * 60_000
export const RETRY_MS = 2 * 60_000
export const MAX_RETRIES = 3
export const MAX_PARALLEL = 3
export type MuseAccountState = 'viewing' | 'running' | 'sleeping' | 'closed'
/** Cần đọc phần nào. `known`: tin hôm nay đã lưu; `full`: đọc kỹ, không dừng sớm. */
export interface MuseAsk {
  quota: boolean
  chats: { known: Record<string, MuseMessage[]>; full: boolean } | null
}
export interface MuseChatsReading {
  chats: { id: string; messages: MuseMessage[] }[]
  /** Có chat không đọc được: lưu phần đọc được, vẫn báo lỗi. */
  incomplete: boolean
}
/** Phần không được hỏi, hoặc hỏi mà không đọc được, là null. */
export type MuseReading =
  | { error: MuseReadError }
  | { bars: UsageBar[] | null; chats: MuseChatsReading | null }
export interface MuseWatcherDeps {
  store: MuseStore
  accounts(): { id: number; state: MuseAccountState }[]
  locked(): boolean
  read(accountId: number, ask: MuseAsk): Promise<MuseReading>
  publish(usage: MuseUsage): void
  now?: () => Date
}
```

- `list()`, `usage(id)`: như cũ, thêm hai cờ: `reading` = phần hạn mức đang đọc hoặc đang chờ, `chatsReading` = phần chat đang đọc hoặc đang chờ.
- `request(ids: readonly number[], parts: readonly MusePart[])`: người dùng bấm. Bỏ id lạ. Vào hàng chờ, đọc kỹ (`full`), **đứng trước** các lượt tự động đang chờ. Tài khoản đã có trong hàng chờ: gộp phần cần đọc vào lượt đó và đưa lên nhóm người dùng bấm; không thêm lượt thứ hai. `publish` mỗi tài khoản khi cờ đổi. Rồi chạy hàng chờ.
- `readNow(id, parts): Promise<MuseUsage>`: lỗi như cũ (`not a Muse account`, `the app is locked`); như `request` cho một tài khoản, xong lượt đó thì trả số.
- Hàng chờ: tối đa `MAX_PARALLEL` lượt đọc cùng lúc; **không bao giờ** hai lượt cùng một tài khoản cùng lúc (lượt sau chờ, tài khoản khác được đi trước). Thứ tự: người dùng bấm, rồi `viewing`, `running`, còn lại; cùng nhóm thì vào trước chạy trước. App khóa thì không bắt đầu lượt nào; lượt đang chạy vẫn lưu.
- `tick()`: app khóa thì thôi. Lần đầu tick không khóa: mọi tài khoản vào hàng chờ, cả hai phần, `full`, xếp theo trạng thái. Các lần sau: phần chat tới hạn khi lần **thử** chat gần nhất cách từ `CHATS_READ_MS` (`viewing`, `running`) hoặc `AUTO_READ_MS` (`sleeping`); phần hạn mức từ `AUTO_READ_MS` (`viewing`, `running`, `sleeping`); `closed` không tới hạn. Chưa thử phần đó lần nào mà không `closed`: tới hạn ngay. Hai phần cùng tới hạn thì chung một lượt. Phần đang hỏng liền nhau từ 1 tới `MAX_RETRIES` lần: tới hạn sau `RETRY_MS`, **kể cả `closed`**. Phần đang chờ hoặc đang đọc thì không thêm. Cuối `tick()` luôn chạy tiếp hàng chờ.
- `full` của lượt tự động: true khi lần đọc chat gần nhất của tài khoản trong phiên này chưa tốt lần nào hoặc vừa hỏng.
- Lúc bắt đầu lượt: ghi giờ thử cho từng phần được hỏi; `known` lấy từ `store.chats(id)` ngay lúc đó.
- Lưu kết quả (tài khoản đã xóa thì bỏ, `readNow` đang chờ thì reject `not a Muse account`):
  - `read` ném lỗi: coi như `{ error: 'unreadable' }`.
  - `{ error }`: hỏi hạn mức, hoặc lỗi là `signedOut`: `saveError`. Hỏi chat: `saveChatsRead(id, error)`. Các phần được hỏi tính là hỏng, trừ `signedOut` (về 0, không thử lại sớm).
  - Hỏi hạn mức: `bars` null hoặc `parseQuota` null thì `saveError(id, 'unreadable')`, hỏng; còn lại `saveQuota`.
  - Hỏi chat: `chats` null thì `saveChatsRead(id, 'unreadable')`, hỏng. Còn lại `saveChats` với từng chat đã `mergeChat(known[id] ?? [], messages)`, rồi `saveChatsRead(id, incomplete ? 'unreadable' : null)`; `incomplete` là hỏng. Không hỏng thì `clearSignedOut` (đăng nhập còn tốt).
  - Cuối cùng `publish`, trả các `readNow`, chạy tiếp hàng chờ. Lỗi khi lưu không được làm kẹt hàng chờ.

## Task 3: Ô Video và Tác vụ

Sửa `src/renderer/src/components/MuseCells.tsx`, `src/renderer/src/muse-format.ts`. Đọc `src/renderer/src/test-muse.ts`, `src/shared/types.ts`. Test: `MuseCells.test.tsx`, `muse-format.test.ts`. Không đổi `MuseQuotaCell`, `MuseLoginMark`.

- `muse-format.ts` thêm `isOldChats(usage: MuseUsage, now: Date): boolean`: `chatsReadAt` null là false; `chatsError` khác null là true; không đọc trong ngày hôm nay (giờ máy) là true.
- Hai ô dùng chung phần chưa đọc: `chatsReadAt` null thì chỉ một `<span className="table-muted">` trong `<div className="muse-cell">`: `chatsReading` là `muse.reading`; `chatsError` `signedOut` là `muse.signedOutShort`, `offline` là `muse.offline`, `unreadable` là `muse.chatsUnread`; còn lại `muse.never`.
- `MuseVideosCell`: `<strong>` `muse.videosToday` (`count`), rồi một dòng `muse-note`: `muse.reading` khi `chatsReading`, không thì `muse.updated` (`time: shortTime(chatsReadAt, now)`). `chatsError` khác null và không đang đọc: thêm dòng `<span className="muse-note muse-unread">` (`offline`: `muse.offline`, `signedOut`: `muse.signedOutShort`, `unreadable`: `muse.chatsUnread`).
- `MuseTasksCell`: `<strong>` `muse.requests` (`count: requestsToday`), rồi dòng `muse-note` `muse.requestsWithVideo` (`count: requestsWithVideo`) chỉ khi `requestsToday > 0`.
- Khối ngoài của cả hai: `muse-cell`, thêm `muse-old` khi `isOldChats`; `title` là `muse.videosHint` và `muse.requestsHint`. Bỏ `CheckIcon`, `CloseIcon` khỏi file.

## Task 4: Menu chia nhóm và bảng con

Sửa `src/renderer/src/account-menu.ts`, `src/renderer/src/components/MenuList.tsx`. Đọc `src/renderer/src/floating.ts`, `src/renderer/src/components/icons.tsx`. Test: `account-menu.test.ts`, `MenuList.test.tsx`.

`account-menu.ts`: `AccountMenuHandlers` thêm `onReadMuseChats?: (accounts: Account[]) => void` cạnh `onReadMuse`. Thứ tự và nhóm (nhóm trống thì bỏ; mục đầu của mỗi nhóm từ nhóm thứ hai có `separator: true`):

1. Bật · Đi tới · Đóng tab (điều kiện như cũ)
2. Sửa
3. Đọc lại Video và Tác vụ (`accounts.menu.readChats`, nhiều: `accounts.menu.readChatsMany` với `count`) · Đọc lại hạn mức: chỉ khi có tài khoản Muse và có handler, chỉ áp cho tài khoản Muse
4. `accounts.menu.more` với `children`: Bật/Tắt luôn chạy · Cho/Không cho AI sử dụng · Mở proxy · Xem lịch sử · Xuất CSV (điều kiện như cũ). `onSelect` là hàm rỗng. Không có mục con nào thì bỏ cả mục.
5. Xóa (`danger`)

`MenuList.tsx`: `MenuEntry` thêm `children?: MenuEntry[]` (bảng con mở bên cạnh). Mục có `children`:

- Nút có `aria-haspopup="menu"`, `aria-expanded`, cuối nút là `<span className="menu-item-more" aria-hidden="true"><ChevronRightIcon /></span>`. Bấm vào thì mở bảng con, không gọi `onSelect`, không đóng menu. Rê chuột vào thì mở sau `SUBMENU_OPEN_MS = 150`; rê sang mục khác cùng cấp thì đóng sau `SUBMENU_CLOSE_MS = 300`, trong lúc đó rê vào bảng con hoặc quay lại mục cha thì không đóng. Rê ra ngoài cả menu thì giữ nguyên. Xuất hai hằng số.
- Phím: → hoặc Enter (bấm) trên mục cha: mở và đưa focus vào mục đầu của bảng con. Trong bảng con: ← hoặc Esc đóng riêng bảng con và trả focus về mục cha (không đóng menu lớn, không lan ra ngoài); ↑ ↓ Home End chỉ đi trong bảng con; Tab đóng hết. Mở bằng rê chuột thì không lấy focus.
- ↑ ↓ Home End của menu lớn chỉ đi qua mục của menu lớn, kể cả khi bảng con đang mở.
- Chọn mục con: đóng cả menu (`onClose`) rồi gọi `onSelect` của mục đó.
- Bảng con là `<div className="menu-list submenu" role="menu" aria-label={label của mục cha}>` nằm **trong** phần tử của menu lớn (để "bấm ra ngoài" không tính nhầm), `position: fixed`, đặt trong `useLayoutEffect`: bên phải mục cha, mép trên thẳng với mục cha; không đủ chỗ bên phải (`window.innerWidth - 4`) thì sang trái; không vượt đáy cửa sổ (`window.innerHeight - 4`) và không trên 4 px. Hàm đặt chỗ là hàm thuần xuất ra: `placeSubmenu(item: { left: number; top: number; right: number }, size: { width: number; height: number }, view: { width: number; height: number }): { left: number; top: number }`; cách mục cha 2 px. Trái cũng không đủ chỗ thì `left = 4`. Bảng con cao hơn mục cha 4 px phần đệm nên `top = item.top - 4`.
- Dọn hẹn giờ khi gỡ component. Menu không có mục nào có `children` hoạt động y như cũ.

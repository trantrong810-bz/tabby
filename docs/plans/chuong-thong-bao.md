# Chuông thông báo (đợt 2)

Chủ dự án, 2026-12-25: "Cần có 1 nơi noti tập trung", "1 bảng thông báo như facebook ấy"; duyệt bản vẽ mẫu và chọn 1A 2A. Một PR, bản minor. Cho xem ảnh trên app thật trước khi phát hành.

## Phạm vi

- **Chuông** ở cột trái, dưới Quản lý proxy. Bấm thì thả bảng: tab Tất cả / Chưa đọc, nhóm Mới (chưa đọc) / Trước đó, chấm xanh, menu ⋯ đánh dấu tất cả đã đọc, chuột phải từng dòng (đọc / chưa đọc, gỡ), "Xem tất cả thông báo". Bấm một dòng: đánh dấu đã đọc và tới đúng tài khoản, proxy; nhiều tài khoản thì mở Quản lý tài khoản lọc sẵn nhóm đó; đã xóa thì mở Thùng rác.
- **Số đỏ** chỉ đếm việc AI làm (đợt 3 thêm lỗi cần xử lý); mở bảng thì về 0, chấm xanh còn tới khi bấm từng dòng. Việc người dùng tự làm vẫn ghi, coi như đã đọc.
- **Ghi**: thêm, sửa, xóa, khôi phục, xóa vĩnh viễn tài khoản; thêm, sửa, xóa proxy; thêm, sửa, xóa, hoàn tác cookie. Ghi rõ Bạn hay AI. Làm hàng loạt là một dòng. Giữ 90 ngày.
- **Không ghi**: giá trị cookie, mật khẩu, khóa 2FA, tên đăng nhập, địa chỉ proxy (chỉ tên trường và số lượng); cookie do trang web tự đổi; việc app tự làm; cookie của trình duyệt "Trống" (chưa phải tài khoản); loại tài khoản (xóa loại thì ghi các tài khoản của nó).
- **Màn Xem tất cả**: bảng có tìm, tab Chưa đọc, bộ lọc Ai làm / Loại / Việc.
- **Quản lý tài khoản**: cột Ngày thêm (hiện sẵn, tài khoản cũ ghi "Không rõ"), Sửa lần cuối chỉ đổi khi thông tin đổi thật (kể cả mật khẩu, cookie sửa trong app), chuột phải › Xem lịch sử.
- **Chưa làm** (đợt 3, 4): báo proxy lỗi / hết hạn, tài khoản bị đăng xuất, nhóm "Cần xử lý", thông báo Windows.

## Cách làm

- `src/main/activity-recorder.ts`: bọc kho tài khoản, dịch vụ proxy, hộp Cookie một lần. Ai làm thì lấy từ ngữ cảnh (`AsyncLocalStorage`): mọi kênh IPC chạy trong "user", mọi tool MCP trong "ai"; ngoài hai chỗ đó là app tự làm, không ghi. Nhờ vậy kênh hay tool mới tự được ghi.
- `src/main/activity-log.ts`: bảng `activity` (migration 21). Việc giống nhau liền kề trong 60 giây gộp một dòng (nhập 100 tài khoản, AI gọi tool từng cái); sửa trong 10 giây sau khi thêm là một phần của việc thêm.
- `accounts.edited_at` mới, tách khỏi `updated_at` (đổi cả khi sắp xếp, khôi phục; để dành cho đồng bộ).
- Bảng nằm trong khung app nên lúc mở thì trang web tạm ẩn, như ô chọn tài khoản và gợi ý địa chỉ (một lớp nổi riêng tốn khoảng 100 MB RAM).

## Ảnh hưởng MCP

- Thêm `list_activity` (tổng 65 tool): ai đã đổi gì trong 90 ngày, lọc theo tài khoản, người làm. Chỉ trả tên trường, số cookie; tài khoản AI không được thấy bị lọc, giống mọi tool khác.
- AI **không** đánh dấu đã đọc, không gỡ được thông báo: người dùng luôn thấy AI đã làm gì.
- `MCP_INSTRUCTIONS` nói có tool này và người dùng được báo mọi thay đổi. Các tool sửa dữ liệu không đổi cách gọi, từ giờ có tên AI trong thông báo.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, IPC, preload, MCP, `db.ts`, `repository.ts`, `secrets.ts`, `index.ts`, `App.tsx`, `AccountsScreen.tsx`, `AccountsTable.tsx` (một dòng), icon, i18n, CSS, e2e, ảnh, tài liệu |
| DeepSeek | Task 1: kho nhật ký. Task 2: ghi ai làm gì. Task 3: chữ, lọc, chỗ tới. Task 4: bảng thả xuống. Task 5: màn Xem tất cả. Task 6: chuông, menu Xem lịch sử, sắp theo Ngày thêm |

## Review Focus

- AI và người dùng sửa cùng lúc: không được ghi nhầm người (test recorder).
- Lưu mà không đổi gì: không ghi, không đổi Sửa lần cuối.
- Tên có ký tự lạ (`<b>`, `{{ }}`): hiện nguyên văn.
- Bấm thông báo của thứ đã xóa hẳn: không lỗi, chỉ đánh dấu đã đọc.
- Esc khi đang mở menu trong bảng: chỉ đóng menu.

## Task 1: Kho nhật ký

Sửa `src/main/activity-log.ts` (khung có sẵn: giữ nguyên export, chữ ký, chú thích). Test: `activity-log.test.ts`. Bảng (đã có trong `db.ts`): `activity(id, at, actor, kind, action, target_ids JSON, name, type_name, fields JSON, amount, seen 0/1, read 0/1)`. Dùng `node:sqlite` đồng bộ như `mcp/audit.ts`.

- `record(entry, now)`: `targetIds` rỗng thì bỏ qua. Theo thứ tự:
  1. **Vừa thêm**: nếu `kind` là `account` với `action` `update`, hoặc `kind` là `cookie` với `action` `create`, và có dòng `kind = 'account' AND action = 'create'`, cùng `actor`, `at >= now - ACTIVITY_FRESH_MS`, mà `target_ids` chứa mọi `targetIds`: không ghi gì, không gọi `onChange`.
  2. **Gộp** với dòng mới nhất (id lớn nhất trong cả bảng) khi: cùng `actor`, `kind`, `action`; `at` của nó `>= now - ACTIVITY_MERGE_MS`; `actor` là `user`, hoặc dòng đó còn `seen = 0` và `read = 0`; và một trong hai: (a) hai danh sách id giống hệt nhau (không kể thứ tự), hoặc (b) `kind` khác `cookie` và `fields` giống hệt nhau. Gộp: `target_ids` = hợp (id cũ trước, id mới sau, không trùng); `fields` = hợp (cũ trước, mới sau); `amount` = tổng (null nếu cả hai null); `name` = tên mới nếu chỉ còn một id, còn lại ''; `type_name` giữ khi giống nhau, khác thì null; `at` = now.
  3. Còn lại: thêm dòng mới. `seen` và `read` là 1 khi `actor` là `user`, 0 khi `ai`.
  Ghi hoặc gộp xong thì gọi `onChange()` một lần.
- `forget(accountId)`: bỏ id khỏi mọi dòng `account`/`create`; dòng không còn id nào thì xóa. Có đổi thì `onChange()`.
- `list({ limit, accountId })`: mới nhất trước (`ORDER BY at DESC, id DESC`), tối đa `limit` (kẹp 1–`ACTIVITY_MAX_LIMIT`). `accountId` khác null: chỉ `kind` `account` hoặc `cookie` có id đó trong `target_ids` (dùng `json_each`). `unseen` = số dòng `seen = 0` của cả bảng. JSON hỏng thì coi như [].
- `markSeen()`: mọi dòng `seen = 1`. `setRead(ids | null, read)`: đổi `read`; đánh dấu đã đọc thì cũng `seen = 1`, đánh dấu chưa đọc thì không đụng `seen`. `remove(id)`: xóa dòng. Cả ba chỉ gọi `onChange()` khi có dòng đổi (thêm điều kiện vào WHERE, xem `changes`).
- `prune`: như `AuditLog.prune`, có xóa thì `onChange()`.

## Task 2: Ghi ai làm gì

Sửa `src/main/activity-recorder.ts` (khung có sẵn: giữ nguyên export, kiểu, chữ ký). Test: `activity-recorder.test.ts`.

- Ngữ cảnh: `new AsyncLocalStorage<ActivityActor>()` của `node:async_hooks`; `runAs(actor, fn)` = `storage.run(actor, fn)`. Hàm nội bộ `emit(entry không có actor)`: không có ngữ cảnh hoặc `targetIds` rỗng thì bỏ qua, còn lại `deps.log.record({ actor, ...entry })`.
- `name`: tên khi đúng một mục, còn lại ''. `typeName`: tên loại (tra ở `repo.listAccountTypes()` và `repo.listTrash().types`) khi mọi tài khoản cùng một loại, còn lại null. `fields` [] và `amount` null trừ khi nói khác.
- `repo`: `{ ...deps.repo, <hàm bọc> }`. Không có ngữ cảnh thì gọi thẳng hàm gốc, không tra cứu gì thêm. Hàm gốc ném lỗi thì ném tiếp và không ghi. Trả đúng giá trị của hàm gốc.
  - `createAccount` → `create`.
  - `updateAccount`, `updateAccounts`, `setAccountMcp`, `setAccountLifecycle` → `update`: chụp tài khoản trước (`listAccounts()`), so với sau; chỉ gồm tài khoản có trường đổi, `fields` là hợp các trường đổi theo thứ tự cố định: `nickname`, `username`, `notes`, `tags` (so JSON), `type` (`typeId`), `proxy` (`proxyId`), `alwaysOn`, `idle` (`sleepAfterMinutes` hoặc `closeAfterMinutes`), `mcp` (`mcpEnabled`). Tên và loại lấy theo tài khoản sau khi đổi. Không gì đổi thì không ghi.
  - `removeAccount`, `removeAccounts`, `removeAccountType` → `delete`, gồm các tài khoản đang có trước đó và không còn trong `listAccounts()` sau khi gọi.
  - `restoreAccounts`, `restoreAccountType` → `restore`, gồm tài khoản có trong `listAccounts()` sau khi gọi mà trước đó không có.
  - `purgeAccounts`, `purgeAccountType`, `emptyTrash` → `purge`, gồm tài khoản trong `listTrash().accounts` trước đó mà sau khi gọi không còn (tra tên loại **trước** khi gọi vì loại có thể bị xóa luôn).
- `secretsChanged(id, patch)`: `update` với `fields` `password` khi `patch.password !== undefined`, `totp` khi `patch.totpSecret !== undefined`; không có trường nào thì bỏ qua.
- `cookiesChanged(browserId, action, amount)`: bỏ qua khi không có ngữ cảnh, `browserId <= 0`, `amount <= 0`, hoặc tài khoản không có. Còn lại `deps.repo.touchAccounts([browserId])` rồi ghi `kind: 'cookie'` với `amount`.
- `cookies(c)`: `{ ...c, <5 hàm bọc> }`, gọi `cookiesChanged` sau khi hàm gốc xong: `save` → `create` 1 khi `original` null, còn lại `update` 1; `remove` → `delete` số trả về; `undoRemove` → `restore` `imported`; `importRecords`, `importFile` (null thì thôi) → `create` `imported`. Khai báo kiểu tham số theo `CookiesController`.
- `proxies(p)`: `{ ...p, <4 hàm bọc> }`, `kind: 'proxy'`, `typeName: null`. `create` → `create`. `update`: so proxy trước và sau (đọc từ `list()`), `fields` theo thứ tự `name`, `protocol`, `host`, `port`, `username`, `notes`, rồi `password` khi `input.password !== undefined`; rỗng thì không ghi. `remove` → `delete` các proxy có trước mà không còn sau. `commit` → `create` các proxy mới có, rồi `update` với `fields: ['password']` cho proxy có từ trước mà `updatedAt` đổi. `list()` trả mảng mới mỗi lần, đừng giữ tham chiếu để so.

## Task 3: Chữ, lọc, chỗ tới

Sửa `src/renderer/src/activity-text.ts` (khung có sẵn: giữ nguyên export, chữ ký). Test: `activity-text.test.ts`. Khóa chữ đã có sẵn trong `vi.json`, `en.json` dưới `notifications.*` (đừng sửa hai file đó).

- `activityTargetLabel`: một id: proxy → `name`; tài khoản, cookie → `#id (name)`, `#id` khi `name` ''. Nhiều: `notifications.accounts` hoặc `notifications.proxies` với `count`.
- `activitySentence`: chọn khóa dưới `notifications.text.<kind>`:
  - account `create`: một → `create`; nhiều có `typeName` → `createManyOfType` (`type`), không có → `createMany`. `update`: `fields` đúng bằng `['password']` → `password`, còn lại `update` với `fields` = các `notifications.field.<f>` nối ', ', chữ đầu mỗi trường viết thường. `delete`, `restore`, `purge` → khóa cùng tên.
  - proxy: `create`/`update`/`delete`, nhiều thì `createMany`/`updateMany`/`deleteMany`; hành động khác coi như `create` (restore) hoặc `delete` (purge).
  - cookie: khóa theo hành động với `count: amount ?? 0`; `purge` coi như `delete`.
  Gọi `t` với `actor: '\u0001'`, `target: '\u0002'` rồi tách chuỗi ở hai ký tự đó và thay bằng đoạn đậm (`notifications.actor.<actor>`, nhãn). Không đưa tên vào `t`, để tên có `{{ }}` hay `$t()` vẫn nguyên văn. Bỏ đoạn rỗng.
- `activityDetail`: cookie → `notifications.cookieCount` (`count`). `update` → các `notifications.field.<f>` nối ', '. account `create`: một → `typeName ?? ''`; nhiều: sắp id tăng dần, liền nhau (từ 3 id) → `notifications.range` (`first`, `last`), còn lại `#a, #b…` tối đa 5 id, dư thì thêm `…`. account `delete` → `notifications.toTrash`. Còn lại ''.
- `activityTime`: chưa tới 1 phút (kể cả tương lai) `time.now`; dưới 60 phút `time.minutes`; dưới 4 giờ `time.hours`; cùng ngày `time.today`; hôm qua `time.yesterday`; còn lại `time.date`. Giờ `HH:mm`, ngày `dd/MM` (khác năm thì `dd/MM/yyyy`), tự ghép có số 0 đứng đầu theo giờ máy; `locale` bắt đầu bằng `en` thì ngày là `MMM d` (`MMM d, yyyy`) bằng `toLocaleDateString`.
- `matchesActivity`: `unread` → chỉ `!read`. Mỗi nhóm chip rỗng = không lọc. `verbs`: `restore` tính là `create`, `purge` tính là `delete`. Chữ: `normalizeText(text.trim())` (từ `src/shared/text.ts`), rỗng thì khớp; khớp khi nằm trong `normalizeText` của câu + nhãn + chi tiết + `typeName` + `notifications.action.<kind>.<action>`, hoặc khi chữ (bỏ `#` đầu) đúng bằng một id trong `targetIds`.
- `activityDestination`: proxy → proxy đầu tiên còn trong `live.proxyIds`, không có thì null. account, cookie → các id còn trong `live.accountIds`; không còn id nào: `purge` → null, còn lại `{ kind: 'trash' }`.

## Task 4: Bảng thả xuống

Sửa `src/renderer/src/hooks/useActivity.ts`, `src/renderer/src/components/NotificationIcon.tsx`, `src/renderer/src/components/NotificationPanel.tsx` (khung có sẵn: giữ nguyên export và props). Test: `NotificationPanel.test.tsx`. CSS và chữ đã có sẵn; dùng đúng các class dưới đây.

- `useActivity(limit, accountId)`: theo mẫu `useProxies.ts`: gọi `window.api.getActivity({ limit, accountId })` lúc đầu và mỗi khi `onActivityChanged` báo; giữ bản cũ khi lỗi; null khi chưa tải xong. Đổi `limit`/`accountId` thì tải lại. Bỏ kết quả về trễ của lần tải cũ.
- `NotificationIcon`: `<span className="noti-icon" aria-hidden="true">` chứa icon: proxy `GlobeIcon`, cookie `CookieIcon`, account `delete`/`purge` `TrashIcon`, còn lại `UserIcon`; khi `actor` là `ai` thêm `<span className="noti-icon-ai"><RobotIcon /></span>`.
- `NotificationPanel`: `<div className="noti-panel" role="dialog" aria-label={t('notifications.title')} tabIndex={-1}>`, focus vào nó lúc hiện ra (ref + useEffect). Esc: `stopPropagation` rồi `onClose()`.
  - `<header className="noti-head">`: `<h2>` tiêu đề; `<div className="noti-more">` chứa nút `btn btn-icon btn-ghost btn-sm` (`MoreIcon`, `aria-label`/`title` `notifications.more`, `aria-haspopup="menu"`, `aria-expanded`), mở `<MenuList className="menu" ...>` một mục `notifications.markAllRead` → `onSetRead(null, true)`. Bấm ra ngoài `.noti-more` thì đóng menu; bấm lại nút cũng đóng.
  - `<div className="noti-tabs">` chứa `<Tabs variant="segmented" idPrefix="noti" label={t('notifications.filterLabel')}>` hai tab `all`, `unread`.
  - `<div className="noti-list" role="tabpanel" id={'noti-panel-' + tab} aria-labelledby={'noti-tab-' + tab}>`: `items` null thì để trống. Hai nhóm: chưa đọc (`notifications.new`), đã đọc (`notifications.earlier`); nhóm rỗng không vẽ. Mỗi nhóm `<div role="group" aria-labelledby=…>` có `<h3 className="noti-section" id=…>`. Tab Chưa đọc chỉ có nhóm đầu. Không có dòng nào: `<EmptyState title hint className="noti-empty">` với `empty`/`emptyHint` hoặc `emptyUnread`/`emptyUnreadHint`.
  - Mỗi dòng: `<button type="button" className={'noti-row' + (unread ? ' unread' : '')}>` gồm `<NotificationIcon>`, `<span className="noti-text">` (câu: đoạn đậm bằng `<strong>`), trong đó có `<time dateTime={item.at}>` ở sau câu, và khi chưa đọc `<span className="noti-dot"><span className="sr-only">{t('notifications.unreadMark')}</span></span>`. Bấm: `onOpen(item)`. `onContextMenu` (`preventDefault`): mở `MenuList at={{ x: event.clientX, y: event.clientY }}` với `markRead` hoặc `markUnread` (theo `item.read`) và `remove`. `key` của `MenuList` đổi theo dòng.
  - `<footer className="noti-foot">`: nút `btn btn-ghost` `notifications.seeAll`.
  - Giờ hiện tại: state `now` khởi tạo bằng `new Date()`, cập nhật mỗi 30 giây; ngôn ngữ lấy từ `i18n.language`.

## Task 5: Màn Xem tất cả

Sửa `src/renderer/src/components/NotificationsScreen.tsx` (khung có sẵn: giữ nguyên export và props). Test: `NotificationsScreen.test.tsx`. Dữ liệu: `useActivity(ACTIVITY_MAX_LIMIT, account?.id ?? null)`. Bố cục giống `ProxiesScreen` và `AccountsScreen`; CSS và chữ đã có sẵn.

- `<section className="accounts-screen notifications-screen" aria-label={t('notifications.title')}>`; đầu trang `accounts-header` với `<h1 className="accounts-title">` và nút đóng (`btn btn-icon`, `CloseIcon`, `notifications.close`).
- `<div className="accounts-toolbar">`: ô tìm `<input className="input accounts-filter" type="search" aria-label={t('notifications.search')} placeholder={t('notifications.searchPlaceholder')} spellCheck={false} autoComplete="off">`; `<Tabs variant="segmented" idPrefix="noti-all" …>` Tất cả / Chưa đọc; `<div className="accounts-popover">` có nút lọc `btn btn-icon` (thêm `active` khi có chip), `FilterIcon`, `aria-label`/`title` `notifications.filter`, `aria-expanded`, mở `<FilterPanel label={t('notifications.filter')}>` ba nhóm: `notifications.by` (`actor.user`, `actor.ai`), `notifications.kindLabel` (`kind.*`), `notifications.verbLabel` (`verb.*`), `onClearAll` khi có chip; bấm ra ngoài `.accounts-popover` (mousedown) thì đóng; `<div className="proxies-toolbar-spacer" />`; nút `btn` `notifications.markAllRead`, tắt khi không có dòng chưa đọc. Bấm: `onSetRead(null, true)`; khi đang xem một tài khoản thì chỉ các id chưa đọc trong danh sách.
- Khi `account` khác null: `<div className="filter-chips-row"><ul className="filter-chips"><li className="chip">` chữ `notifications.history` (`name`) và nút `chip-remove` (`CloseIcon`, `aria-label`/`title` `notifications.historyClear`) → `onClearAccount`.
- Bảng: `<div className="accounts-table-scroll" role="tabpanel" id aria-labelledby>` › `<table className="table notifications-table">`. Tiêu đề: cột đầu `<th className="col-unread">` chỉ có `<span className="sr-only">` `notifications.unreadMark`, rồi `col.at`, `col.actor`, `col.action`, `col.target`, `col.detail`. Hàng: `<tr className={unread ? 'unread' : undefined}>`; ô 1 có `<span className="noti-dot">` như trong bảng thả xuống khi chưa đọc; ô 2 `<time dateTime title={toLocaleString}>` bằng `activityTime`; ô 3 `actor.*`, AI thì `className="by-ai"` và có `<RobotIcon />` trước chữ; ô 4 `notifications.action.<kind>.<action>`; ô 5 nhãn, là `<button className="link-button">` → `onOpen(item)` khi `canOpen(item)`, còn lại chữ thường; ô 6 `className="col-detail"` chi tiết (thêm `title`). Chuột phải trên hàng: menu như bảng thả xuống.
- Chỉ vẽ `NOTIFICATIONS_PAGE` dòng đầu; còn nữa thì dưới bảng có nút `btn btn-ghost notifications-more` `notifications.showMore`. Đổi chữ tìm, tab hoặc chip thì về lại số ban đầu (đặt trong hàm đổi, không dùng effect).
- Trống: chưa có thông báo nào (tải xong, danh sách rỗng, không lọc): `<EmptyState>` `empty`/`emptyHint` thay cho bảng; lọc không khớp: `<EmptyState title={t('notifications.noRows')}>` thay cho bảng.
- Đáy: `<div className="table-status-bar">` với `<span className="selection-bar-count" aria-live="polite">` `notifications.count` (số dòng khớp, cả dòng chưa vẽ) và `<span className="table-status-hint">` `notifications.retention`.

## Task 6: Chuông, Xem lịch sử, sắp theo Ngày thêm

Sửa ba file, chỉ thêm đúng phần dưới, giữ nguyên phần còn lại. Test: `ActivityBar.test.tsx`, `account-menu.test.ts`, `accounts-table.test.ts`.

- `src/renderer/src/components/ActivityBar.tsx`: thêm `'notifications'` vào `Feature`, đứng cuối `TOP_FEATURES`, icon `BellIcon`. Prop mới `unseenNotifications?: number` (mặc định 0): > 0 thì nhãn là `activity.notificationsCount` (`count`) và có `<span className="activity-badge activity-badge-alert" aria-hidden="true">` ghi số, quá 99 thì `99+`. Nút chuông có `aria-haspopup="dialog"` và `aria-expanded={active === 'notifications'}`; khi đang mở vẫn có `aria-current="page"` như các nút khác.
- `src/renderer/src/account-menu.ts`: handler mới `onHistory?: (account: Account) => void`; chỉ khi chọn một tài khoản, mục `accounts.menu.history` ngay trước mục Xóa.
- `src/renderer/src/accounts-table.ts`: `sortValue` cho `createdAt` trả `account.createdAt` (null thì xếp cuối như mọi ô trống).

## Kết quả

DeepSeek viết task 1 (27.645 token), 4 (57.254), 5 (43.350), 6 (15.645), mỗi task một lần gọi. Task 2 chạy hết giới hạn chữ ra mà không trả file nào (174.510 token), Claude viết. Task 3 (52.530 token) đạt 11/12 test, Claude sửa một dòng (proxy đã xóa thì không có chỗ tới). Tổng 370.934 token.

E2E `scripts/e2e/chuong-thong-bao.mjs` dùng app thật và client MCP thật, 39/39 ở ba theme, 1280×860 và 900×600, tiếng Việt và tiếng Anh; kiểm cả bảng `activity` và kết quả `list_activity` không có mật khẩu, cookie, tên đăng nhập. Claude dọn hai chỗ DeepSeek đoán tên khóa chữ, thêm Esc cho màn Xem tất cả.

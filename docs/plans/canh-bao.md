# Cảnh báo proxy và đăng xuất (chuông thông báo, đợt 3)

Chủ dự án, 2026-12-25: "Làm đợt 3 trong thread mới", duyệt phạm vi dưới đây (1A). Một PR, bản minor. Cho xem ảnh trước/sau trên app thật trước khi phát hành.

## Phạm vi

- Nhóm **"Cần xử lý"** ghim đầu bảng thông báo (cả hai tab), mẫu là ô F của ảnh mẫu đợt 2. Mở bảng thì số trên chuông về 0; dòng cảnh báo còn tới khi xử lý xong rồi tự mất. Hơn 5 dòng thì có "Hiện thêm".
- **Proxy lỗi**: 15 phút kiểm tra một lần, chỉ proxy của trình duyệt đang mở (và proxy đang có cảnh báo, để biết lúc nó chạy lại). Lỗi hai lần liền, cách 1 phút, mới báo. Máy mất mạng thì không báo, không đánh dấu lỗi.
- **Proxy hết hạn**: ô và cột "Ngày hết hạn" (`YYYY-MM-DD`, sửa ngay trong bảng). Báo khi còn 3 ngày, 1 ngày và đã hết hạn. Trống thì không báo.
- **Bị đăng xuất**: loại có trang chủ Facebook, Gmail, YouTube, theo cookie đăng nhập. Chỉ báo tài khoản Tabby từng thấy đang đăng nhập.
- **Thông báo Windows** cho nhóm này; nhiều cái cùng lúc gộp một; bấm thì tới đúng chỗ. Tắt được ở Cài đặt › Chung, mặc định bật.
- App khóa bằng PIN: ngừng kiểm tra và báo.
- Chuột phải › **Gỡ cảnh báo này** (Claude thêm: người dùng cố ý đăng xuất thì cảnh báo không được kẹt mãi). Chỉ hiện lại khi lỗi hết rồi bị lại, hoặc sang mức gấp hơn.
- **Chưa làm**: đọc số tin chưa đọc; ghi lịch sử cảnh báo đã xử lý; cảnh báo ở màn "Xem tất cả" (màn đó là nhật ký); nhập ngày hết hạn từ file proxy.

## Cách làm

- `alerts` (migration 22): mỗi cảnh báo một dòng `(kind, target_id)`, có mức gấp, đã thấy, đã gỡ. Hết lỗi thì xóa dòng. Tên và số tài khoản đọc lúc hiện, không lưu.
- `src/main/alerts.ts` ghép: `sync()` bỏ cảnh báo không còn đúng (proxy chạy lại, xóa, không ai dùng; tài khoản xóa hoặc đổi loại) và tính lại hết hạn. Gọi mỗi phút và mỗi khi danh sách proxy đổi.
- `src/main/proxy-monitor.ts`: lịch kiểm tra. Có mạng hay không: gọi thẳng cùng dịch vụ trả IP (không qua proxy, không cookie, không gắn với tài khoản nào); dịch vụ đó hỏng thì cũng không báo nhầm.
- `src/main/sign-ins.ts`: không mở phiên của tài khoản đang đóng (mỗi phiên tốn RAM). Tài khoản đang mở thì xem cookie khi cookie đổi; lưu lại **hạn** của cookie (bảng `sign_ins`, không có giá trị), nên tài khoản đang đóng hết hạn vẫn báo được. Tài khoản có từ trước, chưa mở lần nào từ bản này thì chưa theo dõi.

## Ảnh hưởng MCP

- Tool mới `list_alerts` (tổng 66): cảnh báo đang có, chỉ tài khoản AI được thấy. Không có tool gỡ cảnh báo.
- `list_proxies`, `create_proxy`, `update_proxy` có `expires_on`. `check_proxies` thấy lỗi thì hẹn kiểm tra lại như nút Kiểm tra.
- `list_activity` có trường `expiresOn`. `MCP_INSTRUCTIONS` nói về `list_alerts`.
- Không trả cookie, hạn cookie, tên đăng nhập.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, `db.ts`, `proxy-store.ts`, `proxy-service.ts`, `sign-ins.ts`, `alerts.ts`, IPC, preload, MCP, `index.ts`, `App.tsx`, `NotificationPanel.tsx`, `ProxiesScreen.tsx`, `SettingsScreen.tsx`, i18n, CSS, e2e, ảnh, tài liệu |
| DeepSeek | Task 1: kho cảnh báo. Task 2: lịch kiểm tra proxy. Task 3: chữ thông báo Windows. Task 4: nhóm "Cần xử lý" và nút bật tắt. Task 5: ngày hết hạn ở hộp proxy và ô trong bảng |

## Review Focus

- Rớt mạng 1 phút: không báo loạt proxy lỗi.
- Đăng nhập lại (cookie bị xóa rồi đặt lại trong vài giây): không báo đăng xuất.
- Tên proxy có `{{ }}`, `<b>`: hiện nguyên văn.
- Đổi ngày hết hạn sang xa hơn: cảnh báo mất; gần tới lại thì báo lại.
- 100 tài khoản cùng hết hạn: một thông báo Windows, bảng không dài vô tận.

## Task 1: Kho cảnh báo

Sửa `src/main/alert-store.ts` (khung có sẵn: giữ nguyên export, chữ ký, chú thích). Test: `src/main/alert-store.test.ts`. Bảng đã có trong `db.ts`: `alerts(kind, target_id, since ISO, stage, seen 0/1, dismissed 0/1, PRIMARY KEY (kind, target_id))`. Dùng `node:sqlite` đồng bộ như `src/main/activity-log.ts`.

- `raise`: chưa có dòng → thêm (`since` = now ISO, `seen` 0, `dismissed` 0), `onChange()`, trả true. Có dòng, `stage` mới lớn hơn → đổi `stage`, `since` = now, `seen` 0, `dismissed` 0, `onChange()`, true. `stage` mới nhỏ hơn → chỉ đổi `stage`, `onChange()`, false. Bằng → không làm gì, false.
- `resolve`: xóa dòng. `keepOnly`: xóa các dòng của `kind` có `target_id` không nằm trong `ids` (đọc `ids(kind)` rồi xóa từng dòng, để `ids` nhiều phần tử không vượt giới hạn tham số). `dismiss`: `dismissed` = 1. `markSeen`: mọi dòng `seen` = 1.
- `onChange()` chỉ gọi khi có dòng đổi, mỗi lần gọi hàm tối đa một lần.
- `list()`: `dismissed = 0`, `ORDER BY since DESC, kind, target_id`. `ids(kind)`: cả dòng đã gỡ, theo `target_id`.

## Task 2: Lịch kiểm tra proxy

Sửa `src/main/proxy-monitor.ts` (khung có sẵn: giữ nguyên export, chữ ký, chú thích). Test: `src/main/proxy-monitor.test.ts`. Chỉ dùng `Date.now`, `setTimeout`.

- Trạng thái: `checkedAt: Map<number, number>` (lần kiểm tra xong gần nhất, ms), `busy: Set<number>`, `pending: Map<number, timer>` (đã lỗi một lần, đang hẹn kiểm tra lại).
- `tick()`: khóa thì thôi. Với mỗi id không trùng trong `watched()`: bỏ qua nếu đang `busy`, đang `pending`, hoặc `Date.now() - checkedAt < PROXY_CHECK_MS`; còn lại gọi `check(id, false)`.
- `check(id, second)`: khóa hoặc `busy` thì thôi. Thêm vào `busy`, `await probe(id)`; luôn bỏ khỏi `busy` khi xong. Probe ném lỗi hoặc trả null: xóa `checkedAt` của id, dừng. Kết quả tốt: `record`, đặt `checkedAt`. Kết quả lỗi: `await online()` (ném lỗi coi như false); không có mạng → xóa `checkedAt`, không `record`, dừng; có mạng → `record`, đặt `checkedAt`, rồi `second` thì `down(id)`, không thì `schedule(id)`.
- `schedule(id)`: đã `pending` thì thôi; hẹn `PROXY_CONFIRM_MS` rồi bỏ khỏi `pending` và `check(id, true)`.
- `failed(id)`: đang `busy` hoặc `pending` thì thôi, còn lại `schedule(id)`.
- `stop()`: hủy mọi hẹn, và lần kiểm tra đang chạy dở không được hẹn thêm hay báo gì nữa.
- Không để promise nào bị bỏ lửng (dùng `void`), không ném lỗi ra ngoài.

## Task 3: Chữ thông báo Windows

Sửa `src/main/alert-toast.ts` (khung có sẵn: giữ nguyên export, chữ ký). Test: `src/main/alert-toast.test.ts` ghi đúng từng câu. Đọc `src/shared/alerts.ts` (`daysUntil`). Chữ vi và en viết thẳng trong file này (main không dùng i18next).

- Câu của một cảnh báo (dùng cho tiêu đề khi có một, và từng dòng khi có nhiều): theo test. Tên tài khoản: `Loại #id (tên)`, bỏ phần không có.
- Hết hạn, `days = daysUntil(expiresOn, now)`: < 0 đã hết hạn; 0 hôm nay; 1 ngày mai; còn lại "còn N ngày".
- Một cảnh báo: thân là câu về số tài khoản (0 thì bỏ câu đó) nối với "Bấm để xem." bằng một dấu cách; `signedOut` có câu riêng.
- Nhiều: tiêu đề đếm; thân tối đa 3 dòng nối `\n`: đúng 3 cảnh báo trở xuống thì hiện đủ, hơn 3 thì 2 câu đầu và dòng "và N việc khác".

## Task 4: Nhóm "Cần xử lý" và nút bật tắt

Sửa `src/renderer/src/alert-text.ts`, `src/renderer/src/hooks/useAlerts.ts`, `src/renderer/src/components/AlertGroup.tsx`, `src/renderer/src/components/AlertToastSetting.tsx` (khung có sẵn: giữ nguyên export và props). Test: `AlertGroup.test.tsx`, `AlertToastSetting.test.tsx`. Chữ đã có trong `vi.json`, `en.json` dưới `notifications.alerts.*` và `alertToast.*`; CSS do Claude viết. Đừng sửa các file đó.

- `alertSentence`: khóa dưới `notifications.alerts`: `proxyDown` (accounts 0) hoặc `proxyDownBlocked` với `count: accounts`; `proxyExpiry` theo `daysUntil(expiresOn, now)` của `src/shared/alerts.ts`: < 0 `expired`, 0 `expiresToday`, 1 `expiresTomorrow`, còn lại `expiresIn` với `count`; `signedOut`. Gọi `t` với `target: '\u0002'` rồi tách chuỗi ở ký tự đó, thay bằng một đoạn đậm (không đưa tên vào `t`). Bỏ đoạn rỗng. Tên: proxy → `name`; tài khoản → `typeName`, `#id`, `(name)` cách nhau một dấu cách, bỏ phần không có.
- `useAlerts`: đúng mẫu `useActivity.ts`, gọi `window.api.getAlerts()` và `window.api.onAlertsChanged`.
- `AlertGroup`: `items` rỗng thì trả null. `<div role="group" aria-labelledby="noti-group-alerts">` có `<h3 className="noti-section" id="noti-group-alerts">` `notifications.alerts.title`, rồi các dòng. Mỗi dòng `<button type="button" className="noti-row noti-alert">`, thêm ` noti-alert-warning` khi `proxyExpiry` và `daysUntil >= 0`; trong có `<span className="noti-icon" aria-hidden="true">` (`GlobeIcon` cho proxy, `UserIcon` cho `signedOut`, từ `./icons`) và `<span className="noti-text">` gồm câu (đoạn đậm bằng `<strong>`, còn lại `<span>`), dấu cách, `<time dateTime={since}>` bằng `activityTime(t, since, now, i18n.language)`. Bấm → `onOpen(item)`. Chuột phải (`preventDefault`) → `MenuList at={{ x: clientX, y: clientY }}` một mục `notifications.alerts.dismiss` → `onDismiss(item)`; đóng menu → `onMenuClosed()`; `key` của `MenuList` đổi theo dòng. Mẫu: `NotificationPanel.tsx`.
- Hiện `ALERTS_SHOWN` dòng đầu; còn nữa thì có `<button type="button" className="btn btn-ghost btn-sm noti-alert-more">` `notifications.alerts.more` với `count` = số dòng ẩn; bấm thì hiện hết.
- `AlertToastSetting`: `<div className="alert-toast-setting">` có `<label>` bọc `<input type="checkbox">` và `<span>` `alertToast.label`; dưới là `<p className="field-hint" id=…>` `alertToast.hint`, nối bằng `aria-describedby`. Lúc đầu gọi `getAlertToasts()`, chưa có kết quả thì ô tắt (`disabled`). Bấm → `setAlertToasts(next)`, lấy giá trị trả về; lỗi thì giữ giá trị cũ và hiện `<p className="field-error" role="alert">` `alertToast.error`. Mẫu: `ThemePicker.tsx`.

## Task 5: Ngày hết hạn ở hộp proxy và ô trong bảng

Sửa `src/renderer/src/components/ProxyDialog.tsx`, `src/renderer/src/proxy-cells.ts`, `src/renderer/src/components/CellEditor.tsx`: chỉ thêm đúng phần dưới, giữ nguyên phần còn lại. Test: `ProxyDialog.test.tsx`, `cells.test.ts`, `CellEditor.test.tsx`.

- `ProxyDialog`: state `expiresOn` (chuỗi, `proxy?.expiresOn ?? ''`), gửi trong `raw` là `expiresOn: expiresOn === '' ? null : expiresOn`. Thêm `'expiresOn'` vào `Field`, vào `problemFrom` (khóa `proxies.form.errors.expiresOn`) và vào bảng giá trị đúng của `collectFieldErrors` (`expiresOn: { expiresOn: null }`). Ô mới chiếm chỗ của `<div className="proxy-form-spacer" aria-hidden="true" />` cạnh Giao thức: `<div className="field">`, nhãn `proxies.form.expiresOn` + `optional` như các ô khác, `<input id="proxy-expiresOn" className="input" type="date" min="2000-01-01" max="2100-12-31">`, `<div className="field-extra">` có lỗi khi sai, còn lại `<p className="field-hint" id="proxy-expiresOn-hint">` `proxies.form.expiresHint` với `aria-describedby` trỏ tới nó (sai thì trỏ tới câu lỗi như `invalid()`).
- `proxy-cells.ts`: `'expiresOn'` vào cuối `EDITABLE`; `proxyCellText` trả `p.expiresOn ?? ''`; `proxyInputWith` chỉ đặt `raw.expiresOn` khi `key === 'expiresOn'` ('' → null); `proxyCellError` trả `proxies.form.errors.expiresOn` cho cột này.
- `CellEditor`: `kind` thêm `'date'`: như `text` nhưng `type="date"`, `min="2000-01-01"`, `max="2100-12-31"`.

## Kết quả

DeepSeek viết cả 5 task, mỗi task một lần gọi, đạt test ngay: task 1 (8.034 token), 2 (11.362), 3 (5.495), 4 (27.208), 5 (32.261). Tổng 84.360 token.

E2E `scripts/e2e/canh-bao.mjs` dùng app thật, proxy giả tắt giữa chừng và client MCP thật: 35/35 ở ba theme, 1280×860 và 900×600, tiếng Việt và tiếng Anh. Bị đăng xuất báo sau khoảng 15 giây, proxy lỗi sau khoảng 60 giây. Thông báo Windows trong e2e được chặn lại để đọc chữ và bấm thử; chưa thử trên Windows thật.

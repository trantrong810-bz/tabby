# Hộp Thêm tài khoản mới, ô mật khẩu có nút mắt, tên gợi nhớ tự điền

Chủ dự án duyệt ảnh mẫu 2026-12-25 (chọn 1A, 2A, 3A). Một PR, bản minor.

## Phạm vi

- **Hộp Thêm tài khoản**, thứ tự: Loại, Tên gợi nhớ, khung "Thông tin đăng nhập (không bắt buộc)" (Cookie, đường kẻ, Tên đăng nhập và Mật khẩu cùng một hàng, Khóa 2FA), Nâng cao. Hộp Sửa cũng vậy, không có Loại và Cookie.
- Nút "Nhập cookie…" mở đúng hộp Cookie của màn Quản lý tài khoản. Cookie ở bản nháp, chỉ ghi vào tài khoản khi bấm Lưu.
- **Ô mật khẩu** (tài khoản, proxy) hiện chấm và có nút mắt, xem được cả mật khẩu đã lưu (1A). Xóa trống ô rồi Lưu là xóa mật khẩu; bỏ ô chọn "Xóa mật khẩu đã lưu". Ô PIN giữ nguyên.
- **Tên gợi nhớ** để trống thì hệ thống điền tên con vật, ở mọi đường tạo và sửa (hộp, ô trong bảng, nhập CSV, lưu từ trình duyệt Trống, AI). Tài khoản cũ đang trống được điền một lần (2A). Tên hệ thống đã điền **không bao giờ dùng lại**, kể cả khi tài khoản đã đổi tên hoặc xóa vĩnh viễn; hết tên thì thêm số (3A).
- **Icon trước tên loại** ở mọi ô chọn loại: hộp Thêm, Sửa nhiều, sửa trong ô, hộp Lưu tài khoản.
- **Chấm trạng thái proxy** (xanh, đỏ, xám khi chưa kiểm tra) ở đầu tên proxy tại mọi ô chọn proxy: hộp Thêm/Sửa, Sửa nhiều, sửa trong ô (chủ dự án thêm 2026-12-25). Ô proxy trên thanh địa chỉ đã có sẵn.
- Quản lý tài khoản: gộp hai nút Nhập, Xuất thành "Nhập/Xuất" như Quản lý proxy.

## Cách làm

- Bảng `used_nicknames` (migration 20) giữ tên đã điền. `repository.ts` chọn tên ở một chỗ nên mọi đường vào đều có. Danh sách theo ngôn ngữ app; điền cho tài khoản cũ khi giao diện báo ngôn ngữ lúc khởi động.
- Mật khẩu chỉ sang giao diện qua `revealAccountPassword`, `revealProxyPassword`, lúc bấm nút mắt; app khóa thì bị chặn như mọi kênh khác.
- `<select>` kiểu mới của Chromium (`appearance: base-select`) để vẽ icon trong danh sách, vẫn là ô chọn gốc (bàn phím, trình đọc màn hình).

## Ảnh hưởng MCP

- Sửa mô tả `create_account`, `update_account`: để trống `nickname` thì hệ thống điền tên con vật, kết quả trả tên đã điền. Không thêm, không bỏ tool.
- Xem mật khẩu, cookie nháp **không** đưa vào MCP: AI không đọc được mật khẩu và cookie.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test, `src/shared`, migration, `repository.ts`, IPC, preload, MCP, `AccountsScreen.tsx` và `styles.css` (trên 25 KB), i18n, ảnh, tài liệu |
| DeepSeek | Task 1: tên con vật. Task 2: ô mật khẩu. Task 3: ô chọn loại. Task 4: cookie nháp. Task 5: hộp Thêm/Sửa tài khoản. Task 6: hộp proxy |

## Task 1: Tên con vật

Sửa `src/main/animal-names.ts` (khung có sẵn, giữ export và chữ ký). Test: `animal-names.test.ts`.

- `ANIMAL_NAMES.vi`, `ANIMAL_NAMES.en`: mỗi danh sách ít nhất 120 tên con vật có thật, thông dụng, không trùng, chữ cái đầu viết hoa phần còn lại viết thường (tiếng Việt: "Cáo", "Gấu trúc", "Chim cánh cụt"; tiếng Anh: "Fox", "Red panda"). Thứ tự cố định, xáo trộn, không theo vần. Tên đầu tiên là "Cáo" và "Fox". Không dùng tên dễ xúc phạm khi gọi tài khoản (chó, lợn, khỉ, đỉa, giòi, rệp; dog, pig, monkey, ape, leech, rat, cockroach).
- `nextAnimalName(used, names)`: tên đầu tiên trong `names` không có trong `used` (so sánh sau `trim`, không phân biệt hoa thường, `toLocaleLowerCase('vi')`). Hết thì thử cả danh sách với đuôi " 2", rồi " 3"… `names` rỗng thì trả ''.

## Task 2: Ô mật khẩu

Sửa `src/renderer/src/components/PasswordInput.tsx` (khung có sẵn, giữ props). Dùng `EyeIcon`, `EyeOffIcon` của `icons.tsx`. Test: `PasswordInput.test.tsx`.

- `value` null = đã có mật khẩu lưu, chưa ai sửa. Ô `type="password"` hiện `SAVED_DOTS`; bấm vào ô (focus) thì chọn hết chữ.
- Khi `value` null và chưa xem: gõ hay dán thì bỏ hết chữ chấm (ký tự `•`), gọi `onChange` với phần còn lại; xóa bớt thì `onChange('')`.
- Nút mắt là `<button type="button" className="password-eye">` trong `<div className="password-field">`, đứng sau input, `aria-label` và `title` là `password.show` / `password.hide`, không có `aria-pressed`. Bấm thì đổi `type` text/password. Khi `value` null và chưa có mật khẩu đã xem: gọi `onReveal`, đợi xong mới hiện, giữ mật khẩu trong state riêng (cha vẫn thấy null); trong lúc đợi nút `disabled`. Trả null hoặc lỗi: `<p className="field-error" role="alert">` với `password.failed`, ô vẫn che. Bấm ẩn thì che lại nhưng không cần gọi lại lần sau.
- Đang xem mật khẩu đã lưu mà sửa thì `onChange` nhận đúng chữ mới.
- Các thuộc tính khác (`id`, `className`, `aria-*`, `maxLength`…) chuyển thẳng xuống input. `autoComplete="new-password"`, `spellCheck={false}`.
- Kết quả của `onReveal` về sau khi component đã gỡ, hoặc sau khi `value` đã khác null, thì bỏ.

## Task 3: Ô chọn có hình trước tên

Sửa `src/renderer/src/components/IconSelect.tsx` (khung có sẵn), rồi dùng nó trong `CellEditor.tsx`, `SaveTypeDialog.tsx`, `BulkEditDialog.tsx`. Đọc `icon-options.tsx` (`typeOptions`, `proxyOptions`). Test: `IconSelect.test.tsx`, `CellEditor.test.tsx`, `SaveTypeDialog.test.tsx`, `BulkEditDialog.test.tsx`.

- `IconSelect` là `<select className="… icon-select">`. Con đầu tiên: `<button type="button">` chứa `icon` và `<span>` tên của lựa chọn đang chọn. Rồi mỗi `<option value title={o.hint}>` gồm `o.icon` và `<span>{o.label}</span>`. `className` của cha đứng trước, cách một dấu cách. Thuộc tính khác chuyển thẳng xuống `select`.
- `CellEditor`: `options` là `IconOption[]`; có lựa chọn nào mang `icon` thì dùng `IconSelect`, không thì giữ `select` cũ. Hành vi không đổi.
- `SaveTypeDialog`: `IconSelect` với `{ value: NEW_TYPE, label }` không icon, rồi `...typeOptions(types)`.
- `BulkEditDialog`: ô Loại dùng `typeOptions(others)`, ô Proxy dùng `proxyOptions(proxies, t)`.

## Task 4: Cookie nháp

Sửa `src/renderer/src/cookie-draft.ts` (khung có sẵn). Đọc `cookie-source.ts`, `src/shared/cookies.ts`. Test: `cookie-draft.test.ts`.

- Giữ danh sách trong bộ nhớ; mỗi mục có `id` tăng dần, không dùng lại. Trùng `cookieId` thì bản sau thay bản trước, giữ `id` cũ và vị trí cũ.
- `save(cookie, null)` thêm; `save(cookie, original)` thay mục có `original.id`, giữ `id` và vị trí; nếu trùng `cookieId` với mục khác thì bỏ mục khác. Kiểm bằng `validateCookieRecord` trước, sai thì ném lỗi, không đổi gì. Bản ghi lưu không có trường `id`, `error`.
- `remove` nhớ các mục vừa xóa và vị trí; `undoRemove` đặt lại đúng vị trí lần xóa gần nhất (mục nào đã có bản mới cùng `cookieId` thì bỏ qua), chưa xóa gì thì ném lỗi.
- `importText` dùng `parseCookieImport`; `importFile` dùng `window.api.pickCookieFile()`, null thì trả null. Trả `{ imported: số cookie đọc được, failed: 0 }`. Tổng quá `MAX_IMPORT_COOKIES` thì ném lỗi, không đổi gì.
- `exportText`: `navigator.clipboard.writeText(formatCookies(…))`, trả số cookie. `exportFile`: `window.api.saveCookieRecordsFile(bản ghi, format)`.
- `list` trả bản sao. Mỗi lần danh sách đổi thì gọi `onCount(số cookie)`. `cookies()` trả bản ghi không có `id`.

## Task 5: Hộp Thêm/Sửa tài khoản

Sửa `src/renderer/src/components/AccountForm.tsx`. Đọc `PasswordInput.tsx`, `IconSelect.tsx`, `icon-options.tsx`, `cookie-draft.ts`, `CookieManagerDialog.tsx`, `Field.tsx`. Test: `AccountForm.test.tsx`.

- Thứ tự ô: Loại (chỉ khi thêm, `IconSelect` với `value` dạng chuỗi), Tên gợi nhớ (`note={t('form.nicknameNote')}`, bỏ `optional`; `placeholder` là `window.api.suggestNickname()` lấy lúc mở, lỗi thì trống), khung đăng nhập, Nâng cao (giữ nguyên, riêng ô Proxy dùng `IconSelect` với `proxyOptions(proxies, t)`; ô Loại dùng `typeOptions(types)`, cả hai ở `icon-options.tsx`).
- Khung: `<fieldset className="form-section form-login"><legend>{t('form.loginGroup')} <span className="optional">{t('common.optional')}</span></legend>…`. Khi thêm: `<div className="form-cookie">` gồm `<span className="field-label" id="account-cookies-label">{t('form.cookies')}</span>` và `<div className="form-cookie-row">` có nút `btn` `t('form.cookiesButton')` và `<span className="field-hint" role="status">{t('form.cookiesCount', { count })}</span>`; rồi lỗi `cookies` nếu có (`field-error`, `role="alert"`); rồi `<hr className="form-divider" />`. Tiếp theo `<div className="form-row">` có Tên đăng nhập và Mật khẩu (`PasswordInput`), rồi Khóa 2FA và ô "Xóa khóa 2FA đã lưu" như cũ. Các ô trong khung không có `optional`.
- Mật khẩu: state `string | null`, ban đầu null khi `account.hasPassword`, không thì ''. `onReveal` gọi `window.api.revealAccountPassword(account.id)`. Lưu: null thì không gửi; '' thì gửi `password: null` chỉ khi `account.hasPassword`; còn lại gửi chữ.
- Hộp Cookie: `CookieManagerDialog` với `title={t('form.newCookiesTitle')}`, nguồn là `createCookieDraft` tạo một lần, render **ngoài** `<Dialog>` của form (cùng cấp, trong fragment).
- Lưu khi thêm: tạo tài khoản, rồi secrets, lifecycle, proxy như cũ, cuối cùng nếu có cookie thì `importCookiesText(id, toCookieJson(draft.cookies()))` (`toCookieJson` ở `src/shared/cookies.ts`); `failed > 0` hoặc ném lỗi thì báo lỗi ô `cookies`, không đóng.
- Tài khoản đã tạo mà bước sau lỗi: giữ tài khoản đó trong ref; bấm Lưu lại thì `updateAccount` thay vì tạo thêm (tên gợi nhớ trống thì gửi tên đã được điền), ô Loại bị khóa (`disabled`); Hủy hay Esc thì gọi `onDone` để danh sách tải lại.

## Task 6: Hộp proxy

Sửa `src/renderer/src/components/ProxyDialog.tsx`. Đọc `PasswordInput.tsx`. Test: `ProxiesScreen.test.tsx`.

- Ô mật khẩu dùng `PasswordInput` (giữ `id="proxy-password"`, `className="input"`, `invalid('password')`), state `string | null`, ban đầu null khi `proxy?.hasPassword`, không thì ''. `onReveal` gọi `window.api.revealProxyPassword(proxy.id)`.
- Gửi: null thì bỏ `password` khỏi dữ liệu; '' thì `password: null`; còn lại gửi chữ. Bỏ `clearPassword` và ô chọn của nó. Sửa chú thích đầu component cho khớp.

## Kết quả

DeepSeek: task 1 35.484 token, task 2 57.363, task 3 95.654, task 4 52.929, task 5 137.288, task 6 8.552. Tổng 387.270 token. Task 1–5 bị script báo hỏng nhưng code dùng được: lỗi kiểm tra nằm ở test Claude viết (sai kiểu, sai chữ mong đợi), và task 5 hết trần 32.000 token ở lượt 2, 3. Claude sửa test, bỏ tên con vật dễ mất lòng và xáo trộn danh sách, sửa lỗi eslint ở cookie nháp, giữ tài khoản đã tạo thật thay vì tên gợi ý ở task 5.

Bài học: chạy `npm run typecheck` và eslint cho file test **trước** khi gọi `ds-task.mjs`; test sai kiểu làm mọi task đều đỏ. Danh sách của `IconSelect` nhận focus vào từng lựa chọn, nên ô sửa trong bảng phải bỏ qua `blur` khi focus vẫn nằm trong ô.

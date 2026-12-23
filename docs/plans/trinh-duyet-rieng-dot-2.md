# Trình duyệt riêng, đợt 2: trình duyệt "Trống" và nút Lưu tài khoản

Yêu cầu và quyết định: `trinh-duyet-rieng.md` (mục 2.5 và 4). Chủ dự án cho làm tiếp ngày 2026-12-23.

## Thiết kế

- Trình duyệt "Trống" là một mục của `TabManager` có **id âm** và partition riêng (`acc-<uid>` như tài khoản), nên cách ly, ngủ, trả RAM, số thứ tự dùng chung code sẵn có. MCP không thấy (chỉ trả tài khoản được phép).
- Danh sách và các tab lưu ở settings `blankBrowsers`. Mở app: hiện lại với chấm mờ, bấm vào mới tải.
- Lưu: tạo tài khoản mới rồi chép cookie của loại sang partition của nó. Sau đó cứ cookie đổi (3 giây một lần) thì chép lại. Chỉ nhớ SHA-256 của cookie nhận dạng. Đăng xuất thì tạm ngừng chép để tài khoản đã lưu không mất đăng nhập.
- Hai tab cùng loại dùng chung đăng nhập, nên lưu một tab thì tab kia cũng ghi "Đã lưu". Tab không thuộc loại nào thì chỉ tab đã bấm.
- Tài khoản đã lưu được mở riêng (chọn ở ô chọn, luôn chạy, MCP): chép lần cuối, tải trang sau khi chép xong, từ đó thôi chép.
- Đóng hẳn: chép lần cuối rồi xóa partition. Tắt app thì giữ.
- Nút + không còn mở hộp Thêm tài khoản; thêm bằng tay ở Quản lý tài khoản.
- Xóa loại thì đóng luôn trình duyệt "Trống" của loại đó.
- Chỉ chép cookie, không chép dữ liệu khác của trang (localStorage).

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, kiểu, test; file chỉ Claude sửa (`shared/*`, `preload`, `main/ipc.ts`, `main/tabs.ts`, `main/cookies.ts`); file lớn (`main/index.ts`, `Sidebar.tsx`, `App.tsx`, `styles.css`, `i18n/*.json`); đoạn sửa ngắn ở `AccountPicker.tsx`; ảnh, tài liệu, phát hành |
| DeepSeek | Task 1: danh sách trình duyệt "Trống" và chép cookie. Task 2: nút Lưu và hộp hỏi loại. Task 3: hộp hỏi khi còn tab chưa lưu |

Khung kiểu, tên props và khóa i18n đã có sẵn, giữ nguyên. Đổi tên tham số bỏ dấu `_`. Chú thích tiếng Việt, ngắn, chỉ nói điều code không nói được. Không thêm thư viện, không dùng `any`, không tắt eslint.

## Task 1: Trình duyệt "Trống"

Sửa `src/main/blank-browsers.ts`. Đọc: `src/shared/type-match.ts` (`typeForUrl`, `typeSite`), `src/shared/cookies.ts` (`belongsToSite`). Test: `src/main/blank-browsers.test.ts`.

- Dữ liệu trong `Map<number, BlankRecord>`, nạp từ `read()` trong constructor: JSON mảng; bỏ mục sai kiểu (id không phải số nguyên âm, thiếu `uid`, `typeId`, `pages`, `links`...); hỏng hết thì rỗng. `list()`/`get()` trả bản ghi. Mỗi lần đổi thì `write(JSON)`, rỗng thì `write(null)`.
- `create`: id = nhỏ hơn mọi id từng có trong lần chạy (bắt đầu -1), `pages: []`, `activePageId: 0`, `links: []`.
- `remember`: chỉ giữ `id, home, url, title` của trang; giống bản đang có thì không ghi; id lạ thì bỏ qua.
- `state`: tài khoản của trang = link có `typeId` bằng loại của địa chỉ (`typeForUrl(types(), page.url, record.typeId)`); địa chỉ không khớp loại nào thì link có `pageId` của trang. Link mà `accountUid` trả null thì coi như không có. id lạ trả null.
- `locate(accountId)`: trong các link **còn `syncing`** của mọi trình duyệt: trang `pageId` nếu còn trong `pages`, không thì trang đầu tiên cùng loại, không thì trang chủ (không có trang nào thì null).
- `link`: bỏ link cũ cùng `typeId` rồi thêm link mới (`identity: null`, `syncing: true`), ghi, rồi chép ngay cho riêng link đó.
- Chép một link (`syncing`): lấy uid và loại (thiếu thì bỏ qua), `cookies(record.uid)` lọc theo `typeSite` bằng `belongsToSite`. Loại có `identityCookie`: tìm cookie tên đó, giá trị khác rỗng. Không có mà link đã có `identity`: đã đăng xuất, bỏ qua. Có và `identity` null: nhớ SHA-256 hex. Có và khác: xóa link, ghi, `onChanged()`, không chép. Còn lại `mirror(uid, cookies, site)`.
- `sync(id)`: chép lần lượt mọi link. `detach(accountId)`: chép link đó lần cuối rồi đặt `syncing: false` và ghi; `locate` phải thôi trả nó **ngay khi gọi**. `remove(id)`: bỏ khỏi danh sách và ghi **ngay**, rồi chép lần cuối bằng bản ghi đang giữ.
- Mọi việc chép của một trình duyệt xếp hàng, việc sau chờ việc trước xong. Lỗi cookie hay `mirror` thì bỏ qua; các promise không bao giờ reject.

## Task 2: Nút Lưu tài khoản và hộp hỏi loại

Sửa `src/renderer/src/components/SaveAccount.tsx`, `src/renderer/src/components/SaveTypeDialog.tsx`. Đọc: `src/shared/type-match.ts`, `src/renderer/src/components/Dialog.tsx`, `src/renderer/src/components/Field.tsx`. Test: `src/renderer/src/components/SaveAccount.test.tsx`, `src/renderer/src/components/SaveTypeDialog.test.tsx`.

- `SaveAccount`: `<div className="save-account">`. Trang đang xem = `tab.pages` có id `tab.activePageId`; tài khoản = `tab.blank?.saved[id]`. Có thì `<span className="save-account-done">` gồm `<CheckIcon />` (từ `./icons`) và `<span>` chữ `t('saveAccount.saved', { id })`. Chưa thì `<button type="button" className="btn btn-primary btn-sm">` chữ `saveAccount.button`; đang lưu thì `disabled` và `aria-busy="true"`.
- Bấm: `typeForUrl(types, page.url, tab.blank?.typeId)`; có loại thì `window.api.saveAccountFromPage(tab.id, page.id, type.id)` rồi `onSaved(id tài khoản)`; không thì mở `SaveTypeDialog`. Lỗi: `<span role="alert" className="save-account-error">` chữ `saveAccount.failed`, mất khi bấm lại hoặc sang trang khác.
- Trạng thái (hộp mở, lỗi, đang lưu) thuộc trang đã bấm: đổi trang hay trình duyệt thì bỏ. Đặt phần thân vào component con có `key={`${tab.id}:${page.id}`}`; không gọi `setState` thẳng trong effect.
- Hộp hỏi loại: loại mới thì `window.api.createAccountType({ name, homeUrl })` rồi lưu vào id của nó; lưu lỗi mà bấm lại **với đúng tên đó** thì không tạo loại lần nữa (nhớ trong ref). Xong thì đóng hộp và `onSaved`.
- `onPopupChange(true)` khi hộp mở, `false` khi đóng hoặc component mất lúc đang mở (effect theo trạng thái mở, giữ callback mới nhất trong ref, ghi ref trong `useEffect`).
- `SaveTypeDialog`: `<Dialog title={t('saveAccount.title')} onClose={onCancel} onSubmit noValidate bodyClassName="form-fields">`. `<p>` `saveAccount.message` với `host` = hostname bỏ `www.`. `<Field label={t('saveAccount.type')}>` bọc `<select>`: đầu tiên `saveAccount.newType` (value `new`, chọn sẵn), rồi tên các loại. Đang chọn loại mới thì `<Field label={t('saveAccount.newTypeName')}>` bọc ô chữ, giá trị đầu là `host`, `autoComplete="off"`, `spellCheck={false}`. Tên (đã trim) rỗng: lỗi `saveAccount.nameRequired` ở ô, gõ lại thì hết. Gửi: `onSave({ typeId })` hoặc `onSave({ name, homeUrl })` với `homeUrl` là gốc trang web (`new URL(url).origin + '/'`). Lỗi: `<p className="field-error" role="alert">` `saveAccount.failed`. Nút Hủy (`common.cancel`, `type="button"`, `btn`) và nút chính (`type="submit"`, `btn btn-primary`, `saveAccount.button`, `disabled` + `aria-busy` khi đang gửi). Id ô dùng `useId`.

## Task 3: Hỏi khi còn tab chưa lưu

Sửa `src/renderer/src/components/UnsavedTabsDialog.tsx`. Đọc: `src/renderer/src/components/Dialog.tsx`, `src/shared/account-name.ts` (`accountShortName`). Test: `src/renderer/src/components/UnsavedTabsDialog.test.tsx`.

- `<Dialog>` không có `onSubmit`, `onClose={onCancel}`, tiêu đề `unsavedTabs.closeTitle` hoặc `unsavedTabs.switchTitle` với `name: accountShortName(switchTo)`.
- Thân: `<p>` `unsavedTabs.message` rồi `<ul className="unsaved-tabs">`, mỗi tab một `<li>`: `Tiêu đề (tên máy)`; tiêu đề trống thì chỉ tên máy; địa chỉ hỏng thì chỉ tiêu đề. Tên máy lấy nguyên `hostname`.
- Chân: nút Hủy đứng trước (`Dialog` tự focus nút đầu của chân khi thân không có ô nhập), rồi `<button type="button" className="btn btn-danger">` `unsavedTabs.close` hoặc `unsavedTabs.switch`.

# Nhập tài khoản từ CSV, cookie nhận dạng, hộp Cookie ở bảng, nhấp đúp

Chủ dự án chốt 2026-12-22 (chọn 1A–15A, "Làm đi"). Bản chốt đầy đủ ở `docs/quyet-dinh.md` (dòng 2026-12-22 "Nhập tài khoản").

## Thiết kế

**File nhập** (CSV hoặc dán từ Excel; dấu phân cách Tab, `;` hoặc `,` tự nhận; đọc cột theo thứ tự, cột thứ 8 trở đi bỏ qua; dòng đầu có Stt không phải số là tiêu đề):
Stt · Tên hiển thị (không bắt buộc) · Loại · Tên đăng nhập · Mật khẩu · Ghi chú · Cookies (JSON)

- Bắt buộc: Stt, Loại, và Cookies hoặc Tên đăng nhập + Mật khẩu. Loại so tên không phân biệt hoa thường; loại chưa có thì dòng lỗi (không tự tạo loại).
- Cookies: JSON kiểu Cookie-Editor / EditThisCookie; ≤ 2 MB, ≤ 5000 cookie mỗi dòng; một cookie sai thì cả dòng lỗi, hộp xem cookie chỉ ra cookie nào sai.
- Cả file ≤ 20 MB, ≤ 5000 dòng.

**Bắt trùng** (chỉ trên máy): cùng loại và (cùng tên đăng nhập không phân biệt hoa thường, hoặc cùng giá trị cookie nhận dạng của loại, hoặc cùng giá trị một cookie phiên quen biết: `xs`, `SID`, `__Secure-1PSID`, `__Secure-3PSID`, `__Secure-next-auth.session-token`, `sessionKey`…). So với tài khoản đã có trước, rồi với dòng hợp lệ đứng trước trong file. Chỉ xét cookie thuộc tên miền trang chủ loại. Dòng không có gì để so vẫn nhập, kèm "Không kiểm tra được trùng".

**Cookie nhận dạng** theo loại: ô trong hộp sửa loại, mục gập "Nâng cao: cookie nhận dạng". Facebook điền sẵn `c_user` (migration 17). Muse và Claude để trống: chưa chắc cookie nào chứa mã người dùng (Claude có cookie mã tổ chức, nhiều người chung tổ chức sẽ bị báo trùng nhầm).

**Bảo mật**: main đọc file (`src/shared/account-import.ts`, `src/main/account-import.ts`), giữ mật khẩu chữ thường của phiên nhập trong bộ nhớ tới khi hộp đóng, khóa app hoặc 30 phút không dùng. Giao diện nhận bản xem trước không có mật khẩu; giá trị cookie chỉ khi mở hộp xem cookie của một dòng. Mật khẩu lưu mã hóa như nhập tay. Không ghi log giá trị. MCP không có tool mới. "Chép dòng lỗi" do main ghi clipboard (có mật khẩu, để sửa rồi dán lại).

**Bảng tài khoản** (chủ dự án 2026-12-22, cùng PR): nhấp đúp vào ô sửa được thì sửa ô đó, ô khác không làm gì; Enter và nhấp đúp không mở tài khoản nữa, mở bằng "Đi tới" ở menu chuột phải. Bấm số ở cột Cookie mở hộp Cookie đầy đủ (kể cả khi tab chưa mở), đóng hộp thì đếm lại; tab đang mở (không phải "Đã đóng") thì có nút "Tải lại tab".

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch; kiểu, hợp đồng IPC, preload (`src/shared/*`, `src/preload/index.ts`); đọc file, kiểm tra dòng, bắt trùng, file mẫu, chép dòng lỗi (`src/shared/account-import.ts`); phần main giữ mật khẩu (`src/main/account-import.ts`, chủ dự án cho `skip owner`); kiểm tra đầu vào IPC (`src/main/ipc.ts`); migration 17 và repository (nhỏ); nối dây `src/main/index.ts`; i18n; nhấp đúp/Enter ở bảng; nút "Tải lại tab" và nút số cookie (nhỏ); khung props của hai hộp mới; mọi test; review; tài liệu; phát hành |
| DeepSeek | Task 1: ô cookie nhận dạng trong `AccountTypeForm.tsx`. Task 2: `AccountImportCookiesDialog.tsx`. Task 3a: `AccountImportTable.tsx`. Task 3b: `AccountImportSummary.tsx`. Task 3c: `AccountImportDialog.tsx`. Task 4: nối dây trong `AccountsScreen.tsx` |

**Thực tế (2026-12-22):** DeepSeek viết task 1, 2, 3a, 3b. Task 3c, 4 và phần tìm/lọc, màu trạng thái, icon loại trong hộp nhập do Claude viết trong channel, theo lời chủ dự án: "tao muốn mày làm tiếp ở trong channel này. Hoàn toàn. Không qua deepseek" (commit ghi `DeepSeek: skip owner`).

Lệnh chạy từng task (trên máy chủ dự án, `D:\dev\tabby`, nhánh `feat/nhap-tai-khoan`), chạy `--dry-run` trước:

```powershell
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 1 --write src/renderer/src/components/AccountTypeForm.tsx,src/renderer/src/components/form-error.ts --read .claude/skills/tabby-ui/SKILL.md,src/renderer/src/components/Field.tsx,src/renderer/src/field-errors.ts --test src/renderer/src/components/AccountTypeForm.identity.test.tsx,src/renderer/src/components/AccountTypeForm.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 2 --write src/renderer/src/components/AccountImportCookiesDialog.tsx --read .claude/skills/tabby-ui/SKILL.md,src/renderer/src/components/Dialog.tsx,src/renderer/src/components/EmptyState.tsx,src/shared/types.ts --test src/renderer/src/components/AccountImportCookiesDialog.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 3a --write src/renderer/src/components/AccountImportTable.tsx,src/renderer/src/account-import-reason.ts --read .claude/skills/tabby-ui/SKILL.md,src/shared/types.ts,src/renderer/src/components/AccountImportTable.test.tsx --test src/renderer/src/components/AccountImportTable.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 3b --write src/renderer/src/components/AccountImportSummary.tsx --read src/renderer/src/components/AccountImportTable.tsx,src/renderer/src/components/AccountImportSummary.test.tsx --test src/renderer/src/components/AccountImportSummary.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 3c --write src/renderer/src/components/AccountImportDialog.tsx --read src/renderer/src/components/Dialog.tsx,src/renderer/src/components/ConfirmDialog.tsx,src/renderer/src/components/AccountImportCookiesDialog.tsx,src/renderer/src/components/AccountImportTable.tsx,src/renderer/src/components/AccountImportSummary.tsx,src/renderer/src/account-import-reason.ts,src/shared/types.ts,src/renderer/src/components/AccountImportDialog.test.tsx --test src/renderer/src/components/AccountImportDialog.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 4 --write src/renderer/src/components/AccountsScreen.tsx --read src/renderer/src/components/AccountsTable.tsx,src/renderer/src/components/CookieDialog.tsx,src/renderer/src/components/AccountImportDialog.tsx --test src/renderer/src/components/AccountsScreen.import.test.tsx,src/renderer/src/components/AccountsScreen.test.tsx
```

Chữ giao diện đã có sẵn trong `vi.json`/`en.json` (khóa `accountImport.*`, `type.identity*`, `accounts.openCookies`, `accounts.reloadTab*`, `accounts.recentFilter*`, `form.errors.identityCookie`). Không sửa file i18n, `styles.css` hay file nào ngoài `--write`; cần CSS thì dùng class sẵn có (`btn`, `btn-sm`, `link-button`, `chip`, `chip-remove`, `chip-toggle`, `field-hint`, `field-error`, `table`…) và ghi vào báo cáo để Claude thêm.

## Task 1: Ô "Cookie nhận dạng" trong hộp sửa loại

Sửa `src/renderer/src/components/AccountTypeForm.tsx` và `src/renderer/src/components/form-error.ts`. Test: `AccountTypeForm.identity.test.tsx` (mới, đang đỏ) và `AccountTypeForm.test.tsx` (hai test lưu loại nay đòi `identityCookie: ''`).

- `form-error.ts`: thêm `'identityCookie'` vào cuối `FIELDS`.
- State `identityCookie` khởi từ `type?.identityCookie ?? ''`.
- Sau phần icon (sau `iconError`, trước lỗi chung), thêm mục gập giống mục "Nâng cao" của `AccountForm.tsx`:
  `<details className="form-advanced" open={advancedOpen} onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}>` với `<summary className="disclosure"><ChevronRightIcon />{t('type.identityTitle')}</summary>` (`ChevronRightIcon` từ `./icons`). Mặc định thu gọn (`useState(false)`).
- Trong mục: `<Field id="type-identity" label={t('type.identityCookie')} error={errorText('identityCookie')}>` chứa `<input value=… onChange=… maxLength={200} autoComplete="off" spellCheck={false} />`, rồi `<p className="field-hint">{t('type.identityHint')}</p>`.
- `submit`: `data = { name, homeUrl, identityCookie: identityCookie.trim() }`; thêm `identityCookie: { identityCookie: '' }` vào `safe` của `collectFieldErrors`. Có lỗi ở `identityCookie` thì mở mục (`setAdvancedOpen(true)`) rồi dừng. Gọi `updateAccountType(type.id, data)` / `createAccountType(data)` với đúng `data` này: luôn có `identityCookie`, kể cả khi rỗng.

## Task 2: Hộp chỉ xem cookie của một dòng

Viết thân `src/renderer/src/components/AccountImportCookiesDialog.tsx` (giữ nguyên props và chú thích đã có). Test: `AccountImportCookiesDialog.test.tsx`.

- Dùng `Dialog` (`title={t('accountImport.cookiesTitle', { stt })}`, `onClose`, footer có một nút `btn` "Đóng" = `t('accountImport.close')`).
- `cookies === null`: thân trống (đang tải). `cookies.length === 0`: `<EmptyState title={t('accountImport.cookiesEmpty')} />` (hoặc `<p>` nếu EmptyState cần props khác; đọc `EmptyState.tsx`).
- Ngược lại: `<table className="table">` có `<thead>` 6 cột: `accountImport.cookie.name|value|domain|path|expires|flags`. Mỗi cookie một `<tr>`: tên, giá trị (`title` là giá trị đầy đủ), tên miền, đường dẫn, hết hạn (`session` → `t('accountImport.cookie.session')`, không thì `new Date(expirationDate * 1000).toLocaleString(i18n.language)`), cờ = `['Secure' nếu secure, 'HttpOnly' nếu httpOnly].join(' · ')`.
- Cookie có `error`: ngay trong ô tên của hàng đó thêm `<div className="field-error">{t('accountImport.cookie.error', { reason: error })}</div>` (không thêm hàng).
- Không có ô nhập, nút sửa hay xóa.

## Task 3a: Bảng các dòng trong file nhập

Lần chạy đầu (2026-12-22) task 3 là một task lớn, cả 3 lần gọi chạm trần 16.000 token; nay chia thành 3a, 3b, 3c.

Viết thân `src/renderer/src/account-import-reason.ts` và `src/renderer/src/components/AccountImportTable.tsx` (giữ nguyên props và chữ ký). Test: `AccountImportTable.test.tsx`.

- `accountImportReason(t, row)`: `row.error` không có → `''`; có → `t('accountImport.error.<mã>', { field: t('accountImport.field.<errorDetail>'), count: errorDetail })`; chỉ tra `field` khi mã là `badField`, chỉ truyền `count` khi mã là `badCookies` (`Number(errorDetail)`).
- `<table className="table">`, `<thead>` 9 cột theo thứ tự `accountImport.col.stt|id|label|type|username|password|notes|cookies|status`. Mỗi dòng là component `memo` nhận `row`, `result`, hai hàm (file có tới 5000 dòng, mỗi lần nhập chỉ vẽ lại dòng đổi).
- Ô ID: kết quả `ok` thì `<button type="button" className="link-button" aria-label={t('accountImport.openAccount', { id })}>#{id}</button>` → `onOpenAccount(id)`; còn lại trống.
- Ô Mật khẩu: `t('accountImport.yes')` / `t('accountImport.no')` theo `hasPassword`. Ô Ghi chú: `title` = đầy đủ.
- Ô Cookie: `cookieCount > 0` thì nút `link-button` hiện số, `aria-label={t('accountImport.viewCookies', { stt })}` → `onViewCookies(row)`; bằng 0 thì trống.
- Ô Trạng thái, theo thứ tự ưu tiên (khóa `accountImport.status.*`): `'importing'` → `importing`; kết quả `ok` → `imported`, hoặc `importedCookiesFailed` với `count = cookiesFailed` khi > 0; kết quả `duplicate` → `duplicateAccount` (`id = duplicateOfAccount`); kết quả `failed` → `failed`; chưa nhập: `error` → `error` với `reason = accountImportReason(t, row)`; `duplicate` → `duplicateAccount` hoặc `duplicateRow` (`stt = duplicateOfStt`); `valid` → `valid`, kèm ` · ` + `noCheck` khi `noDuplicateCheck`.

## Task 3b: Bảng tổng kết theo loại

Viết thân `src/renderer/src/components/AccountImportSummary.tsx` (giữ nguyên props). Test: `AccountImportSummary.test.tsx`.

- `<table className="table">`, `<thead>` 3 cột `accountImport.summaryCol.type|ok|failed`. Mỗi loại một hàng theo thứ tự gặp trong file; khóa nhóm là `typeId`, không có `typeId` thì là `typeName`; tên là `typeName` của dòng đầu trong nhóm.
- Thành công = số dòng có kết quả `ok: true`, Lỗi = mọi dòng còn lại của nhóm. Hàng cuối `summaryCol.total` cộng cả hai.

## Task 3c: Hộp nhập tài khoản

Viết thân `src/renderer/src/components/AccountImportDialog.tsx` (giữ nguyên props), dùng lại `AccountImportTable`, `AccountImportSummary`, `accountImportReason`, `AccountImportCookiesDialog`. Test: `AccountImportDialog.test.tsx`.

**Bước 1 (dán):** `Dialog` tiêu đề `t('accountImport.title')`. Thân: `<Field id="import-text" label={t('accountImport.pasteLabel')}>` (từ `./Field`) với `<textarea rows={8} spellCheck={false} placeholder={t('accountImport.pastePlaceholder')}>`; hai `<p className="field-hint">`: `columnsHint`, `sampleHint`; `role="status"` cho `sampleSaved`; lỗi `role="alert"`, `t('accountImport.readFailed', { reason })`, lý do là phần sau `ValidationError: ` của `err.message` nếu có, không thì cả `message`. Footer: `sample` (`saveAccountImportSample()`, true → hiện `sampleSaved`), `pickFile` (`previewAccountImportFile()`, null → ở lại bước 1), nút chính `check` (tắt khi ô trống) gọi `previewAccountImportText(text)`.

**Bước 2 (danh sách):** giữ `preview` và `results: Map<index, AccountImportRowResult | 'importing'>` (tạo Map mới mỗi lần đổi).
- Dòng tóm tắt `t('accountImport.summary', { valid, error, duplicate })` đếm theo `row.status`; chip `<button type="button" className="chip-toggle" aria-pressed={…}>` (thêm class `selected` khi bật) `onlyErrors` lọc chỉ `status === 'error'`; rồi `<AccountImportTable>`. Hai hàm truyền xuống bảng dùng `useCallback`.
- `onViewCookies(row)`: mở `AccountImportCookiesDialog` với cookies `null`, gọi `getAccountImportCookies(sessionId, row.index)` rồi đặt vào state nếu hộp vẫn mở cho đúng dòng đó; lỗi thì đóng hộp. Đóng hộp thì bỏ cookie khỏi state.
- Footer: `back` (về bước 1, `discardAccountImport(sessionId)`, xóa `preview` và `results`; tắt khi đang nhập), `copyErrors` (khi có dòng lỗi: `copyAccountImportErrors(sessionId, reasons)`, `reasons[index] = accountImportReason(t, row)`; hiện `copiedErrors` với `count` trả về, `role="status"`), nút chính `t('accountImport.importButton', { count: số dòng valid })` (tắt khi 0 hoặc đang nhập).

**Nhập:** tuần tự (`await` từng dòng) gọi `importAccountRow(sessionId, index)` cho mọi dòng `valid` theo thứ tự; trước mỗi dòng đặt `'importing'`. Cờ dừng bằng `useRef`: đã dừng thì không gọi dòng tiếp. Dòng ném lỗi → `{ ok: false, reason: 'failed' }`. Trong lúc nhập hiện `t('accountImport.progress', { done, total })`.

**Xong:** dưới bảng danh sách hiện `<h3>{t('accountImport.doneTitle')}</h3>`, `<AccountImportSummary rows results />` (đủ mọi dòng, không theo chip lọc), `<p className="field-hint">{t('accountImport.deleteFileReminder')}</p>`. Footer chỉ còn `viewImported` và `close`.

**Đóng** (nút X, Esc, nút Đóng): đang nhập thì hiện `ConfirmDialog` (`title=confirmCloseTitle`, `message=confirmCloseBody`, `confirmLabel=confirmCloseOk`, `onConfirm` là hàm async); xác nhận thì đặt cờ dừng, `discardAccountImport(sessionId)`, `onClose()` (không chờ dòng đang nhập dở). Không đang nhập: có phiên thì `discardAccountImport(sessionId)`, rồi `onClose()`.
- Bấm ID (`onOpenAccount(id)`) và `viewImported` (`onViewImported(các accountId ok, theo thứ tự)`) cũng gọi `discardAccountImport(sessionId)` trước, vì màn cha đóng hộp ngay; bấm ID khi đang nhập thì không làm gì.

## Task 4: Nối dây ở màn Quản lý tài khoản

Sửa `src/renderer/src/components/AccountsScreen.tsx` (chỉ file này). Test: `AccountsScreen.import.test.tsx` (mới) và `AccountsScreen.test.tsx` (giữ xanh).

- Toolbar: nút `btn` "Nhập tài khoản" (`t('accountImport.button')`) đặt ngay trước nút "Cột"; bấm thì mở `<AccountImportDialog>`.
- `onViewImported(ids)`: đóng hộp, đặt state `recentIds: ReadonlySet<number> | null`; khi khác null, bảng chỉ hiện tài khoản có id trong đó (lọc thêm sau các bộ lọc khác) và danh sách chip đang lọc (`ul.filter-chips`, hiện cả khi chỉ có chip này) có `<li className="chip">{t('accounts.recentFilter', { count })}<button type="button" className="chip-remove" aria-label={t('accounts.recentFilterClear')} title=…><CloseIcon /></button></li>` theo đúng mẫu các chip sẵn có; bấm thì đặt lại null. Không lưu vào trạng thái đã nhớ.
- `onOpenAccount(id)`: đóng hộp, bỏ `recentIds` nếu id không nằm trong đó, chọn đúng hàng đó (`setSelection` một id, như bấm hàng). Không thêm code cuộn: bảng ảo hóa, chưa có hàm cuộn tới hàng.
- Phím Esc của màn (listener ở `window`) bỏ qua khi hộp nhập hoặc hộp Cookie đang mở.
- Cột Cookie: truyền `onOpenCookies={(account) => setCookieFor(account)}` cho `AccountsTable`. Khi `cookieFor` khác null, vẽ `<CookieDialog accountId={a.id} accountName={tên đầy đủ như ở thanh địa chỉ: accountDisplayName} pageUrl="" pages={[]} activePageId={0} onClose={…} onReloadTab={…} />`.
  - `onReloadTab` chỉ khi `statusFor(a.id)` là `'active'`, `'running'` hoặc `'sleeping'`: gọi `void window.api.reload(a.id)`.
  - `onClose`: đóng hộp và đếm lại cookie của loại tài khoản đó bằng hàm đếm sẵn có (`loadCookies([a.typeId])`). Sửa `loadCookies` để gộp vào số đã có (`setCookieCounts((prev) => Object.assign({}, prev, ...parts))`), không thay hết, để số của loại khác không mất.

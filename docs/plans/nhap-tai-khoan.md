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
| DeepSeek | Task 1: ô cookie nhận dạng trong `AccountTypeForm.tsx`. Task 2: `AccountImportCookiesDialog.tsx`. Task 3: `AccountImportDialog.tsx`. Task 4: nối dây trong `AccountsScreen.tsx` |

Lệnh chạy từng task (trên máy chủ dự án, `D:\dev\tabby`, nhánh `feat/nhap-tai-khoan`), chạy `--dry-run` trước:

```powershell
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 1 --write src/renderer/src/components/AccountTypeForm.tsx,src/renderer/src/components/form-error.ts --read .claude/skills/tabby-ui/SKILL.md,src/renderer/src/components/Field.tsx,src/renderer/src/field-errors.ts --test src/renderer/src/components/AccountTypeForm.identity.test.tsx,src/renderer/src/components/AccountTypeForm.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 2 --write src/renderer/src/components/AccountImportCookiesDialog.tsx --read .claude/skills/tabby-ui/SKILL.md,src/renderer/src/components/Dialog.tsx,src/renderer/src/components/EmptyState.tsx,src/shared/types.ts --test src/renderer/src/components/AccountImportCookiesDialog.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 3 --write src/renderer/src/components/AccountImportDialog.tsx --read .claude/skills/tabby-ui/SKILL.md,src/renderer/src/components/Dialog.tsx,src/renderer/src/components/ConfirmDialog.tsx,src/renderer/src/components/AccountImportCookiesDialog.tsx,src/shared/types.ts --test src/renderer/src/components/AccountImportDialog.test.tsx
node scripts/ds-task.mjs --plan docs/plans/nhap-tai-khoan.md --task 4 --write src/renderer/src/components/AccountsScreen.tsx --read src/renderer/src/components/AccountsTable.tsx,src/renderer/src/components/CookieDialog.tsx,src/renderer/src/components/AccountImportDialog.tsx --test src/renderer/src/components/AccountsScreen.import.test.tsx,src/renderer/src/components/AccountsScreen.test.tsx
```

Chữ giao diện đã có sẵn trong `vi.json`/`en.json` (khóa `accountImport.*`, `type.identity*`, `accounts.openCookies`, `accounts.reloadTab*`, `accounts.recentFilter*`, `form.errors.identityCookie`). Không sửa file i18n, `styles.css` hay file nào ngoài `--write`; cần CSS thì dùng class sẵn có (`btn`, `btn-sm`, `link-button`, `chip`, `chip-remove`, `chip-toggle`, `field-hint`, `field-error`, `table`…) và ghi vào báo cáo để Claude thêm.

## Task 1: Ô "Cookie nhận dạng" trong hộp sửa loại

Sửa `src/renderer/src/components/AccountTypeForm.tsx` và `src/renderer/src/components/form-error.ts`. Test: `AccountTypeForm.identity.test.tsx` (mới, đang đỏ) và `AccountTypeForm.test.tsx` (đang xanh, phải giữ xanh).

- `form-error.ts`: thêm `'identityCookie'` vào cuối `FIELDS`.
- State `identityCookie` khởi từ `type?.identityCookie ?? ''`.
- Sau phần icon (sau `iconError`, trước lỗi chung), thêm mục gập giống mục "Nâng cao" của `AccountForm.tsx`:
  `<details className="form-advanced" open={advancedOpen} onToggle={(e) => setAdvancedOpen(e.currentTarget.open)}>` với `<summary className="disclosure"><ChevronRightIcon />{t('type.identityTitle')}</summary>` (`ChevronRightIcon` từ `./icons`). Mặc định thu gọn (`useState(false)`).
- Trong mục: `<Field id="type-identity" label={t('type.identityCookie')} error={errorText('identityCookie')}>` chứa `<input value=… onChange=… maxLength={200} autoComplete="off" spellCheck={false} />`, rồi `<p className="field-hint">{t('type.identityHint')}</p>`.
- `submit`: `data = { name, homeUrl, identityCookie: identityCookie.trim() }`; thêm `identityCookie: { identityCookie: '' }` vào `safe` của `collectFieldErrors`. Có lỗi ở `identityCookie` thì mở mục (`setAdvancedOpen(true)`) rồi dừng. Gọi `updateAccountType(type.id, data)` / `createAccountType(data)` với đúng `data` này.

## Task 2: Hộp chỉ xem cookie của một dòng

Viết thân `src/renderer/src/components/AccountImportCookiesDialog.tsx` (giữ nguyên props và chú thích đã có). Test: `AccountImportCookiesDialog.test.tsx`.

- Dùng `Dialog` (`title={t('accountImport.cookiesTitle', { stt })}`, `onClose`, footer có một nút `btn` "Đóng" = `t('accountImport.close')`).
- `cookies === null`: thân trống (đang tải). `cookies.length === 0`: `<EmptyState title={t('accountImport.cookiesEmpty')} />` (hoặc `<p>` nếu EmptyState cần props khác; đọc `EmptyState.tsx`).
- Ngược lại: `<table className="table">` có `<thead>` 6 cột: `accountImport.cookie.name|value|domain|path|expires|flags`. Mỗi cookie một `<tr>`: tên, giá trị (`title` là giá trị đầy đủ), tên miền, đường dẫn, hết hạn (`session` → `t('accountImport.cookie.session')`, không thì `new Date(expirationDate * 1000).toLocaleString(i18n.language)`), cờ = `['Secure' nếu secure, 'HttpOnly' nếu httpOnly].join(' · ')`.
- Cookie có `error`: thêm một `<tr>` ngay sau, `<td colSpan={6} className="field-error">{t('accountImport.cookie.error', { reason: error })}</td>`.
- Không có ô nhập, nút sửa hay xóa.

## Task 3: Hộp nhập tài khoản

Viết thân `src/renderer/src/components/AccountImportDialog.tsx` (giữ nguyên props). Test: `AccountImportDialog.test.tsx`.

**Bước 1 (dán):** `Dialog` tiêu đề `t('accountImport.title')`. Thân: `<Field id="import-text" label={t('accountImport.pasteLabel')}>` với `<textarea rows={8} spellCheck={false} placeholder={t('accountImport.pastePlaceholder')}>`; `<p className="field-hint">{t('accountImport.columnsHint')}</p>`; `<p className="field-hint">{t('accountImport.sampleHint')}</p>`; thông báo (`role="status"`) cho `sampleSaved`, lỗi (`role="alert"`, `t('accountImport.readFailed', { reason })`). Footer: "Tải file mẫu" (`saveAccountImportSample()`, true → hiện `sampleSaved`), "Chọn file" (`previewAccountImportFile()`, null → ở lại bước 1), nút chính "Kiểm tra" (tắt khi ô trống) gọi `previewAccountImportText(text)`.
- Lý do lỗi: lấy phần sau `ValidationError: ` của `err.message` nếu có, không thì cả `message`.

**Bước 2 (danh sách):** giữ `preview` (`sessionId`, `rows`) và `results: Map<index, AccountImportRowResult | 'importing'>`.
- Dòng tóm tắt `t('accountImport.summary', { valid, error, duplicate })` (đếm theo `row.status`), chip `<button type="button" className="chip-toggle" aria-pressed={…}>` (thêm class `selected` khi bật) "Chỉ xem dòng lỗi" lọc chỉ `status === 'error'`.
- `<table className="table">`, `<thead>` 9 cột theo thứ tự `accountImport.col.stt|id|label|type|username|password|notes|cookies|status`.
- Ô ID: kết quả `ok` thì `<button type="button" className="link-button" aria-label={t('accountImport.openAccount', { id })}>#{id}</button>` → `onOpenAccount(id)`; còn lại trống.
- Ô Mật khẩu: `t('accountImport.yes')` / `t('accountImport.no')` theo `hasPassword`. Ô Ghi chú: cắt 1 dòng (`title` = đầy đủ).
- Ô Cookie: `cookieCount > 0` thì nút `link-button` hiện số, `aria-label={t('accountImport.viewCookies', { stt })}`; bấm thì `getAccountImportCookies(sessionId, index)` và mở `AccountImportCookiesDialog` (cookies `null` khi đang tải). Đóng hộp xem thì bỏ cookie khỏi state.
- Ô Trạng thái, theo thứ tự ưu tiên: đang nhập → `status.importing`; kết quả `ok` → `status.imported`, hoặc `status.importedCookiesFailed` với `count = cookiesFailed` khi > 0; kết quả `duplicate` → `status.duplicateAccount` (`id = duplicateOfAccount`); kết quả `failed` → `status.failed`; chưa nhập: `error` → `status.error` với `reason = t('accountImport.error.<mã>', { field: t('accountImport.field.<errorDetail>'), count: errorDetail })`; `duplicate` → `status.duplicateAccount` hoặc `status.duplicateRow` (`stt = duplicateOfStt`); `valid` → `status.valid`, kèm ` · ` + `status.noCheck` khi `noDuplicateCheck`.
- Footer bước 2: "Dán lại" (về bước 1, gọi `discardAccountImport`), "Chép dòng lỗi" (khi có dòng lỗi: `copyAccountImportErrors(sessionId, reasons)` với `reasons[index]` = chữ lý do như ô Trạng thái nhưng không có tiền tố "Lỗi: "; hiện `copiedErrors` với `count` trả về), nút chính `t('accountImport.importButton', { count: số dòng valid })` (tắt khi 0 hoặc đang nhập).

**Nhập:** bấm nút chính thì lần lượt (tuần tự, `await` từng dòng) gọi `importAccountRow(sessionId, index)` cho mọi dòng `valid` theo thứ tự; trước mỗi dòng đặt `importing`. Dùng `useRef` cờ dừng: đã dừng thì không gọi dòng tiếp. Dòng ném lỗi → `{ ok: false, reason: 'failed' }`. Trong lúc nhập hiện `t('accountImport.progress', { done, total })`.

**Xong:** hiện `<h3>{t('accountImport.doneTitle')}</h3>`, bảng tổng kết (`<table className="table">`, `<thead>` 3 cột `summaryCol.type|ok|failed`), mỗi loại một hàng theo thứ tự gặp trong file (khóa là `typeName` như trong file; có `typeId` thì dùng tên viết như dòng đầu của loại đó): Thành công = số dòng `ok`, Lỗi = mọi dòng còn lại của loại; hàng cuối `summaryCol.total` cộng cả hai. Dưới bảng `<p className="field-hint">{t('accountImport.deleteFileReminder')}</p>`. Footer có "Xem tài khoản vừa nhập" → `onViewImported(các accountId ok, theo thứ tự)` và "Đóng".

**Đóng** (nút X, Esc, nút Đóng): đang nhập thì hiện `ConfirmDialog` (`title=confirmCloseTitle`, `message=confirmCloseBody`, `confirmLabel=confirmCloseOk`); xác nhận thì đặt cờ dừng, `discardAccountImport(sessionId)`, `onClose()` (không chờ dòng đang nhập dở). Không đang nhập: có phiên thì `discardAccountImport(sessionId)`, rồi `onClose()`.

## Task 4: Nối dây ở màn Quản lý tài khoản

Sửa `src/renderer/src/components/AccountsScreen.tsx` (chỉ file này). Test: `AccountsScreen.import.test.tsx` (mới) và `AccountsScreen.test.tsx` (giữ xanh).

- Toolbar: nút `btn` "Nhập tài khoản" (`t('accountImport.button')`) đặt ngay trước nút "Cột"; bấm thì mở `<AccountImportDialog>`.
- `onViewImported(ids)`: đóng hộp, đặt state `recentIds: ReadonlySet<number> | null`; khi khác null, bảng chỉ hiện tài khoản có id trong đó (lọc thêm sau các bộ lọc khác) và danh sách chip đang lọc (`ul.filter-chips`, hiện cả khi chỉ có chip này) có `<li className="chip">{t('accounts.recentFilter', { count })}<button type="button" className="chip-remove" aria-label={t('accounts.recentFilterClear')} title=…><CloseIcon /></button></li>` theo đúng mẫu các chip sẵn có; bấm thì đặt lại null. Không lưu vào trạng thái đã nhớ.
- `onOpenAccount(id)`: đóng hộp, bỏ `recentIds` nếu id không nằm trong đó, chọn đúng hàng đó (`setSelection` một id, như bấm hàng) và cuộn tới nếu có sẵn hàm.
- Cột Cookie: truyền `onOpenCookies={(account) => setCookieFor(account)}` cho `AccountsTable`. Khi `cookieFor` khác null, vẽ `<CookieDialog accountId={a.id} accountName={tên đầy đủ như ở thanh địa chỉ: accountDisplayName} pageUrl="" pages={[]} activePageId={0} onClose={…} onReloadTab={…} />`.
  - `onReloadTab` chỉ khi `statusFor(a.id)` là `'active'`, `'running'` hoặc `'sleeping'`: gọi `void window.api.reload(a.id)`.
  - `onClose`: đóng hộp và đếm lại cookie của loại tài khoản đó bằng hàm đếm sẵn có (`loadCookies([a.typeId])`).

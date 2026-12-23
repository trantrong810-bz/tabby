# Hộp Cookie: chọn dòng, bộ lọc, chuột phải

Chủ dự án giao 2026-12-23: "Các dialog cookie đều cần: có ô search, filter phù hợp ngữ cảnh; đều cần có button thêm / nhập / xuất / đóng; chọn được các dòng cookie, thao tác xóa, xuất; thao tác bằng chuột phải mở ra các option, bỏ các cột thao tác." Bổ sung: "cần chọn, bỏ chọn được chỉ bằng bàn phím"; "nút sao chép cookie ở màn quản lý tài khoản cũng phải đầy đủ: chép JSON, txt, dạng header, lưu file JSON, txt". Đã duyệt 1A 2A 3A 4A và 5 ảnh mẫu.

## Thiết kế

- Ba chỗ mở hộp Cookie (tab tài khoản, cột Cookie của Quản lý tài khoản, số cookie của một dòng trong hộp Nhập tài khoản) dùng **một** component `CookieManagerDialog`, khác nhau ở nguồn dữ liệu `CookieSource`.
- **1A**: hộp của dòng sắp nhập cũng thêm, sửa, nhập, xóa, xuất. Chỉ đổi dữ liệu sắp nhập do main giữ, không đổi file CSV; main kiểm tra lại dòng và so trùng cả file. Dòng đang nhập hoặc đã nhập: chỉ xem và xuất.
- **2A**: một nút lọc mở bảng chip: Trang đang mở (hộp của tài khoản; trang đang xem chọn sẵn), Tên miền, Thời hạn, Kiểm tra (hộp của dòng sắp nhập: Hợp lệ / Lỗi). Trong nhóm là "hoặc", giữa các nhóm là "và". Chip đang chọn hiện dưới ô tìm.
- **3A**: xóa ngay, thanh ở đáy bảng cho Hoàn tác. **4A**: nhấp đúp mở form sửa.
- Bàn phím: Tab vào bảng; ↑ ↓ Home End PageUp PageDown chọn hàng; Shift kéo dài đoạn; **Ctrl + phím di chuyển: chỉ đổi hàng đang đứng, giữ nguyên phần đã chọn**; Space chọn / bỏ chọn hàng đang đứng; Ctrl+A chọn hết; Enter, F2 mở form; Delete xóa; phím Menu, Shift+F10 mở menu; Esc bỏ chọn, không có gì đang chọn thì đóng hộp. Phần Ctrl áp dụng cho cả bảng tài khoản và bảng proxy (code chung).
- Phần đã chọn chỉ tính hàng đang hiện: hàng bị bộ lọc giấu thì bỏ chọn, để không xóa nhầm thứ không thấy.
- Năm cách xuất nằm ở một chỗ, `cookie-export.ts`, dùng cho nút Xuất, menu chuột phải và nút chép ở bảng tài khoản.
- Lý do cookie sai hiện bằng tiếng Việt ngay dưới tên cookie.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, kiểu, khung và test; file chỉ Claude sửa (`shared/*`, `preload`, `main/ipc.ts`, `main/cookies.ts`, `main/account-import.ts`); nối ở `main/index.ts`; file lớn (`styles.css`, `i18n/*.json`, `AccountsScreen.tsx`); đoạn nối ngắn ở `AccountsTable`, `AccountImportDialog`, `MenuList`, `UndoBar`, `TableStatusBar`; ảnh trước/sau, tài liệu, phát hành |
| DeepSeek | Task 1: phím Ctrl và F2. Task 2: lọc và nguồn dữ liệu. Task 3: hai form. Task 4: bảng cookie. Task 5: ô tìm và bộ lọc. Task 6: hộp Cookie |

Khung kiểu, tên props và khóa i18n đã có sẵn, giữ nguyên. Đổi tên tham số bỏ dấu `_`. Chú thích tiếng Việt, ngắn, chỉ nói điều code không nói được.

## Task 1: Ctrl + phím di chuyển, F2 mở hàng

Sửa `src/renderer/src/row-selection.ts`, `src/renderer/src/hooks/useRowTable.ts`. Test: `row-selection.test.ts`, `hooks/useRowTable.test.tsx`. Chỉ sửa đúng chỗ nêu dưới, giữ mọi phần khác.

- `moveRow(..., ctrl = false)`: Ctrl không Shift thì trả `{ ...sel, cursor: id }` (không đổi `ids`, `anchor`); còn lại `clickRow(sel, order, id, { shift, ctrl })`. Lưu ý không Shift không Ctrl vẫn chọn riêng hàng mới như cũ. Cập nhật chú thích của hàm.
- `useRowTable` `onKeyDown`: nhánh `isMoveKey` bỏ điều kiện `!ctrl`, truyền `ctrl` vào `moveRow`.
- F2: `editable` rỗng thì gọi `onOpen?.(cursor)`; có cột sửa được thì như cũ.
- Chú thích đầu hook: thêm ý Ctrl + phím di chuyển chỉ đổi hàng đang đứng, Space chọn / bỏ chọn.

## Task 2: Lọc cookie và nguồn dữ liệu

Sửa `src/renderer/src/cookie-list.ts`, `src/renderer/src/cookie-source.ts`. Đọc: `src/shared/cookies.ts`, `src/renderer/src/test-cookies.ts`. Test: `cookie-list.test.ts`, `cookie-source.test.ts`.

`cookie-list.ts`:
- `hasCookieFilter`: một trong bốn nhóm có phần tử (không tính `text`). `toggleCookieFilter`: bản sao với một Set mới cho nhóm đó.
- `cookieSite`: tên miền gốc của cookie bằng `siteOfHost` của `src/shared/cookies.ts`, bỏ dấu chấm đầu, chữ thường.
- `filterCookies`: trong nhóm là "hoặc", giữa các nhóm là "và"; nhóm rỗng thì bỏ qua. Trang: cookie thuộc `site` của một trang đã chọn (`belongsToSite`); id trang không còn trong `pages` thì không khớp gì. `dated` là cookie không phải phiên. `bad` là cookie có `error`. Chữ: `filterCookiesByText`.
- `cookieSites`: đếm theo `cookieSite`, bỏ tên rỗng, nhiều cookie trước, bằng nhau thì theo tên.
- `cookieSortValue`: `expires` là `expirationDate`, cookie phiên là null; cột khác là chữ của cột.
- `cookieFlags`: nối bằng ", " các chữ `Secure`, `HttpOnly`, rồi `t('cookies.sameSiteShort.<sameSite>')`; `unspecified` thì bỏ.
- `cookieErrorText`: lấy phần trước dấu ":" làm tên trường; có trong danh sách name, value, domain, path, secure, expirationDate thì `t('cookies.error.<trường>')`, còn lại `cookies.error.other`.

`cookie-source.ts`:
- `accountCookieSource(accountId)`: `list` gọi `window.api.listCookies` rồi gắn `id`. Id giữ nguyên giữa các lần tải theo khóa name + domain + path (Map trong closure, số tăng dần; ghép khóa bằng `JSON.stringify`). `save(cookie, original)`: `window.api.saveCookie(accountId, cookie, original === null ? null : key)`; lưu được mà khóa đổi thì khóa mới nhận id của `original`. `key` là `{ name, domain, path, secure }` (`CookieKey`).
- `remove` / `undoRemove` / `importText` / `importFile` / `exportText` / `exportFile` gọi `removeCookies`, `undoRemoveCookies`, `importCookiesText`, `importCookiesFile`, `exportCookiesText`, `exportCookiesFile`. `undoRemove` ném lỗi khi `failed > 0` hoặc `imported === 0`.
- `importRowCookieSource(sessionId, index, onRows)`: `list` gọi `getAccountImportCookies`; mỗi lần sửa gọi `saveAccountImportCookie` (id của `original` hoặc null), `removeAccountImportCookies` (mảng id), `undoRemoveAccountImportCookies`, `importAccountImportCookiesText`, `importAccountImportCookiesFile` rồi `onRows(kết quả.rows)`. Nhập trả `{ imported, failed: 0 }`; null (hủy) thì trả null và không gọi `onRows`. Xuất gọi `exportAccountImportCookiesText/File` với mảng id.

## Task 3: Form thêm / sửa và form nhập

Sửa `src/renderer/src/components/CookieFormDialog.tsx`, `src/renderer/src/components/CookieImportDialog.tsx`. Đọc: `old-CookieDialog.txt` (hộp cũ: lấy form từ đây, giữ nhãn, ô, `id`, khóa i18n), `src/renderer/src/components/Dialog.tsx`, `src/renderer/src/cookie-list.ts`. Test: `components/CookieForms.test.tsx`.

- Mỗi form là một `<Dialog>` riêng, có `onSubmit`, `bodyClassName="form-fields"`; Đóng và Hủy gọi `onClose`.
- `CookieFormDialog`: tiêu đề `cookies.addTitle` / `cookies.editTitle`; state form tạo một lần từ `item` hoặc `pageUrl` (logic mặc định như hộp cũ: tên miền là host của trang, `hostOnly` thật, `secure` thật khi trang là https hoặc không có trang, SameSite lax, cookie phiên). Ghi `CookieRecord` không có `id`, `error`. Lưu lỗi: `role="alert"` với `cookies.saveFailed`, form ở lại. `item.error` có thì hiện `cookieErrorText` ở `role="alert"` trên đầu form cho tới lần lưu đầu. Đang lưu thì tắt nút. Lưu xong không tự gọi `onClose` (hộp cha đóng).
- `CookieImportDialog`: ô dán, `cookies.importHint`, nút Chọn file…, Hủy, Nhập cookie (tắt khi ô dán trống hoặc đang chạy). Xong gọi `onDone(result)`; `onFile` trả null thì ở lại. Lỗi: `role="alert"` với `cookies.importFailed`, giữ chữ đã dán.

## Task 4: Bảng cookie

Sửa `src/renderer/src/components/CookieTable.tsx`. Đọc: `src/renderer/src/hooks/useRowTable.ts`, `src/renderer/src/components/SortableTh.tsx`, `src/renderer/src/components/MenuList.tsx`, `src/renderer/src/components/ProxyRowMenu.tsx`, `src/renderer/src/cookie-list.ts`, `src/renderer/src/cookie-export.ts`, `.claude/skills/tabby-ui/SKILL.md`. Test: `components/CookieTable.test.tsx`.

- `useTableSort(items, cookieSortValue, i18n.language)`; `order` là id theo thứ tự đã sắp xếp. `useRowTable<never>` với `editable: []`, `onOpen` gọi `onEdit` (chỉ truyền khi có `onEdit`), `onDelete` gọi `onRemove` với các cookie theo thứ tự hiện.
- Vẽ `<div className="cookie-table-wrap"><table className="table accounts-table cookie-table" aria-label={t('cookies.tableLabel')} {...tableProps}>`. Cột: Tên, Giá trị, Tên miền, Đường dẫn, Hết hạn sắp xếp được (`SortableTh`), Cờ thì không. Không có cột thao tác, không có nút trong hàng.
- Ô tên `<td className="cookie-name">`: `CheckIcon` (từ `./icons`) khi hàng đang chọn, `<span className="cookie-name-text">` tên, có lỗi thì thêm `<span className="cookie-error">` với `cookieErrorText`. Ô giá trị class `cookie-value`, `title` là giá trị đủ. Các ô chữ dài khác có `title`. Hết hạn: ngày theo ngôn ngữ (`toLocaleDateString`), `title` là ngày giờ đủ; cookie phiên là `cookies.sessionShort`. Cờ: `cookieFlags`.
- Menu (`MenuList className="menu" at={menuAt}`) cho các hàng đang chọn. Một hàng: Sửa (`common.edit`, `shortcut: 'F2'`, chỉ khi có `onEdit`), `cookies.copyValue`, năm mục `cookieExportItems(t, onExport)` (mục đầu `separator`), Xóa (`common.delete`, `danger`, `separator`, `shortcut: 'Delete'`, chỉ khi có `onRemove`). Nhiều hàng: năm mục xuất (mục đầu không `separator`), rồi `cookies.deleteCount`.

## Task 5: Ô tìm và bộ lọc

Sửa `src/renderer/src/components/CookieToolbar.tsx`. Đọc: `src/renderer/src/components/FilterPanel.tsx`, `src/renderer/src/cookie-list.ts`, `.claude/skills/tabby-ui/SKILL.md`. Test: `components/CookieToolbar.test.tsx`.

- `<div className="cookie-toolbar">`: ô `<input type="search" className="input cookie-search">` là phần tử đầu (nhãn `cookies.search`, chữ mờ `cookies.searchPlaceholder`, `MAX_COOKIE_QUERY`); rồi `<div className="filter-menu">` có nút `btn btn-ghost btn-icon filter-button` (thêm `active` khi có chip), `aria-label`/`title` `cookies.filterMenu`, `aria-haspopup`, `aria-expanded`, `FilterIcon` từ `./icons`, và `FilterPanel floating` khi mở, nhãn `cookies.filterMenu`, `onClearAll` khi đang có chip.
- Esc ở ô tìm khi có chữ: `preventDefault`, `stopPropagation`, xóa chữ; ô trống thì để hộp tự xử lý. Esc khi bảng lọc mở: đóng bảng, trả focus về nút, không lan ra hộp. Bấm ra ngoài thì đóng (`pointerdown`/`mousedown` trên document).
- Nhóm và chữ chip kèm số cookie, tính trên mọi `items`, cách nhau một dấu cách ("Phiên 2"): `cookies.groupPages` (tên trang, trống thì `site`; bỏ nhóm khi không có trang), `cookies.groupDomains` (`cookieSites`), `cookies.groupExpiry`, `cookies.groupValidity` (chỉ khi `validity`).
- Có chip đang chọn thì dưới thanh có `<div className="filter-chips-row">` với `<ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>`, mỗi chip `<li className="chip">` chữ (không có số; trang là `cookies.pageChip`) và nút `chip-remove` (`aria-label`, `title` là `sidebar.removeFilter`, `CloseIcon`); sau `ul` là nút `btn btn-ghost btn-sm chips-clear` chữ `filters.clearAll`, bỏ mọi chip và giữ chữ đang tìm.

## Task 6: Hộp Cookie

Sửa `src/renderer/src/components/CookieManagerDialog.tsx`. Đọc: `CookieTable.tsx`, `CookieToolbar.tsx`, `CookieFormDialog.tsx`, `CookieImportDialog.tsx`, `TableStatusBar.tsx`, `UndoBar.tsx`, `EmptyState.tsx`, `MenuList.tsx`, `Dialog.tsx` (cùng thư mục), `src/renderer/src/cookie-list.ts`, `src/renderer/src/cookie-source.ts`, `src/renderer/src/cookie-export.ts`. Test: `components/CookieDialog.test.tsx`, `components/CookieDialog.reload.test.tsx`, `components/AccountImportCookiesDialog.test.tsx`.

- Trả về fragment: `<Dialog bodyClassName="cookie-body">` chính, rồi form sửa / form nhập là **anh em** đứng sau (không lồng), để danh sách phía dưới giữ nguyên.
- Tải bằng `source.list()` khi mở và sau mỗi lần đổi; bỏ kết quả về muộn sau khi đóng. `null` = đang tải (`cookies.loading`); lỗi tải: `role="alert"` `cookies.loadFailed`. Danh sách rỗng hẳn: `EmptyState` với `emptyTitle`, `emptyHint`. Bộ lọc không khớp: `cookies.none` kèm nút `filters.clearAll` bỏ cả chip lẫn chữ.
- Bộ lọc ban đầu chọn sẵn `activePageId` nếu có trong `pages`. Phần đã chọn: khi bộ lọc hay danh sách đổi thì bỏ hẳn các id không còn hiện (hiện lại cũng không tự chọn lại).
- Thứ tự trong body: `CookieToolbar`, `note` (`<p className="hint">`), thông báo, `CookieTable`, thanh đáy. Tin thành công nằm ở thanh đáy (`message` của `TableStatusBar`) để không đẩy bảng xuống, lỗi là `role="alert"`, class `notice notice-error cookie-notice`, đứng trên bảng; thao tác mới xóa thông báo cũ.
- Thanh đáy: `TableStatusBar` (`total` là `cookies.count` của số đang hiện; `hint` là `selection.hintRows`, chỉ xem thì `selection.hintReadOnly`). Vừa xóa xong thì thay bằng `UndoBar` (`cookies.removed`, `failedText` `cookies.undoFailed`, `hint` ''), hoàn tác gọi `source.undoRemove()` rồi tải lại; chọn hàng khác hoặc sửa, thêm, nhập thì về `TableStatusBar`.
- Xóa: gọi `source.remove`, tải lại, bỏ chọn, focus về ô tìm nếu bảng không còn; lỗi thì `cookies.removeFailed`, giữ nguyên hàng.
- Nút đáy, đúng thứ tự: `extraActions`, Thêm cookie (`cookies.add`), Nhập (`cookies.import`) (hai nút này ẩn khi `readOnly`), Xuất, Đóng (`cookies.close`). Xuất là nút trong `<div className="cookie-export">` mở `MenuList className="menu cookie-export-menu"` với `cookieExportItems`; chữ là `cookies.exportCount` khi có hàng đang chọn, không thì `cookies.export` và xuất mọi hàng đang hiện; không có hàng nào thì tắt. `copy` gọi `source.exportText` rồi báo `cookies.copied`, `file` gọi `source.exportFile` rồi báo `cookies.savedFile` (null thì im lặng), lỗi `cookies.exportFailed`.
- Chép giá trị: `navigator.clipboard.writeText`, báo `cookies.valueCopied` / `cookies.copyFailed`.
- Esc khi đang có hàng chọn thì chỉ bỏ chọn: truyền `onEscape` cho Dialog chính (không có hàng chọn thì đóng). Nút X và nút Đóng luôn đóng hộp.
- `readOnly`: không truyền `onEdit`, `onRemove` cho bảng.

## Kết quả

| Task | DeepSeek | Token |
|---|---|---|
| 1 | Đạt, một lần gọi | 12857 |
| 2 | Đạt, một lần gọi; Claude thêm một dòng bỏ khóa cũ khi đổi tên cookie | 19394 |
| 3 | Đạt, hai lần gọi | 42450 |
| 4 | Đạt test, ba lần gọi; Claude sửa tiêu đề cột (đoán khóa i18n, thiếu sắp xếp ba cột) | 80243 |
| 5 | Hỏng: đoán sai khóa i18n, và một test của Claude tìm chip bị trùng tên; Claude hoàn tất | 62803 |
| 6 | Hỏng: ba lần đều hết 16000 token trả lời mà chưa có file; Claude viết | 102675 |

Bài học: chép nguyên giá trị các khóa i18n vào mục task, và chia component ráp nhiều phần thành hai task nhỏ.

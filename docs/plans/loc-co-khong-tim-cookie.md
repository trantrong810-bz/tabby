# Lọc Có / Không có và ô tìm trong hộp Cookie

Chủ dự án giao 2026-12-23 (bắt đầu sau khi PR #78 merge):

1. "Lọc Cookie, Tên đăng nhập, Ghi chú: thêm 3 nhóm chip Có / Không có, cùng kiểu nhóm lọc Proxy. Chọn nhiều nhóm thì phải khớp tất cả, "Xóa bộ lọc" xóa luôn các nhóm này."
2. "Ô tìm trong hộp Cookie: ô tìm ở đầu hộp Cookie, gõ tới đâu lọc tới đó, tìm theo tên cookie, tên miền và cả giá trị. Xuất cookie theo đúng danh sách đang lọc."

## Thiết kế

- Màn Quản lý tài khoản (nơi có nhóm Proxy): bảng lọc thêm nhóm Cookie, Tên đăng nhập, Ghi chú, mỗi nhóm hai chip. Chữ chip ghi rõ nhóm ("Có cookie", "Không có cookie"…) như nhóm Proxy và hộp nhập tài khoản, vì chip còn hiện ở hàng dưới ô tìm.
- Trong một nhóm là "hoặc", giữa các nhóm là "và". Chọn cả hai chip của một nhóm = không lọc nhóm đó.
- Tên đăng nhập, ghi chú chỉ có khoảng trắng tính là không có. Cookie tính theo số ở cột Cookie (tên miền trang chủ loại); chưa đếm xong thì tài khoản không thuộc bên nào.
- Nhớ chip khi đóng màn hoặc tắt app như các nhóm khác. Mở từ số tài khoản ở màn proxy thì bỏ.
- Hộp Cookie: ô tìm đứng đầu thanh, được đặt con trỏ khi mở hộp; dùng cùng lúc với ô lọc theo trang ("và"). So chữ nằm trong tên, tên miền, giá trị; không phân biệt hoa thường, dấu.
- Xuất: giao diện gửi trang đã chọn và chữ tìm, main lọc lại bằng **cùng hàm** (`filterCookiesByText`) nên khớp danh sách đang hiện. Không có cookie nào khớp thì nút Xuất tắt.

## Chia việc

| Ai | Việc |
|---|---|
| Claude | Kế hoạch, test; file chỉ Claude sửa: `shared/cookies.ts`, `shared/ipc-contract.ts`, `preload/index.ts`, `main/ipc.ts`, `main/cookies.ts`; nối `query` ở `main/index.ts`; file lớn: `AccountsScreen.tsx` (30 KB), `styles.css`, `i18n/*.json`; ảnh trước/sau, tài liệu, phát hành |
| DeepSeek | Task 1: logic lọc và nhớ bộ lọc. Task 2: ô tìm trong `CookieDialog.tsx` |

## Task 1: Lọc và nhớ ba nhóm Có / Không có

Sửa `src/renderer/src/accounts-table.ts`, `src/renderer/src/accounts-view-state.ts`. Đọc: `src/renderer/src/account-import-filter.ts` (kiểu `YesNo`). Test: `accounts-table.test.ts`, `accounts-view-state.test.ts`. Khung kiểu và chữ ký đã có sẵn, giữ nguyên tên và mọi phần khác của file.

- `toggleHas(filter, field, value): HasFilter`: trả bộ lọc mới, thêm/bỏ `value` ở nhóm `field`; không sửa `filter`, các nhóm khác giữ nguyên tham chiếu. Đổi tên tham số bỏ dấu `_`.
- `matchesHas(account, has, ctx): boolean` (export, đặt cạnh `matchesProxy`): nhóm không chọn gì hoặc chọn cả hai chip thì bỏ qua; còn lại phải khớp mọi nhóm. `username`/`notes`: "yes" khi còn chữ sau `trim()` (`username` có thể null). `cookies`: số từ `ctx.cookiesFor`; null/không có = chưa đếm, không khớp chip nào; > 0 là "yes", 0 là "no".
- `filterAccounts`: đổi `_has` thành `has`, gọi `matchesHas`; thêm một dòng vào chú thích đầu hàm.
- `loadAccountsView`: đọc `has` từ dữ liệu đã lưu; mỗi nhóm trong `HAS_FIELDS` chỉ giữ 'yes'/'no', bỏ trùng; thiếu hoặc sai kiểu (null, chuỗi, mảng) thì nhóm rỗng. Mỗi lần gọi trả mảng mới, không dùng chung mảng của `EMPTY_ACCOUNTS_VIEW`.

## Task 2: Ô tìm trong hộp Cookie

Sửa `src/renderer/src/components/CookieDialog.tsx`. Đọc: `CookieDialog.search.test.tsx`. Test: `CookieDialog.search.test.tsx`, `CookieDialog.test.tsx`, `CookieDialog.back.test.tsx`, `CookieDialog.reload.test.tsx`.

- `const [query, setQuery] = useState('')`; `shown = filterCookiesByText(filterCookiesBySites(cookies ?? [], sites), query)`. `filterCookiesByText` và `MAX_COOKIE_QUERY` nhập từ `../../../shared/cookies`. Số đếm ở danh sách chọn trang (`countFor`) không đổi.
- Phần tử đầu tiên trong `.cookie-toolbar`: `<input type="search" className="input cookie-search">`, `aria-label={t('cookies.search')}`, `placeholder={t('cookies.searchPlaceholder')}`, `maxLength={MAX_COOKIE_QUERY}`, `spellCheck={false}`, `autoComplete="off"`.
- `onKeyDown` của ô: Esc khi `query !== ''` thì `preventDefault()`, `stopPropagation()`, xóa chữ; ô trống thì để hộp thoại tự xử lý.
- `exportTo` gửi `query` thay cho `''` ở cả hai lời gọi. Nút Xuất `disabled={busy || shown.length === 0}`.
- Sửa chú thích đầu component: thêm ý tìm theo chữ. Giữ nguyên mọi phần khác. Khóa i18n đã có sẵn.

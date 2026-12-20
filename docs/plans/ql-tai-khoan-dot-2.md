# Màn hình quản lý tài khoản, phần 2: cột Cookie và copy cookie

> **Cho agent thực hiện:** superpowers:executing-plans. Bước dùng ô `- [ ]`.

**Mục tiêu:** Bảng quản lý tài khoản có cột Cookie (số cookie của trang chủ loại tài khoản) và nút copy cookie ra 2 dạng chọn được: JSON và dòng `Cookie:`.

**Kiến trúc:** Main đọc cookie từ phiên riêng của tài khoản (`session.fromPartition(partitionFor(uid)).cookies`), chỉ lấy cookie thuộc tên miền trang chủ của loại. Cookie không bao giờ gửi sang giao diện: giao diện chỉ nhận số đếm; copy thì main tự ghi clipboard, **không tự xóa** (chủ dự án chọn Q2, 2026-12-20). MCP không có quyền đọc hay copy cookie.

**Công nghệ:** Electron `Session.cookies`, React 19, Vitest.

**Nguồn yêu cầu:** chủ dự án 2026-12-19/20: "cột cookie (bên cạnh là nút copy)", "copy cookie ra 2 dạng có thể lựa chọn", 2026-12-20: "copy cookie không cần phải nhập PIN nữa" (bỏ yêu cầu nhập PIN trước khi copy).

## Thiết kế

- **Cookie nào:** cookie mà trình duyệt sẽ gửi khi mở trang chủ của loại (vd `https://www.facebook.com/`), tức `cookies.get({ url: homeUrl })`, cộng cookie của tên miền gốc và tên miền con (vd `.facebook.com`, `m.facebook.com`): lọc `cookies.get({})` theo `domain` khớp tên miền gốc của trang chủ. Không lấy cookie của trang khác trong cùng phiên (vd đăng nhập Google).
- **Tên miền gốc:** bỏ `www.` và lấy 2 nhãn cuối (`www.facebook.com` → `facebook.com`, `muse.ai` → `muse.ai`); riêng đuôi 2 cấp phổ biến (`com.vn`, `co.uk`, `com.au`…) lấy 3 nhãn cuối. Hàm thuần `cookieSiteOf(homeUrl)`, có test.
- **Cột Cookie:** `N cookie` (N > 0) hoặc `Chưa có` khi trống; ô có nút copy (icon) mở menu 2 mục: "Copy dạng JSON", "Copy dạng Cookie:". Copy xong hiện "Đã chép N cookie" trong 3 giây. Không có cookie thì nút copy tắt.
- **Dạng JSON:** mảng đối tượng kiểu tiện ích EditThisCookie / Cookie-Editor: `domain, hostOnly, httpOnly, name, path, sameSite, secure, session, expirationDate (bỏ khi session), value`. `sameSite`: `no_restriction | lax | strict | unspecified`. Có thụt lề 2 dấu cách.
- **Dạng `Cookie:`:** một dòng `Cookie: a=1; b=2` gồm cookie gửi tới trang chủ (`cookies.get({ url: homeUrl })`), theo thứ tự Electron trả.
- **Không nhập PIN** (chủ dự án 2026-12-20). Vẫn: app phải đang mở khóa (mọi kênh IPC đã chặn khi khóa). Clipboard **không tự xóa** (chủ dự án chọn Q2).
- **Đếm cookie:** khi màn mở hoặc đổi loại, giao diện gọi `getCookieCounts(typeId)`; main đếm cho mọi tài khoản của loại (tối đa ~100), trả `Record<accountId, number>`. Đếm lại khi bấm nút "Làm mới" trên đầu cột hoặc sau khi copy. Không đếm định kỳ.
- **Sửa hàng loạt / MCP:** không đổi gì. Cột Cookie thêm vào danh sách cột (khóa `cookies`), mặc định **hiện**.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- File chỉ Claude sửa: `src/shared/*`, `src/preload/index.ts`, kiểm tra đầu vào trong `src/main/ipc.ts`, `src/main/clipboard.ts`, `src/main/partitions.ts`. Lần này Claude tự làm hết (chủ dự án chọn A2 ở phần 1, giữ nguyên).
- Giá trị cookie không xuất hiện trong log, nhật ký MCP, giao diện hay file nào.

## Điểm cần soát khi review

1. Tài khoản chưa từng mở tab: đếm được (phiên đọc từ đĩa), không tạo tab, không tải trang.
2. Cookie phiên (không hạn): JSON có `session: true`, không có `expirationDate`.
3. Trang chủ là địa chỉ IP hoặc `localhost`: tên miền gốc là chính nó, không lỗi.
4. Tài khoản bị xóa khi đang mở màn: copy trả lỗi "không tìm thấy", giao diện báo, không ném lỗi trắng.
5. Copy cookie rồi copy mật khẩu: lần tự xóa của mật khẩu không xóa nhầm cookie (ClipboardGuard chỉ xóa khi clipboard còn đúng giá trị nó chép).

---

### Task 1: Hàm thuần định dạng cookie (Claude)

**Files:** Create `src/main/cookies.ts`; Test `src/main/cookies.test.ts`.

**Interfaces:**
- `cookieSiteOf(homeUrl: string): string`
- `belongsToSite(cookieDomain: string, site: string): boolean` (bỏ dấu `.` đầu; bằng site hoặc kết thúc bằng `.` + site)
- `toCookieJson(cookies: Electron.Cookie[]): string`
- `toCookieHeader(cookies: Electron.Cookie[]): string` (`'Cookie: '` + `name=value` nối `'; '`)

- [ ] Test đỏ: `cookieSiteOf('https://www.facebook.com/')` = `facebook.com`; `'https://muse.ai/'` = `muse.ai`; `'https://shop.example.com.vn/x'` = `example.com.vn`; `'http://127.0.0.1:3000/'` = `127.0.0.1`. `belongsToSite('.facebook.com','facebook.com')` đúng, `'m.facebook.com'` đúng, `'notfacebook.com'` sai. JSON của cookie phiên có `session: true` và không có `expirationDate`; `sameSite: 'unspecified'` giữ nguyên, `'no_restriction'` giữ nguyên. Header 2 cookie = `Cookie: a=1; b=2`; rỗng = `Cookie: `.
- [ ] Viết hàm, test xanh, commit `feat(main): format account cookies as JSON or a Cookie header`.

### Task 2: Hợp đồng, IPC, main (Claude)

**Files:** Modify `src/shared/types.ts` (`AccountColumnKey` thêm `'cookies'`, `CookieFormat = 'json' | 'header'`), `src/shared/account-columns.ts` (thêm `cookies` sau `alwaysOn`, có trong mặc định), `src/shared/validation.ts` (`validateCookieFormat`), `src/shared/ipc-contract.ts` (`IPC.accountsCookieCounts`, `IPC.accountsCopyCookies`; `AccApi.getCookieCounts(typeId): Promise<Record<number, number>>`, `AccApi.copyCookies(accountId, format): Promise<number>` trả số cookie đã chép), `src/preload/index.ts`, `src/main/ipc.ts`, `src/main/index.ts`; Test `src/main/ipc.test.ts`, `src/main/cookies.test.ts`, `src/shared/validation.test.ts`.

**Interfaces:**
- `createCookieReader(deps: { fromPartition(p: string): { cookies: { get(filter: Electron.CookiesGetFilter): Promise<Electron.Cookie[]> } } }): { count(uid: string, homeUrl: string): Promise<number>; read(uid, homeUrl, format): Promise<{ text: string; count: number }> }` trong `cookies.ts`.
- `CookiesController` trong `ipc.ts`: `counts(typeId) => Promise<Record<number, number>>`, `copy(accountId, format) => Promise<number>` (dùng `repo` và `clipboard.writeText` của Electron, không qua `ClipboardGuard`).

- [ ] Test đỏ: `count` chỉ đếm cookie thuộc site; `read('json')` và `read('header')` dùng đúng bộ lọc (`{}` rồi lọc site; `{ url: homeUrl }`); IPC `accountsCopyCookies` kiểm tra id và format (`'xml'` → lỗi), gọi `copy`, trả số; `accountsCookieCounts` kiểm tra `typeId`; validation `validateCookieFormat`.
- [ ] Viết code; `copy` ném `NotFoundError` khi tài khoản đã xóa (điểm soát 4). Clipboard ghi thẳng, không hẹn giờ xóa.
- [ ] Test xanh, typecheck xanh, commit `feat(main): count and copy account cookies from the account manager`.

### Task 3: Cột Cookie trên bảng (Claude)

**Files:** Modify `src/renderer/src/components/AccountsTable.tsx` (ô `cookies`: số + nút copy + menu 2 mục), `src/renderer/src/accounts-table.ts` (`RowContext.cookiesFor(id): number | null`, sắp xếp theo số cookie, trống ở cuối), `src/renderer/src/components/AccountsScreen.tsx` (tải `getCookieCounts` khi đổi loại, nút Làm mới, gọi `copyCookies`, thông báo), `src/renderer/src/test-api.ts`, i18n vi/en, `styles.css`; Test `AccountsTable.test.tsx`, `AccountsScreen.test.tsx`, `accounts-table.test.ts`.

- [ ] Test đỏ: ô hiện `12 cookie` / `Chưa có`; nút copy tắt khi 0; menu có "Copy dạng JSON" và "Copy dạng Cookie:", bấm gọi `onCopyCookies(account, 'json')`; màn gọi `getCookieCounts(1)` khi mở và `getCookieCounts(2)` khi đổi loại; copy thành công hiện "Đã chép 12 cookie" (`role="status"`); copy lỗi hiện thông báo lỗi; sắp xếp theo `cookies`.
- [ ] Viết code, test xanh, commit `feat(ui): show cookie counts and copy cookies in the account manager`.

### Task 4: Phát hành (Claude)

- [ ] Ghi quyết định vào `docs/quyet-dinh.md` (cookie nào, 2 dạng, không cần PIN, clipboard không tự xóa), cập nhật dòng màn Quản lý tài khoản trong `docs/ke-hoach.md`.
- [ ] Fragment `changes/feat-ql-tai-khoan-2.md` (bump minor), `npm run release`, commit, đẩy, mở PR (không gộp).
- [ ] Chủ dự án thử trên Windows: copy JSON dán vào Cookie-Editor ở Chrome đăng nhập được; dòng `Cookie:` dùng được trong công cụ gọi API.

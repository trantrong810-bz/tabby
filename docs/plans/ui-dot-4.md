# UI đợt 4: nhiều trang (tab con) trong mỗi tài khoản

Chủ dự án duyệt 2026-12-19 (đợt 4/4), thêm: **trang chủ không có nút đóng** và **chỉ trang chủ có thanh địa chỉ chỉ đọc** (các trang khác vẫn gõ địa chỉ được). Quyết định: `docs/quyet-dinh.md` (2026-12-19, "Giao diện đợt 4").
Chia việc theo `docs/chien-luoc-ai.md` mục 5a: Claude làm main (`tabs.ts`: trang, popup, an toàn), IPC, kiểu dữ liệu, CSS, i18n, nối dây trong App, test; DeepSeek viết thân `PageStrip.tsx` và phần chỉ đọc của `AddressBar.tsx`.

## Thiết kế (ngắn)

- **Thanh bên không đổi:** mỗi dòng vẫn là một tài khoản (`TabState`, id = accountId).
- **Trang trong tài khoản:** `TabState.pages` (trang chủ đầu tiên, `home: true`) và `activePageId`. Các trường `url/title/loading/canGoBack/canGoForward` của `TabState` là của trang đang xem, nên MCP, đo RAM, ngủ/trả RAM vẫn theo tài khoản như cũ.
- **Link "tab mới"** (target=_blank, `window.open` không kích thước: disposition `foreground-tab`/`background-tab`) → trang mới của cùng tài khoản (cùng partition), chuyển sang ngay (background-tab thì không chuyển). **Popup có kích thước** (`new-window`, ví dụ "Đăng nhập bằng Google") vẫn là cửa sổ con cùng partition như cũ. Popup con mở link tab mới cũng thành trang của tài khoản.
- **Tối đa 10 trang** mỗi tài khoản; quá thì link mở trong trang đang xem.
- **Dải tab ngang** (`PageStrip`) ngay trên thanh địa chỉ: tên trang, nút đóng (trừ trang chủ), nút + mở trang chủ thành trang mới. Đóng trang đang xem → sang trang đứng trước. Đóng cả tài khoản: nút x ở thanh bên như cũ.
- **Thanh địa chỉ:** trang chủ chỉ đọc (chọn/copy được, Enter không làm gì); trang khác gõ được như cũ. Lùi/Tiến/Tải lại luôn dùng được.
- **Ngủ / trả RAM:** ngủ đóng băng mọi trang; trả RAM đóng mọi trang nhưng nhớ địa chỉ, mở lại thì tải trang đang xem, trang khác tải khi chuyển tới.
- **IPC mới:** `tabs:openHomePage(accountId)`, `tabs:activatePage(accountId, pageId)`, `tabs:closePage(accountId, pageId)` (trang chủ → lỗi).

Cách khác đã cân nhắc: mỗi trang là một dòng con dưới tài khoản ở thanh bên (thanh bên dài và rối khi mở nhiều tài khoản). Chọn dải tab ngang trong tài khoản.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- DeepSeek chỉ ghi đúng file trong `--write`, không sửa test Claude viết sẵn. Chạy `--dry-run` trước.
- Đọc `.claude/skills/tabby-ui/SKILL.md`; CSS đã có: `.page-strip`, `.page-tabs`, `.page-tab` (+ `.active`, `.loading`), `.page-tab-button`, `.page-tab-close`, `.page-new`, `.address-input[readonly]`.
- Khóa i18n đã có: `pages.label`, `pages.home`, `pages.untitled`, `pages.close` (`{{title}}`), `pages.new`, `address.readOnly`.
- Icon có sẵn trong `icons.tsx`: `CloseIcon`, `PlusIcon`.

## Điểm cần soát khi review

1. Đăng nhập Google/Facebook bằng popup vẫn mở cửa sổ nhỏ và đăng nhập xong được.
2. Link target=_blank mở thành trang mới của đúng tài khoản (cùng đăng nhập), không phải cửa sổ Tabby con.
3. Trang chủ không có nút đóng, ô địa chỉ của nó không gõ được; trang khác gõ được.
4. Mở quá 10 trang: link mở trong trang đang xem.
5. Tài khoản bị trả RAM rồi mở lại: còn đủ các trang, trang đang xem tải lại.

---

## Task 1: Dải tab trang và thanh địa chỉ chỉ đọc

**Files:** Modify `src/renderer/src/components/PageStrip.tsx` (giữ `PageStripProps`) và `src/renderer/src/components/AddressBar.tsx` (giữ `AddressBarProps`, đã có prop `readOnly`). Test (không sửa): `PageStrip.test.tsx`, `AddressBar.test.tsx`. Read: `src/shared/types.ts`, `src/renderer/src/components/icons.tsx`.

- [ ] **Bước 1:** `npx vitest run src/renderer/src/components/PageStrip.test.tsx src/renderer/src/components/AddressBar.test.tsx` → 7 đỏ.
- [ ] **Bước 2 (PageStrip):** theo chú thích trong file: `<div className="page-strip">` chứa `<div role="tablist" aria-label={t('pages.label')} aria-orientation="horizontal" className="page-tabs">`; mỗi trang `<div className={page-tab [active] [loading]}>` gồm `<button type="button" role="tab" className="page-tab-button" aria-selected title={tên}>{tên}</button>` (tên = `title.trim()`, trống thì `pages.home` cho trang chủ, `pages.untitled` cho trang khác) và, nếu không phải trang chủ, nút đóng `<button type="button" className="btn btn-icon btn-sm page-tab-close" aria-label={t('pages.close', { title: tên })} title=… onClick={() => onClose(id)}><CloseIcon /></button>`. Sau tablist: `<button type="button" className="btn btn-icon btn-sm page-new" aria-label={t('pages.new')} title=… onClick={onNewPage}><PlusIcon /></button>`.
- [ ] **Bước 3 (AddressBar):** khi `readOnly`: input có `readOnly` và `title={t('address.readOnly')}`; `handleSubmit` không gọi `onNavigate`. Không đổi gì khác.
- [ ] **Bước 4:** Test xanh. Commit `feat(ui): show pages of an account as tabs and lock the home page address`.

```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-4.md --task 1 --write src/renderer/src/components/PageStrip.tsx,src/renderer/src/components/AddressBar.tsx --read src/shared/types.ts,src/renderer/src/components/icons.tsx --test src/renderer/src/components/PageStrip.test.tsx,src/renderer/src/components/AddressBar.test.tsx
```

## Sau task (phiên trên máy chủ dự án)

1. `npm run lint && npm run typecheck && npm test && npm run build` xanh. DeepSeek chỉ sửa 2 file trên. Chạy lại e2e `scripts/e2e/gd1-dot3-isolation.mjs` (popup có kích thước vẫn là popup).
2. Chạy app thật: trang có link target=_blank (trang thử cục bộ) → trang mới trong cùng tài khoản; `window.open` có width/height → popup như cũ; nút +, đóng trang, trang chủ không có nút đóng và ô địa chỉ chỉ đọc; trang khác gõ địa chỉ được; mở 11 trang. Chụp vào `docs/screenshots/ui-dot-4/`.
3. Fragment (bump: minor), `npm run release`, commit, đẩy, mở PR. Không gộp.

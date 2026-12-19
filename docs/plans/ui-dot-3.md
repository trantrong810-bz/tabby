# UI đợt 3: icon loại tài khoản thay cho màu

Chủ dự án duyệt 2026-12-19 (đợt 3/4), thêm yêu cầu: icon riêng **tải ảnh lên hoặc chọn trong thư viện Lucide bằng ô tìm theo tên**. Quyết định: `docs/quyet-dinh.md` (2026-12-19, "Giao diện đợt 3").
Chia việc theo `docs/chien-luoc-ai.md` mục 5a: Claude làm dữ liệu, main (mạng, file, giải mã ảnh), IPC, thư viện Lucide (`lucide.tsx`), CSS, nối dây, test; DeepSeek viết thân `TypeIcon.tsx`, `IconPicker.tsx`, `AccountTypeForm.tsx`.

## Thiết kế (ngắn)

- **Dữ liệu** (migration 8): `account_types.icon` (icon riêng: `lucide:<tên>` hoặc PNG data URL 64×64) và `auto_icon` (favicon tự lấy). Cột `color` giữ nguyên nhưng giao diện không dùng nữa.
- **Thứ tự hiển thị** (`TypeIcon`): icon riêng → favicon tự động → chữ cái đầu của tên (ô xám). Dùng ở thanh bên, thanh tab, thanh địa chỉ, Ctrl+K (thay `.type-mark`).
- **Favicon tự động** (`src/main/type-icons.ts`, `type-icons-setup.ts`, chỉ Claude): khi tạo loại, đổi trang chủ, và lúc mở app cho loại chưa có: đọc trang chủ bằng phiên riêng trong bộ nhớ (không cookie), tìm `<link rel="icon">`/`apple-touch-icon`, rồi `/favicon.ico`. Khi tab mở và trang báo favicon (`page-favicon-updated`) mà loại chưa có icon tự động thì dùng luôn. Chỉ tải http(s) tới địa chỉ công khai (chặn localhost, mạng nội bộ, kể cả sau chuyển hướng), tối đa 512 KB ảnh / 1 MB HTML, 8 giây. Ảnh luôn giải mã lại thành PNG 64×64 (`nativeImage`), không giữ SVG hay file gốc.
- **Icon riêng** (hộp Sửa loại, lưu ngay khi chọn): ô tìm icon Lucide (tên tiếng Anh, tối đa 60 kết quả), "Tải ảnh lên…" (main mở hộp chọn file PNG/JPG/ICO ≤ 512 KB, giải mã thành PNG 64×64; file hỏng → báo lỗi), "Dùng icon tự động". Khi thêm loại mới chưa chọn được icon (chưa có id): dòng nhắc "chọn icon riêng sau khi tạo". Ô chọn màu bỏ khỏi hộp loại.
- **Lucide** (`src/renderer/src/lucide.tsx`, Claude): gói `lucide` (devDependency, theo quy ước gói chạy lúc runtime), nạp lười bằng `import()`; vẽ lại bằng React từ dữ liệu hình, chỉ các thẻ `path/circle/rect/line/polyline/polygon/ellipse` và thuộc tính hình, không chèn SVG thô.
- **IPC mới**: `accountTypes:setIcon(id, icon|null)` (kiểm tra `validateTypeIcon`: chỉ `lucide:<kebab>` hoặc PNG data URL, không SVG), `accountTypes:pickIcon(id)` → `AccountType | null`.

Cách khác đã cân nhắc cho favicon: dùng dịch vụ favicon của Google (lộ danh sách trang cho bên thứ ba) hoặc chỉ lấy từ tab đang mở (loại mới chưa có icon tới khi mở tài khoản). Chọn tự tải từ trang chủ + cập nhật từ tab.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- DeepSeek chỉ ghi đúng file trong `--write`, không sửa test Claude viết sẵn. Chạy `--dry-run` trước.
- Đọc `.claude/skills/tabby-ui/SKILL.md`; CSS đã có: `.type-icon`, `.type-icon-img`, `.type-icon-letter`, `.type-icon-lucide` (dùng như class), `.icon-picker`, `.icon-picker-preview`, `.icon-picker-grid`, `.icon-picker-actions`.
- Khóa i18n đã có (`typeIcon.*`): `label`, `search`, `searchPlaceholder`, `searchHint`, `none`, `upload`, `uploadHint`, `uploadFailed`, `reset`, `auto`, `afterCreate`, `saveFailed`.

## Điểm cần soát khi review

1. Trang chủ chuyển hướng sang địa chỉ nội bộ: không tải.
2. File đổi đuôi (`.png` nhưng là `.exe`): báo lỗi, không lưu.
3. Gõ nhanh trong ô tìm: không đơ (tối đa 60 kết quả).
4. Loại có icon Lucide trong lúc thư viện chưa nạp: hiện chữ cái đầu rồi đổi sang icon, không nháy lỗi.
5. Hủy hộp Sửa loại sau khi đổi icon: icon mới vẫn hiện ở thanh bên (App tải lại qua `onIconChanged`).

---

## Task 1: Component `TypeIcon`

**Files:** Modify `src/renderer/src/components/TypeIcon.tsx` (giữ `TypeIconProps`). Test (không sửa): `TypeIcon.test.tsx`. Read: `src/renderer/src/lucide.tsx`, `src/shared/types.ts`.

- [ ] **Bước 1:** `npx vitest run src/renderer/src/components/TypeIcon.test.tsx` → 5 đỏ.
- [ ] **Bước 2:** Viết thân: `size` mặc định 16. `icon` bắt đầu `lucide:` → `useLucide()`; có hình → `<span className="type-icon type-icon-lucide" aria-hidden="true"><LucideSvg node={…} size={size} /></span>`; chưa nạp/không có tên → chữ cái. `icon` là data URL → `<img className="type-icon type-icon-img" src alt="" aria-hidden="true" width={size} height={size} />`. Không có icon riêng mà có `autoIcon` → `img` như trên với `autoIcon`. Còn lại → `<span className="type-icon type-icon-letter" aria-hidden="true">` chữ cái đầu (sau `trim()`, viết hoa; tên trống → `?`). Gọi `useLucide()` ở đầu component (luật hook).
- [ ] **Bước 3:** Test xanh. Commit `feat(ui): show account type icons instead of colours`.

```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-3.md --task 1 --write src/renderer/src/components/TypeIcon.tsx --read src/renderer/src/lucide.tsx,src/shared/types.ts --test src/renderer/src/components/TypeIcon.test.tsx
```

## Task 2: Component `IconPicker`

**Files:** Modify `src/renderer/src/components/IconPicker.tsx` (giữ `IconPickerProps`). Test (không sửa): `IconPicker.test.tsx`. Read: `src/renderer/src/lucide.tsx`, `src/renderer/src/components/TypeIcon.tsx`, `.claude/skills/tabby-ui/SKILL.md`.

- [ ] **Bước 1:** `npx vitest run src/renderer/src/components/IconPicker.test.tsx` → 6 đỏ.
- [ ] **Bước 2:** Viết thân: `<fieldset className="icon-picker">` + `<legend>{t('typeIcon.label')}</legend>`; `.icon-picker-preview`: `<TypeIcon type={{ name, icon: value, autoIcon }} size={32} />` và, khi `value === null`, dòng `typeIcon.auto`. Ô `<input type="search">` có nhãn `typeIcon.search` (placeholder `typeIcon.searchPlaceholder`). Ô trống → dòng `typeIcon.searchHint`. Có chữ → `searchLucide(map, query, 60)`; không có kết quả → `typeIcon.none`; có → `.icon-picker-grid` các `<button type="button" aria-label={tên} title={tên} aria-pressed={value === 'lucide:' + tên}>` chứa `LucideSvg` 20 px, bấm → `onPickLucide('lucide:' + tên)`. `.icon-picker-actions`: nút `typeIcon.upload` → `onUpload`, nút `typeIcon.reset` → `onReset` (tắt khi `value === null`); cả hai tắt khi `busy`. Dòng `typeIcon.uploadHint` dưới nút tải. Nút dùng class `btn`.
- [ ] **Bước 3:** Test xanh. Commit `feat(ui): pick a Lucide icon or upload one for an account type`.

```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-3.md --task 2 --write src/renderer/src/components/IconPicker.tsx --read src/renderer/src/lucide.tsx,src/renderer/src/components/TypeIcon.tsx,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/IconPicker.test.tsx
```

## Task 3: Hộp thêm/sửa loại

**Files:** Modify `src/renderer/src/components/AccountTypeForm.tsx`. Test (không sửa): `AccountTypeForm.test.tsx`, `forms.test.tsx`. Read: `src/renderer/src/components/IconPicker.tsx`, `src/shared/types.ts`.

**Interfaces:** `window.api.setAccountTypeIcon(id, icon | null): Promise<AccountType>`, `window.api.pickAccountTypeIcon(id): Promise<AccountType | null>` (ném lỗi nếu file không dùng được). Prop mới `onIconChanged?: () => void` (đã khai báo).

- [ ] **Bước 1:** Chạy 2 file test → đỏ (6 + 1).
- [ ] **Bước 2:** Bỏ hẳn phần màu (state, checkbox, ô màu, `DEFAULT_COLOR`); gửi `{ name, homeUrl }` khi lưu (không có khóa `color`, để giữ màu cũ). Khi thêm (không có `type`): dòng `typeIcon.afterCreate` (class `field-hint`), không có `IconPicker`. Khi sửa: `IconPicker` với `value`/`autoIcon` lấy từ state cục bộ (khởi tạo từ `type`), `busy` trong lúc lưu icon. Chọn Lucide / Dùng icon tự động → `setAccountTypeIcon`, cập nhật state từ kết quả, gọi `onIconChanged`. Tải ảnh lên → `pickAccountTypeIcon`; `null` = hủy (không làm gì); có kết quả → cập nhật state, `onIconChanged`; lỗi → dòng `typeIcon.uploadFailed` (`role="alert"`, class `field-error`). Lỗi khi lưu Lucide/đặt lại → `typeIcon.saveFailed`.
- [ ] **Bước 3:** Test xanh. Commit `feat(ui): edit account type icons in the type dialog`.

```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-3.md --task 3 --write src/renderer/src/components/AccountTypeForm.tsx --read src/renderer/src/components/IconPicker.tsx,src/shared/types.ts --test src/renderer/src/components/AccountTypeForm.test.tsx,src/renderer/src/components/forms.test.tsx
```

## Sau 3 task (phiên trên máy chủ dự án)

1. `npm run lint && npm run typecheck && npm test && npm run build` xanh. DeepSeek chỉ sửa 3 file trên.
2. Chạy app thật: loại Facebook và Muse tự có favicon sau khi mở app (cần mạng); sửa một loại → chọn icon Lucide "mail", tải một ảnh PNG, dùng lại icon tự động; thử tải một file không phải ảnh. Chụp thanh bên, thanh tab, hộp Sửa loại vào `docs/screenshots/ui-dot-3/`.
3. Fragment (bump: minor), `npm run release`, commit, đẩy, mở PR. Không gộp.

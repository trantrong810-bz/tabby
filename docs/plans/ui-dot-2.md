# UI đợt 2: màn khóa tự mở khi đủ 6 số, nền mờ phía sau

Chủ dự án duyệt 2026-12-19 (đợt 2/4). Quyết định: `docs/quyet-dinh.md` (2026-12-19, "Giao diện đợt 2").
Chia việc theo `docs/chien-luoc-ai.md` (đã thêm bài học UI đợt 1 ở mục 5a): Claude làm phần main, IPC, CSS, nối dây, test; DeepSeek viết thân `LockScreen.tsx` (Task 1) và `LockBackdrop.tsx` (Task 2).

## Thiết kế (ngắn)

- **Tự mở khi đủ 6 số**: ở màn nhập PIN (khi mở app và khi khóa tạm), ô thứ 6 được gõ hoặc dán đủ 6 số thì gọi mở khóa ngay; **không còn nút "Mở ứng dụng"**. Sai: báo "Mã PIN không đúng.", xóa ô. Trong lúc đang thử: 6 ô bị tắt, không gọi lần hai. Phải chờ: 6 ô bị tắt tới khi hết giờ. Đặt PIN mới (2 bước) **giữ nút** "Tiếp tục"/"Mở ứng dụng". Mở bằng 3 tên đăng nhập **giữ nút** "Mở ứng dụng" (không có lúc nào là "đủ").
- **Nền mờ khi khóa tạm**: lúc khóa, main chụp khung app (renderer) và trang đang xem (`TabManager.visiblePage()`), thu nhỏ 1/4, JPEG 60, giữ trong bộ nhớ (`LockSnapshotStore`, `src/main/lock-snapshot.ts`), tối đa 300 ms rồi mới ẩn trang. Mở khóa thì xóa ảnh (cả khi đang chụp dở). Kênh `vault:lockSnapshot` (đọc được khi khóa; đã mở thì trả null). Giao diện hỏi ảnh sau 350 ms khi vào trạng thái `pin`, vẽ `LockBackdrop` (ảnh khung app phủ kín + ảnh trang đúng vị trí, `filter: blur(24px)`, lớp tối `--color-overlay`). Mở app lần đầu (`locked`) chưa có gì để chụp → nền trơn như cũ.
- **3 điểm nhỏ còn lại của đợt 1** (Claude đã sửa): nút của mục Cập nhật dùng `btn btn-primary`; khoảng cách giữa các dòng (`.update-settings > * + *`); nút "Kiểm tra cập nhật" tắt khi đang tải.

Cách khác đã cân nhắc cho nền mờ: (a) giữ giao diện app dưới màn khóa và làm mờ bằng CSS: trang web là `WebContentsView` nằm trên renderer nên CSS không làm mờ được trang, và giao diện phải giữ dữ liệu khi đã khóa; (b) ghép hai ảnh thành một ở main: Electron không có hàm ghép ảnh, phải thêm thư viện. Chọn gửi hai ảnh + vị trí cho giao diện ghép bằng CSS.

## Ràng buộc chung

- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.
- DeepSeek **không sửa** file test Claude viết sẵn và file chỉ Claude được sửa. Chỉ ghi đúng file trong `--write`.
- Chạy `--dry-run` trước mỗi task (xem cỡ token), rồi mới chạy thật.
- Task giao diện đọc `.claude/skills/tabby-ui/SKILL.md`.

## Điểm cần soát khi review

1. Gõ đủ 6 số rồi bấm Enter: chỉ một lần thử (không tính sai 2 lần).
2. Dán chuỗi có khoảng trắng hoặc hơn 6 số: chỉ lấy 6 số đầu, thử một lần.
3. Đang chờ sau 5 lần sai mà gõ số: không gọi mở khóa.
4. Khóa khi cửa sổ thu nhỏ hoặc đang ở hộp Cài đặt: không treo, nền trơn hoặc ảnh có hộp Cài đặt (vẫn mờ).
5. Ảnh không ghi ra đĩa, không đi qua MCP.

---

## Task 1: Màn khóa tự mở khi đủ 6 số

**Files:**
- Modify: `src/renderer/src/components/LockScreen.tsx`
- Test (Claude viết sẵn, không sửa): `src/renderer/src/components/LockScreen.test.tsx`
- Read: `src/renderer/src/components/PinInput.tsx`, `src/shared/types.ts`, `.claude/skills/tabby-ui/SKILL.md`

**Interfaces:**
- Giữ nguyên `LockScreenProps` (đã có thêm `backdrop?: ReactNode`).
- `PinInput` có sẵn `onComplete(value)` (gọi khi đủ 6 số, gõ hoặc dán).

- [ ] **Bước 1:** `npx vitest run src/renderer/src/components/LockScreen.test.tsx` → 8 test đỏ.
- [ ] **Bước 2:** Khi không phải `setup` và đang ở chế độ PIN: truyền `onComplete={(v) => void submit(v)}` cho `PinInput`; bỏ nút submit trong trường hợp này (không còn nút nào khi `locked`, không có nút "Mở ứng dụng" khi `pin`). `submit` đã chặn khi `busy`/`waiting`; tắt `PinInput` khi `busy || waiting`. Bước đặt PIN và chế độ 3 tên giữ nguyên nút như cũ. Form vẫn `onSubmit` (Enter) nhưng không được thử lần hai khi đang `busy`.
- [ ] **Bước 3:** `backdrop`: có thì vẽ `{backdrop}` làm con đầu tiên của `<main>` và `className="lock-screen has-backdrop"`; không có thì `className="lock-screen"`.
- [ ] **Bước 4:** Chạy lại test → xanh. Commit `feat(ui): unlock as soon as six digits are entered`.

Lệnh giao:
```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-2.md --task 1 --write src/renderer/src/components/LockScreen.tsx --read src/renderer/src/components/PinInput.tsx,src/shared/types.ts,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/LockScreen.test.tsx
```

## Task 2: Nền mờ phía sau màn khóa

**Files:**
- Modify: `src/renderer/src/components/LockBackdrop.tsx` (viết thân; giữ `LockBackdropProps`)
- Test (Claude viết sẵn, không sửa): `src/renderer/src/components/LockBackdrop.test.tsx`
- Read: `src/shared/types.ts` (`LockSnapshot`), `.claude/skills/tabby-ui/SKILL.md`
- CSS đã có (Claude): `.lock-backdrop`, `.lock-backdrop-img`, `.lock-backdrop-shell`.

- [ ] **Bước 1:** `npx vitest run src/renderer/src/components/LockBackdrop.test.tsx` → 3 test đỏ.
- [ ] **Bước 2:** `snapshot === null` → `return null`. Ngược lại: `<div className="lock-backdrop" aria-hidden="true" data-testid="lock-backdrop">` chứa `<img className="lock-backdrop-img lock-backdrop-shell" src={shell} alt="" />` và, chỉ khi có cả `page` lẫn `pageBounds`, `<img className="lock-backdrop-img lock-backdrop-page" src={page} alt="" style={{ left, top, width, height }} />` (px từ `pageBounds`). Không thêm gì khác.
- [ ] **Bước 3:** Chạy lại test → xanh. Commit `feat(ui): blur a snapshot of the app behind the lock screen`.

Lệnh giao:
```
node scripts/ds-task.mjs --plan docs/plans/ui-dot-2.md --task 2 --write src/renderer/src/components/LockBackdrop.tsx --read src/shared/types.ts,.claude/skills/tabby-ui/SKILL.md --test src/renderer/src/components/LockBackdrop.test.tsx
```

## Sau 2 task (phiên trên máy chủ dự án)

1. `npm run lint && npm run typecheck && npm test && npm run build` xanh (cả `App.test.tsx`). DeepSeek chỉ sửa 2 file trên.
2. Chạy thử trên app thật: `node scripts/e2e/gd2-dot1-vault.mjs` và `gd2-dot2-pin.mjs` (đã sửa cho tự mở). Chụp: màn khóa tạm có nền mờ (đang mở một tab), màn khóa khi mở app. Lưu vào `docs/screenshots/ui-dot-2/`.
3. Fragment (bump: minor), `npm run release`, commit, đẩy, mở PR. Không gộp.

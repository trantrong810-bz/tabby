# Tùy chọn có/không dùng mã PIN, đợt 1 (dự kiến 0.35.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho tắt/bật mã PIN ở Cài đặt › Bảo mật; khi tắt, Windows giữ khóa dữ liệu, app mở thẳng và không có khóa app; cài mới mặc định không dùng PIN.

**Architecture:** `Vault` có hai cách bọc khóa dữ liệu (DEK): `pin` (Argon2id như cũ) hoặc `os` (Electron `safeStorage`, DPAPI trên Windows). Đổi cách bọc chỉ ghi lại một khóa settings `vault`, không mã hóa lại dữ liệu. `Security` thêm `boot()` (tự mở khi không dùng PIN), `disablePin`, `enablePin`; mọi chỗ khóa app thành không làm gì khi không dùng PIN.

**Tech Stack:** Electron `safeStorage`, `node:crypto` AES-256-GCM, React 19, i18next, Vitest.

**Spec:** `docs/quyet-dinh.md` dòng 2026-12-21 "Tùy chọn có/không dùng mã PIN"; mẫu giao diện `docs/design/pin-tuy-chon/` (ảnh 1–3: phương án A; ảnh 4–5 không làm).

## Global Constraints

- Mọi file sửa trong đợt này thuộc danh sách "chỉ Claude sửa" (`vault.ts`, `security.ts`, `src/shared/*`, `preload`, `env.d.ts`, kiểm tra đầu vào `ipc.ts`, `proxy-service.ts`) hoặc gắn chặt với chúng: Claude làm hết, không giao DeepSeek.
- Chữ hiển thị qua i18next, thêm cùng lúc vào `vi.json` và `en.json`; giao diện theo skill `tabby-ui` (Than chì, `.btn-danger` chỉ cho nút "Tắt mã PIN", `.notice-warning` cho cảnh báo).
- Không thêm thư viện; Electron `safeStorage` có sẵn.
- Máy đang có PIN (khóa `vault` không có `mode`, hoặc `mode: 'pin'`) giữ nguyên dùng PIN.
- Cài mới (chưa có khóa `vault`) và `safeStorage.isEncryptionAvailable()` true → tự tạo kho `os`, không hiện màn đặt PIN. Không có `safeStorage` → màn đặt PIN như cũ.
- Lệnh kiểm tra: `npm run lint && npm run typecheck && npm test && npm run build`.

## Review Focus

1. Thư mục dữ liệu chép sang máy/tài khoản Windows khác (DPAPI không mở được): app không được treo ở màn trắng; phải hiện màn báo lỗi và cho "Bắt đầu lại kho" (xóa mật khẩu, 2FA, mật khẩu proxy, token MCP đã lưu, giữ tài khoản và cookie) sau hộp xác nhận.
2. Tắt PIN với PIN sai: không đổi gì, tính một lần sai, chịu thời gian chờ như mở khóa.
3. Khi không dùng PIN, `powerMonitor` `lock-screen`/`suspend`, tự khóa theo phút, IPC `vaultLock` và lệnh Ctrl+K "Khóa app" đều không khóa.
4. Tắt app giữa chừng khi đổi cách bọc: khóa `vault` ghi một lần (JSON đầy đủ) nên luôn ở trạng thái cũ hoặc mới, không nửa vời.
5. Xuất proxy khi không dùng PIN: main nhận `pin = null` chỉ khi kho đang `os`; kho `pin` mà gửi `null` thì trả `wrongPin`.

---

### Task 1: Vault hai cách bọc khóa

**Files:**
- Modify: `src/main/vault.ts`
- Test: `src/main/vault.test.ts`

**Interfaces:**
- Produces:
  - `export interface OsKeyBox { available(): boolean; encrypt(plain: Buffer): Buffer; decrypt(blob: Buffer): Buffer }`
  - `new Vault(store, { kdf?, now?, osBox?: OsKeyBox })`
  - `vault.usesPin(): boolean` (kho chưa tạo → `false`)
  - `vault.osAvailable(): boolean`
  - `vault.setupWithoutPin(): void` (tạo DEK, bọc bằng `osBox`, mở luôn; ném `VaultError` nếu đã có kho hoặc không có osBox)
  - `vault.unlockWithOs(): boolean` (false nếu `osBox.decrypt` ném lỗi hoặc thẻ GCM sai)
  - `vault.disablePin(pin: string): Promise<boolean>` (qua `check`, rồi bọc DEK bằng osBox, mở luôn)
  - `vault.enablePin(newPin: string): Promise<void>` (cần đang mở; bọc DEK bằng Argon2id(newPin))
  - `vault.reset(): void` (xóa khóa `vault`, failures; dùng cho Task 2 "Bắt đầu lại kho")
- Định dạng lưu: `{ mode: 'os', dek: base64(osBox.encrypt(DEK)) }`; kho cũ không có `mode` = `pin`. `wrap()` ghi `mode: 'pin'`.

- [ ] **Step 1: Viết test hỏng** trong `vault.test.ts` với `fakeOsBox` (XOR hoặc AES khóa cố định) và `fakeOsBox({ broken: true })` (decrypt ném lỗi):
  - `setupWithoutPin` → `usesPin() === false`, `isUnlocked()`, encrypt/decrypt chạy; Vault mới cùng store + `unlockWithOs()` → true, giải mã được bản mã cũ.
  - `unlockWithOs` với osBox hỏng → false, vẫn khóa.
  - `disablePin('111111')` sai → false, `usesPin()` vẫn true, failures tăng; đúng → true, `usesPin()` false, bản mã cũ vẫn giải mã được sau `unlockWithOs` ở Vault mới.
  - `enablePin('222222')` → `usesPin()` true; Vault mới `unlock('222222')` mở được, giải mã bản mã cũ.
  - Kho cũ không có `mode` vẫn mở bằng PIN.
  - `reset()` → `isSetUp() === false`.
- [ ] **Step 2:** `npx vitest run src/main/vault.test.ts` → FAIL.
- [ ] **Step 3:** Cài đặt theo Interfaces; `stored()` kiểm tra hợp lệ cho cả hai mode; `unlockWithOs` trả false nếu DEK giải ra không đúng 32 byte.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Commit `feat(vault): allow wrapping the data key with Windows instead of the PIN`.

### Task 2: Security, IPC và khởi động

**Files:**
- Modify: `src/main/security.ts`, `src/main/index.ts`, `src/main/ipc.ts`, `src/shared/types.ts`, `src/shared/ipc-contract.ts`, `src/preload/index.ts`, `src/renderer/src/env.d.ts`, `src/main/proxy-service.ts`
- Test: `src/main/security.test.ts`, `src/main/ipc.test.ts`, `src/main/proxy-service.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `VaultStatus` thêm `pinEnabled: boolean`; `state` thêm `'osFailed'` (kho `os` không mở được trên máy này).
  - `security.boot(): Promise<VaultStatus>`: chưa có kho + osAvailable → `setupWithoutPin` + `onUnlocked`; kho `os` → `unlockWithOs` (+ `onUnlocked`) hoặc trạng thái `osFailed`.
  - `security.disablePin(pin: string): Promise<{ ok: boolean; status: VaultStatus }>`
  - `security.enablePin(newPin: string): Promise<VaultStatus>`
  - `security.resetVault(): Promise<VaultStatus>` (chỉ khi `osFailed`: xóa `accounts.password_enc`, `accounts.totp_enc`, `proxies.password_enc`, token MCP; `vault.reset()`; rồi `boot()`). Dependency mới trong `SecurityDeps`: `clearSecrets(): void`.
  - `security.verifyPin(pin: string | null)`: `null` → true chỉ khi `!usesPin()` và đang mở.
  - `lock()`, `checkIdle()` không làm gì khi `!usesPin()`.
  - IPC mới: `IPC.vaultDisablePin` (`'vault:disablePin'`), `IPC.vaultEnablePin` (`'vault:enablePin'`), `IPC.vaultReset` (`'vault:reset'`, có trong `IPC_WHEN_LOCKED`). API: `disablePin(pin) => Promise<{ ok: boolean; status: VaultStatus }>`, `enablePin(pin) => Promise<VaultStatus>`, `resetVault() => Promise<VaultStatus>`. `proxiesExportFile` nhận `string | null`.
  - `index.ts`: `new Vault(settings, { osBox })` với `osBox` từ `safeStorage` (`isEncryptionAvailable`, `encryptString`/`decryptString` qua base64); gọi `await security.boot()` trước khi tải giao diện.

- [ ] **Step 1: Test hỏng** `security.test.ts`: boot cài mới → `unlocked`, `pinEnabled false`, `onUnlocked` gọi 1 lần; boot osBox hỏng → `osFailed`; không PIN thì `lock()` và `checkIdle()` (idle rất lâu) giữ `unlocked`; `disablePin` sai → `ok false`, đúng → `pinEnabled false`; `enablePin` → `pinEnabled true` và `lock()` lại khóa được; `verifyPin(null)` true khi không PIN, false khi có PIN; `resetVault` gọi `clearSecrets` và trở về `unlocked`. `ipc.test.ts`: kênh mới kiểm tra đầu vào (`validatePinAttempt` cho disable, `validatePin` cho enable; `null` hợp lệ cho export). `proxy-service.test.ts`: `exportFile(null)` khi có PIN → `wrongPin`.
- [ ] **Step 2:** Chạy ba file test → FAIL.
- [ ] **Step 3:** Cài đặt theo Interfaces.
- [ ] **Step 4:** Ba file test PASS, `npm run typecheck` xanh.
- [ ] **Step 5:** Commit `feat(security): optional PIN with Windows-held key`.

### Task 3: Giao diện Bảo mật, khóa app, xuất proxy, màn lỗi kho

**Files:**
- Modify: `src/renderer/src/components/SecurityScreen.tsx`, `src/renderer/src/App.tsx`, `src/renderer/src/components/Sidebar.tsx` (nút khóa), `src/renderer/src/components/ProxyExportDialog.tsx`, `src/renderer/src/components/LockScreen.tsx` (trạng thái `osFailed`), `src/renderer/src/i18n/vi.json`, `en.json`, `src/renderer/src/styles.css` (nếu cần)
- Test: `SecurityScreen.test.tsx`, `Sidebar.test.tsx`, `ProxiesScreen.test.tsx`, `LockScreen.test.tsx`

**Interfaces:**
- Consumes: `VaultStatus.pinEnabled`, `window.api.disablePin/enablePin/resetVault`, `exportFile(null)`.

Chữ (vi, khớp mẫu đã duyệt):
- `security.usePin`: "Dùng mã PIN"; `security.usePinHint`: "Mở app và mở khóa tạm phải nhập mã PIN. Mật khẩu, mã 2FA và mật khẩu proxy được mã hóa bằng mã PIN."
- `security.disableWarning`: "Tắt mã PIN thì app mở thẳng, không còn khóa tạm. Ai dùng được tài khoản Windows này là mở được Tabby, chép được mật khẩu và mã 2FA đã lưu."
- `security.disableStep`: "Nhập mã PIN hiện tại để tắt"; nút `security.disable` "Tắt mã PIN" (`.btn-danger`), `security.keep` "Giữ mã PIN".
- `security.offHint`: "Đang không dùng mã PIN: app mở thẳng khi bật máy. Mật khẩu, mã 2FA và mật khẩu proxy vẫn được mã hóa, khóa giải mã do Windows giữ theo tài khoản Windows này."
- `security.offWarning`: "Chỉ nên tắt khi máy chỉ mình bạn dùng và Windows có mật khẩu đăng nhập. Chép thư mục dữ liệu sang máy khác thì mật khẩu đã lưu không mở được."
- `security.enable` "Bật mã PIN"; bật: hai bước `security.stepNew`, `security.stepConfirm` có sẵn.
- `proxies.export.confirmNoPin`: "File sẽ chứa mật khẩu proxy ở dạng chữ thường. Giữ file cẩn thận."
- `lock.osFailedTitle` "Không mở được dữ liệu đã lưu", `lock.osFailedText` "Mật khẩu, mã 2FA và mật khẩu proxy được khóa bằng tài khoản Windows khác hoặc máy khác. Bắt đầu lại sẽ xóa các dữ liệu này; tài khoản, cookie và cài đặt vẫn giữ.", nút `lock.osFailedReset` "Bắt đầu lại" (qua `ConfirmDialog`).

- [ ] **Step 1: Test hỏng**: `SecurityScreen`: `pinEnabled true` → ô "Dùng mã PIN" được chọn và có "Đổi mã PIN"; bỏ chọn → hiện cảnh báo, 6 ô và nút "Tắt mã PIN"; "Giữ mã PIN" → ô chọn lại; nhập đúng → gọi `disablePin`; `pinEnabled false` → không có "Đổi mã PIN", tự khóa, 3 tên; có nút "Bật mã PIN" → 2 bước → `enablePin`. `Sidebar`: `pinEnabled false` → không có nút "Khóa app". `ProxyExportDialog` không PIN → không có ô PIN, bấm xuất gọi `exportFile(null)`. `LockScreen` `osFailed` → nút "Bắt đầu lại" → xác nhận → `resetVault`.
- [ ] **Step 2:** Chạy các test → FAIL.
- [ ] **Step 3:** Cài đặt; lệnh Ctrl+K "Khóa app" trong `App.tsx` chỉ có khi `pinEnabled`.
- [ ] **Step 4:** Test PASS.
- [ ] **Step 5:** Commit `feat(ui): use-PIN switch in Security settings`.

### Task 4: E2e, ảnh, tài liệu, phát hành

**Files:**
- Modify: `scripts/e2e/helpers.mjs` (`passVault` chấp nhận app mở thẳng), các e2e cần PIN đặt PIN qua Cài đặt hoặc biến `TABBY_E2E_FORCE_PIN=1` (chỉ khi chưa đóng gói, buộc màn đặt PIN như cũ)
- Create: `scripts/e2e/pin-tuy-chon.mjs`, `docs/screenshots/pin-tuy-chon/`
- Modify: `CLAUDE.md` (tóm tắt kỹ thuật dòng PIN), `docs/huong-dan-thu-gd2.md` (mục thử tắt/bật PIN), `changes/<nhánh>.md`

- [ ] **Step 1:** E2e mới: cài mới → app mở thẳng, không có nút khóa; bật PIN → khởi động lại phải nhập PIN; tắt PIN (sai rồi đúng) → khởi động lại mở thẳng, mật khẩu tài khoản vẫn chép được. Chụp ảnh Bảo mật (bật, đang tắt, đã tắt) vi/en, 1280×860 và 900×600.
- [ ] **Step 2:** Chạy e2e cũ bị ảnh hưởng (`gd2-dot1-vault`, `gd2-dot2-pin`, `proxy-dot-1`) với `TABBY_E2E_FORCE_PIN=1` → PASS.
- [ ] **Step 3:** `npm run lint && npm run typecheck && npm test && npm run build` xanh.
- [ ] **Step 4:** Fragment + `npm run release` (minor, 0.35.0 hoặc số kế tiếp nếu main đã lên), commit `chore(release): <version>`, mở PR merge commit.

## Kết quả (2026-12-21)

Đã làm đủ 4 task. Thêm so với kế hoạch: `VaultStatus.canDisablePin` (máy không có `safeStorage` thì không cho bỏ chọn ô PIN); `TABBY_E2E_PLAIN_OS_KEY=1` (chỉ bản chưa đóng gói) để e2e trên Linux có khóa hệ thống. Bật PIN không có nút Hủy (bỏ chọn ô "Dùng mã PIN" để thôi), theo quy tắc hộp PIN không có nút Hủy.

Kiểm tra: test đơn vị (`vault`, `security`, `secrets`, `ipc`, `proxy-service`, `SecurityScreen`, `ActivityBar`, `ProxiesScreen`, `VaultErrorScreen`); e2e `scripts/e2e/pin-tuy-chon.mjs` 12/12, `gd2-dot1-vault` 26/26, `gd2-dot2-pin` 21/21, `proxy-dot-1` 14/14. Ảnh: `docs/screenshots/pin-tuy-chon/`.

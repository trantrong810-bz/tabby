---
bump: minor
---

## User

- Có thể chọn dùng hay không dùng mã PIN: vào Cài đặt › Bảo mật, ô "Dùng mã PIN"
- Cài mới thì mặc định không dùng mã PIN: app mở thẳng, không cần nhập gì; máy đang dùng mã PIN vẫn giữ nguyên
- Khi không dùng mã PIN, mật khẩu và mã 2FA đã lưu vẫn được mã hóa, khóa do Windows giữ theo tài khoản Windows của bạn
- Khi không dùng mã PIN, app không còn khóa (không có nút Khóa app, không tự khóa); xuất danh sách proxy chỉ cần xác nhận
- Tắt mã PIN phải nhập mã PIN hiện tại; bật lại thì đặt mã PIN mới, không phải nhập lại mật khẩu tài khoản
- Nếu chép dữ liệu sang máy khác mà không mở được mật khẩu đã lưu, app báo rõ và cho bắt đầu lại (xóa mật khẩu đã lưu, giữ tài khoản và cookie)

## Developer

- Vault: data key wrapped either by Argon2id(PIN) (`mode: 'pin'`, old vaults without mode) or by Electron safeStorage/DPAPI (`mode: 'os'`); switching rewraps the DEK in one settings write, no re-encryption
- Security: `boot()` (fresh install → no-PIN vault when safeStorage is available; no-PIN vault → unlock with OS key or `osFailed`), `disablePin`, `enablePin`, `resetVault` (`clearAllSecrets`); lock/auto-lock/Windows lock are no-ops without a PIN; `verifyPin(null)` only without a PIN
- IPC: `vault:disablePin`, `vault:enablePin`, `vault:reset` (allowed while locked); `proxies:exportFile` accepts `null`; `VaultStatus.pinEnabled`, `canDisablePin`, state `osFailed`
- UI: use-PIN switch in Security settings, lock icon and Ctrl+K "Khóa app" hidden without a PIN, proxy export confirm-only, `VaultErrorScreen`
- E2e: `scripts/e2e/pin-tuy-chon.mjs`; PIN-based e2e set `TABBY_E2E_FORCE_PIN=1`; Linux e2e uses `TABBY_E2E_PLAIN_OS_KEY=1` + `--password-store=basic` (dev builds only)

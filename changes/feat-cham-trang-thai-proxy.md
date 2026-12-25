---
bump: minor
---

## User

- Mọi nơi hiện tên proxy đều có chấm trạng thái đứng trước: xanh là hoạt động, đỏ là không kết nối được, xám là chưa kiểm tra. Rê chuột vào chấm ở bảng tài khoản để xem chữ
- Sửa lỗi đăng nhập Gmail báo "This browser or app may not be secure". Áp dụng cho mọi loại tài khoản đăng nhập bằng Google

## Developer

- Add shared `ProxyDot` component and `PROXY_STATUS_KEYS`; use it in the accounts and proxies tables, filter chips, import duplicates, picker and select options
- `ui-patterns.test.ts` rejects hand-written `proxy-dot` spans outside `ProxyDot`
- Fix the Google sign-in override: enable the Page domain so `navigator.userAgentData` is really hidden, follow server redirects, and hold the sign-in request until the override applies (`admitSignIn`)
- Add `scripts/e2e/dang-nhap-google.mjs` with a fake google.com for every account type

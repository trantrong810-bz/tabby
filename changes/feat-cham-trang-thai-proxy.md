---
bump: minor
---

## User

- Mọi nơi hiện tên proxy đều có chấm trạng thái đứng trước: xanh là hoạt động, đỏ là không kết nối được, xám là chưa kiểm tra. Rê chuột vào chấm ở bảng tài khoản để xem chữ

## Developer

- Add shared `ProxyDot` component and `PROXY_STATUS_KEYS`; use it in the accounts and proxies tables, filter chips, import duplicates, picker and select options
- `ui-patterns.test.ts` rejects hand-written `proxy-dot` spans outside `ProxyDot`
